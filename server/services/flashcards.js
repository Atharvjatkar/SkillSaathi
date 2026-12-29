import { config, getLanguageMeta } from '../config.js';
import { extractJson, generateChatCompletion, SarvamApiError } from './sarvam.js';

const VALID_RATINGS = new Set(['again', 'hard', 'good', 'easy']);
const MIN_EASE = 1.3;
const MAX_EASE = 3.2;
const TEN_MINUTES_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function truncate(value, maxLen) {
  const cleaned = cleanText(value);
  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 3)).trimEnd()}...`;
}

function sanitizeCard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const front = truncate(raw.front ?? raw.question ?? '', 240);
  const back = truncate(raw.back ?? raw.answer ?? '', 500);
  const hint = truncate(raw.hint ?? '', 200);
  if (!front || !back) return null;
  return { front, back, hint };
}

function calculateSm2Step(card, rating) {
  const normalizedRating = String(rating ?? '').trim().toLowerCase();
  if (!VALID_RATINGS.has(normalizedRating)) {
    const err = new Error(
      `Invalid flashcard rating "${rating}". Expected one of: again, hard, good, easy.`
    );
    err.status = 400;
    err.name = 'ValidationError';
    throw err;
  }

  const baseEase = Math.min(MAX_EASE, Math.max(MIN_EASE, Number(card?.ease) || 2.5));
  const reps = Math.max(0, Math.floor(Number(card?.repetitions) || 0));
  const interval = Math.max(0, Number(card?.intervalDays) || 0);

  let repetitions = reps;
  let intervalDays = interval;
  let ease = baseEase;

  if (normalizedRating === 'again') {
    repetitions = 0;
    intervalDays = 0;
    ease = Math.max(MIN_EASE, baseEase - 0.2);
  } else if (normalizedRating === 'hard') {
    repetitions = reps + 1;
    intervalDays = reps === 0 ? 1 : Math.max(1, Math.round(interval * 1.2));
    ease = Math.max(MIN_EASE, baseEase - 0.15);
  } else if (normalizedRating === 'good') {
    repetitions = reps + 1;
    intervalDays = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(interval * baseEase);
  } else if (normalizedRating === 'easy') {
    repetitions = reps + 1;
    intervalDays = reps === 0 ? 4 : Math.round(Math.max(interval, 1) * baseEase * 1.3);
    ease = Math.min(MAX_EASE, baseEase + 0.15);
  }

  return {
    ease: Number(ease.toFixed(2)),
    repetitions,
    intervalDays,
  };
}

function formatIntervalLabel(intervalDays) {
  if (intervalDays <= 0) return '<10m';
  if (intervalDays === 1) return '1d';
  if (intervalDays < 30) return `${intervalDays}d`;
  if (intervalDays < 365) return `${Math.max(1, Math.round(intervalDays / 30))}mo`;
  const years = (intervalDays / 365).toFixed(1).replace(/\.0$/, '');
  return `${years}y`;
}

/**
 * Compute updated SM-2 scheduling state and ISO due timestamp for a flashcard review.
 */
export function computeNextReview(card, rating) {
  const { ease, repetitions, intervalDays } = calculateSm2Step(card, rating);
  const now = Date.now();
  const dueAt =
    intervalDays === 0
      ? new Date(now + TEN_MINUTES_MS).toISOString()
      : new Date(now + intervalDays * DAY_MS).toISOString();

  return {
    ease,
    repetitions,
    intervalDays,
    dueAt,
    lastReviewedAt: new Date(now).toISOString(),
  };
}

/**
 * Preview human-readable next-interval labels for each SM-2 rating button.
 */
export function previewIntervals(card) {
  return {
    again: formatIntervalLabel(calculateSm2Step(card, 'again').intervalDays),
    hard: formatIntervalLabel(calculateSm2Step(card, 'hard').intervalDays),
    good: formatIntervalLabel(calculateSm2Step(card, 'good').intervalDays),
    easy: formatIntervalLabel(calculateSm2Step(card, 'easy').intervalDays),
  };
}

function buildDemoLessonFlashcards({ course, lesson, content, language }) {
  const langMeta = getLanguageMeta(language || course?.language || 'en-IN');
  const isHindi = langMeta.code === 'hi-IN';

  const skill = cleanText(course?.skill) || 'this skill';
  const goal = cleanText(course?.goal) || 'practical mastery';
  const lessonTitle = cleanText(lesson?.title) || 'this lesson';
  const lessonSummary = cleanText(lesson?.summary);
  const objectives = Array.isArray(content?.objectives)
    ? content.objectives.map(cleanText).filter(Boolean)
    : [];
  const takeaways = Array.isArray(content?.keyTakeaways)
    ? content.keyTakeaways.map(cleanText).filter(Boolean)
    : [];

  const rawExplanation = cleanText(content?.explanation || '')
    .replace(/^\[Demo Mode[^\]]*\]\s*/i, '')
    .trim();
  const explanationSnippet =
    rawExplanation.split(/(?<=[.!?।])\s+/).slice(0, 2).join(' ') || lessonSummary;

  const firstObj = objectives[0] || `Understand the core concepts of ${lessonTitle}`;
  const secondObj = objectives[1] || `Apply ${lessonTitle} in a small ${skill} task`;
  const firstTakeaway =
    takeaways[0] || lessonSummary || `Break ${lessonTitle} into small, verifiable steps.`;
  const secondTakeaway =
    takeaways[1] ||
    explanationSnippet ||
    `Connect ${lessonTitle} directly to your goal: ${goal}.`;
  const thirdTakeaway =
    takeaways[2] ||
    `Verify your solution with a concrete test input before moving on.`;

  const rawCards = isHindi
    ? [
        {
          front: `"${lessonTitle}" का मुख्य सारांश क्या है?`,
          back: lessonSummary || explanationSnippet || firstTakeaway,
          hint: `${skill} में यह अवधारणा "${goal}" से कैसे जुड़ती है, सोचें।`,
        },
        {
          front: `इस पाठ के मुख्य उद्देश्य को समझाइए: ${firstObj}`,
          back: firstTakeaway,
          hint: objectives[1] ? `अगला उद्देश्य: ${objectives[1]}` : 'छोटे चरणों से शुरुआत करें।',
        },
        {
          front: `${skill} में यह नियम क्यों महत्वपूर्ण है: "${truncate(firstTakeaway, 140)}"?`,
          back: secondTakeaway,
          hint: `"${lessonTitle}" के व्यावहारिक उदाहरण को याद करें।`,
        },
        {
          front: `आप कैसे जांचेंगे कि आपने "${truncate(secondObj, 140)}" में महारत हासिल कर ली है?`,
          back: thirdTakeaway,
          hint: 'एक छोटे इनपुट के साथ परिणाम की जांच करें।',
        },
      ]
    : [
        {
          front: `What is the core idea of "${lessonTitle}"?`,
          back: lessonSummary || explanationSnippet || firstTakeaway,
          hint: `Think about how ${skill} supports "${goal}".`,
        },
        {
          front: `How do you accomplish this objective: ${firstObj}?`,
          back: firstTakeaway,
          hint: objectives[1]
            ? `Related objective: ${objectives[1]}`
            : `Start with a small, testable step in ${skill}.`,
        },
        {
          front: `Why does this key rule matter in ${skill}: "${truncate(firstTakeaway, 140)}"?`,
          back: secondTakeaway,
          hint: `Recall the worked example from "${lessonTitle}".`,
        },
        {
          front: `How can you verify mastery of: ${truncate(secondObj, 160)}?`,
          back: thirdTakeaway,
          hint: 'Test with a small sample input and verify the output.',
        },
      ];

  return rawCards.map(sanitizeCard).filter(Boolean).slice(0, 4);
}

/**
 * Generate 4-5 active-recall flashcards from a lesson (Demo Mode or Sarvam LLM).
 */
export async function generateFlashcardsFromLesson({
  course = {},
  lesson = {},
  content = {},
  language = 'en-IN',
  sarvamConfigured = false,
}) {
  const langMeta = getLanguageMeta(language || course?.language || 'en-IN');

  if (!sarvamConfigured) {
    return {
      cards: buildDemoLessonFlashcards({ course, lesson, content, language: langMeta.code }),
      isDemo: true,
    };
  }

  const objectives = Array.isArray(content?.objectives)
    ? content.objectives.map(cleanText).filter(Boolean).slice(0, 5)
    : [];
  const takeaways = Array.isArray(content?.keyTakeaways)
    ? content.keyTakeaways.map(cleanText).filter(Boolean).slice(0, 5)
    : [];
  const explanation = truncate(content?.explanation || '', 1400);

  const systemPrompt = `You are SkillSaathi's spaced-repetition flashcard designer.
Create 4-5 crisp active-recall flashcards in ${langMeta.name} (${langMeta.code}).
Keep programming syntax, formulas, and technical terms accurate.
Each flashcard must test one clear concept (not vague trivia):
- "front": concise question or recall prompt (<= 240 chars)
- "back": clear, direct answer with brief why/example (<= 500 chars)
- "hint": short nudge without giving away the full answer (<= 200 chars)

Return ONLY valid JSON with no markdown or extra commentary:
{
  "cards": [
    { "front": "...", "back": "...", "hint": "..." }
  ]
}`;

  const userPrompt = [
    `Course skill: ${cleanText(course?.skill) || 'General'}`,
    `Level: ${cleanText(course?.level) || 'Beginner'}`,
    `Learner goal: ${cleanText(course?.goal) || 'Build practical mastery'}`,
    `Lesson title: ${cleanText(lesson?.title) || 'Lesson'}`,
    lesson?.summary ? `Lesson summary: ${cleanText(lesson.summary)}` : '',
    objectives.length ? `Objectives:\n- ${objectives.join('\n- ')}` : '',
    takeaways.length ? `Key takeaways:\n- ${takeaways.join('\n- ')}` : '',
    explanation ? `Lesson explanation excerpt:\n${explanation}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const completion = await generateChatCompletion({
    model: config.models.curriculum,
    temperature: 0.4,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  let parsed;
  try {
    parsed = extractJson(completion.content);
  } catch (err) {
    throw new SarvamApiError(`Failed to parse flashcard JSON from Sarvam response: ${err.message}`, 502);
  }

  const rawList = Array.isArray(parsed?.cards)
    ? parsed.cards
    : Array.isArray(parsed)
      ? parsed
      : [];

  const cards = rawList.map(sanitizeCard).filter(Boolean).slice(0, 5);
  if (cards.length === 0) {
    throw new SarvamApiError('Sarvam response did not contain any valid flashcards', 502);
  }

  return { cards, isDemo: false };
}

/**
 * Convert quiz mistakes directly into crisp active-recall flashcards without an LLM call.
 */
export function buildFlashcardsFromMistakes({ mistakes = [], language = 'en-IN' } = {}) {
  if (!Array.isArray(mistakes) || mistakes.length === 0) {
    return [];
  }

  const langMeta = getLanguageMeta(language);
  const isHindi = langMeta.code === 'hi-IN';
  const seenFronts = new Set();
  const cards = [];

  for (const item of mistakes) {
    if (!item || typeof item !== 'object') continue;

    const question = cleanText(item.question);
    if (!question) continue;

    const options = Array.isArray(item.options) ? item.options.map(cleanText) : [];
    const correctIdx = Number(item.correctIndex);
    const selectedIdx = Number(item.selectedIndex);

    const correctOption =
      Number.isInteger(correctIdx) && correctIdx >= 0 && correctIdx < options.length
        ? options[correctIdx]
        : '';
    const selectedOption =
      Number.isInteger(selectedIdx) && selectedIdx >= 0 && selectedIdx < options.length
        ? options[selectedIdx]
        : '';
    const explanation = cleanText(item.explanation);

    let backText = '';
    if (correctOption && explanation) {
      backText = `${correctOption}\n\n${explanation}`;
    } else if (correctOption) {
      backText = correctOption;
    } else if (explanation) {
      backText = explanation;
    } else {
      backText = isHindi
        ? 'इस विषय की मुख्य अवधारणा की समीक्षा करें।'
        : 'Review the core concept behind this question.';
    }

    let hintText = '';
    if (selectedOption && selectedOption !== correctOption) {
      hintText = isHindi
        ? `"${truncate(selectedOption, 100)}" सही नहीं है — मूल नियम पर ध्यान दें।`
        : `Not "${truncate(selectedOption, 100)}" — focus on the underlying rule.`;
    } else if (options.length > 0) {
      hintText = isHindi
        ? 'गलत विकल्पों को हटाकर सही तर्क याद करें।'
        : 'Eliminate the distractors and recall the core principle.';
    }

    const card = sanitizeCard({
      front: question,
      back: backText,
      hint: hintText,
    });

    if (!card) continue;
    const dedupeKey = card.front.toLowerCase();
    if (seenFronts.has(dedupeKey)) continue;
    seenFronts.add(dedupeKey);
    cards.push(card);
  }

  return cards;
}
