import { config, getLanguageMeta } from '../config.js';
import { extractJson, generateChatCompletion, SarvamApiError } from './sarvam.js';

const MIN_QUESTIONS = 3;
const MAX_QUESTIONS = 5;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampScore(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return clamp(Math.round(fallback), 0, 100);
  return clamp(Math.round(num), 0, 100);
}

function clampQuestionCount(count) {
  const num = Number(count);
  if (!Number.isFinite(num)) return 4;
  return clamp(Math.round(num), MIN_QUESTIONS, MAX_QUESTIONS);
}

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeStringList(items, fallback = []) {
  if (!Array.isArray(items)) return fallback;
  const cleaned = items.map((item) => cleanText(item)).filter(Boolean);
  return cleaned.length > 0 ? cleaned : fallback;
}

function getAnswerText(answers, question, idx) {
  if (!Array.isArray(answers)) return '';
  const direct = answers[idx];
  if (typeof direct === 'string') return cleanText(direct);
  if (direct && typeof direct === 'object') {
    if (direct.index === undefined || Number(direct.index) === idx) {
      return cleanText(direct.answer ?? direct.text ?? direct.transcript ?? direct.response ?? '');
    }
  }
  const byIndex = answers.find(
    (entry) => entry && typeof entry === 'object' && Number(entry.index) === Number(question?.index ?? idx)
  );
  if (!byIndex) return '';
  return cleanText(byIndex.answer ?? byIndex.text ?? byIndex.transcript ?? byIndex.response ?? '');
}

function buildDemoQuestions({ topic, level, goal, count }) {
  const safeTopic = cleanText(topic) || 'Software Engineering';
  const safeLevel = cleanText(level) || 'Beginner';
  const safeGoal = cleanText(goal);
  const goalContext = safeGoal ? ` keeping "${safeGoal}" in mind` : '';
  const isAdvanced = /advanced|senior|expert/i.test(safeLevel);
  const isIntermediate = /intermediate|mid/i.test(safeLevel);

  const bank = [
    {
      focusArea: 'Core Fundamentals',
      question: isAdvanced
        ? `How would you explain the core architecture and mental model of ${safeTopic} to an engineer joining your team${goalContext}?`
        : `In your own words, what is ${safeTopic}, why does it matter, and what fundamental concepts do you rely on most at a ${safeLevel} level?`,
      expectedPoints: [
        `Clear definition of ${safeTopic} in practical terms`,
        'At least 2 core concepts or building blocks',
        'Why and when it is used in practice',
      ],
    },
    {
      focusArea: 'Practical Application',
      question: `Walk through a concrete example or workflow where you applied ${safeTopic}${goalContext}. What steps did you take?`,
      expectedPoints: [
        'Specific real or realistic example',
        'Step-by-step reasoning or workflow',
        'Key outcome or takeaway from applying it',
      ],
    },
    {
      focusArea: 'Trade-offs & Pitfalls',
      question: isAdvanced
        ? `What subtle edge cases, performance bottlenecks, or design trade-offs appear when scaling ${safeTopic} in production?`
        : `What is a common mistake learners or practitioners make in ${safeTopic}, and how do you avoid or fix it?`,
      expectedPoints: [
        'Identifies a realistic pitfall or trade-off',
        'Explains root cause or impact',
        'Describes a practical mitigation or best practice',
      ],
    },
    {
      focusArea: 'Real-World Debugging',
      question: isIntermediate || isAdvanced
        ? `Imagine a production issue involving ${safeTopic} where behavior is inconsistent or slower than expected. How would you diagnose and resolve it?`
        : `Suppose something in your ${safeTopic} solution produces the wrong result. How would you step through debugging and verifying a fix?`,
      expectedPoints: [
        'Structured diagnostic approach (reproduce, isolate, verify)',
        'Checks inputs, assumptions, or state',
        'Explains how to confirm the fix works reliably',
      ],
    },
    {
      focusArea: 'Scenario Problem-Solving',
      question: `If you had to design a ${safeLevel.toLowerCase()}-ready approach for a new project using ${safeTopic}${goalContext}, how would you structure it from scratch?`,
      expectedPoints: [
        'Clear breakdown of requirements and structure',
        'Justifies key choices or constraints',
        'Mentions testing, validation, or iteration',
      ],
    },
  ];

  return bank.slice(0, count).map((item, index) => ({
    index,
    question: item.question,
    focusArea: item.focusArea,
    expectedPoints: item.expectedPoints,
  }));
}

function scoreDemoAnswer(answerText, question) {
  const words = answerText ? answerText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  if (wordCount === 0) {
    return {
      score: 0,
      feedback: 'No answer was provided for this question (Demo Mode word-count & completeness check).',
      tip: `Aim for 35–80 words covering: ${(question.expectedPoints || []).slice(0, 2).join('; ') || question.focusArea}.`,
      wordCount,
    };
  }

  // Transparent heuristic: base completeness + length progression + keyword coverage
  let lengthScore = 25;
  if (wordCount >= 60) lengthScore = 78;
  else if (wordCount >= 35) lengthScore = 66;
  else if (wordCount >= 20) lengthScore = 52;
  else if (wordCount >= 8) lengthScore = 38;

  const lowerAnswer = answerText.toLowerCase();
  const points = Array.isArray(question?.expectedPoints) ? question.expectedPoints : [];
  const keywords = new Set(
    [question?.focusArea || '', ...points]
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9\u0900-\u0dff]+/)
      .filter((w) => w.length >= 4)
  );

  let matched = 0;
  for (const kw of keywords) {
    if (lowerAnswer.includes(kw)) matched += 1;
  }
  const keywordBonus = Math.min(17, matched * 4);
  const structureBonus = /[,.;:\n]/.test(answerText) && wordCount >= 18 ? 5 : 0;
  const score = clampScore(lengthScore + keywordBonus + structureBonus);

  let feedback;
  let tip;
  if (score >= 80) {
    feedback = `Strong, detailed response (${wordCount} words) covering key ideas for ${question.focusArea || 'this question'}.`;
    tip = 'Keep anchoring your explanation with a brief concrete metric or outcome.';
  } else if (score >= 55) {
    feedback = `Solid start (${wordCount} words), though adding more technical depth on ${question.focusArea || 'the topic'} would raise confidence.`;
    tip = points[0]
      ? `Explicitly address: ${points[0]}.`
      : 'Include a concrete example and explain why your approach works.';
  } else {
    feedback = `Brief response (${wordCount} words); Demo Mode detected limited detail for ${question.focusArea || 'this question'}.`;
    tip = points.length > 0
      ? `Expand to 35+ words covering: ${points.slice(0, 2).join(' and ')}.`
      : 'Explain the concept, give one example, and mention a trade-off or check.';
  }

  return { score, feedback, tip, wordCount };
}

function buildDemoVerdict(overallScore) {
  if (overallScore >= 85) return 'Interview ready';
  if (overallScore >= 70) return 'Strong foundation';
  if (overallScore >= 50) return 'Developing clarity';
  if (overallScore > 0) return 'Needs deeper practice';
  return 'Incomplete responses';
}

function buildDemoEvaluation({ topic, level, questions, answers }) {
  const safeTopic = cleanText(topic) || 'this topic';
  const safeLevel = cleanText(level) || 'Beginner';
  const normalizedQuestions = questions.length > 0
    ? questions
    : [{ index: 0, question: `Explain ${safeTopic}`, focusArea: 'Core Fundamentals', expectedPoints: [] }];

  const perQuestion = normalizedQuestions.map((q, idx) => {
    const index = Number.isFinite(Number(q?.index)) ? Number(q.index) : idx;
    const answerText = getAnswerText(answers, q, idx);
    const result = scoreDemoAnswer(answerText, q);
    return {
      index,
      score: result.score,
      feedback: result.feedback,
      tip: result.tip,
      _wordCount: result.wordCount,
    };
  });

  const answeredCount = perQuestion.filter((item) => item._wordCount > 0).length;
  const totalWords = perQuestion.reduce((sum, item) => sum + item._wordCount, 0);
  const avgScore = perQuestion.reduce((sum, item) => sum + item.score, 0) / perQuestion.length;
  const overallScore = clampScore(avgScore);
  const verdict = buildDemoVerdict(overallScore);

  const strengths = [];
  if (answeredCount === perQuestion.length) {
    strengths.push('Completed every interview prompt without skipping questions.');
  } else if (answeredCount > 0) {
    strengths.push(`Attempted ${answeredCount} of ${perQuestion.length} questions on ${safeTopic}.`);
  }
  const bestItem = [...perQuestion].sort((a, b) => b.score - a.score)[0];
  if (bestItem && bestItem.score >= 60) {
    const bestQ = normalizedQuestions.find((q, idx) => (q?.index ?? idx) === bestItem.index);
    strengths.push(`Most thorough response on ${bestQ?.focusArea || `Question ${bestItem.index + 1}`}.`);
  }
  if (totalWords >= perQuestion.length * 30) {
    strengths.push('Provided sufficient explanation length to communicate reasoning.');
  }
  if (strengths.length === 0) {
    strengths.push(`Took the initiative to practice ${safeTopic} at the ${safeLevel} level.`);
  }

  const improvements = [];
  if (answeredCount < perQuestion.length) {
    improvements.push(`Answer all ${perQuestion.length} prompts—even a concise attempt earns partial credit.`);
  }
  const weakestItem = [...perQuestion].sort((a, b) => a.score - b.score)[0];
  if (weakestItem && weakestItem.score < 75) {
    const weakQ = normalizedQuestions.find((q, idx) => (q?.index ?? idx) === weakestItem.index);
    improvements.push(
      `Add more depth and specific examples for ${weakQ?.focusArea || `Question ${weakestItem.index + 1}`}.`
    );
  }
  improvements.push('Structure each answer using Concept -> Concrete Example -> Trade-off or Edge Case.');

  const cleanPerQuestion = perQuestion.map(({ index, score, feedback, tip }) => ({
    index,
    score,
    feedback,
    tip,
  }));

  const summary =
    `Demo Mode heuristic evaluation for ${safeTopic} (${safeLevel}): answered ${answeredCount}/${perQuestion.length} ` +
    `questions (${totalWords} total words) with an overall completeness score of ${overallScore}/100. ` +
    `Configure SARVAM_API_KEY for full Sarvam-105B semantic interview grading.`;

  return {
    isDemo: true,
    score: overallScore,
    feedback: {
      overallScore,
      verdict,
      summary,
      strengths,
      improvements,
      perQuestion: cleanPerQuestion,
    },
  };
}

/**
 * Generate progressive mock interview questions tailored to topic, level, and language.
 */
export async function generateInterviewQuestions({
  topic,
  level = 'Beginner',
  goal = '',
  count = 4,
  language = 'en-IN',
  sarvamConfigured = false,
}) {
  const safeTopic = cleanText(topic) || 'General Programming';
  const safeLevel = cleanText(level) || 'Beginner';
  const safeGoal = cleanText(goal);
  const clampedCount = clampQuestionCount(count);
  const langMeta = getLanguageMeta(language);

  if (!sarvamConfigured) {
    return {
      isDemo: true,
      questions: buildDemoQuestions({
        topic: safeTopic,
        level: safeLevel,
        goal: safeGoal,
        count: clampedCount,
      }),
    };
  }

  const systemPrompt = [
    `You are an experienced technical and career interviewer for SkillSaathi.`,
    `Generate ${clampedCount} practical mock interview questions for the topic "${safeTopic}" at the "${safeLevel}" level.`,
    safeGoal ? `Learner goal context: "${safeGoal}".` : null,
    `Progress smoothly from warm-up fundamentals (Question 1) to practical application, edge cases, and real-world scenario/problem-solving (final question).`,
    `Write every question, focusArea, and expectedPoints item naturally in ${langMeta.name} (${langMeta.nativeName}).`,
    `Return ONLY valid JSON matching this exact schema with no extra commentary or markdown:`,
    `{ "questions": [{ "question": "...", "focusArea": "Short 2-4 word label", "expectedPoints": ["point 1", "point 2"] }] }`,
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = `Create ${clampedCount} progressive ${safeLevel} interview questions on "${safeTopic}" in ${langMeta.name} (${langMeta.nativeName}).`;

  const { content } = await generateChatCompletion({
    model: config.models.curriculum,
    temperature: 0.45,
    maxTokens: 1500,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = extractJson(content);
  const rawQuestions = Array.isArray(parsed?.questions) ? parsed.questions : [];
  const questions = rawQuestions
    .map((q) => {
      if (!q || typeof q !== 'object') return null;
      const question = cleanText(q.question);
      if (!question) return null;
      const focusArea = cleanText(q.focusArea) || 'Core Concept';
      const expectedPoints = normalizeStringList(q.expectedPoints, [
        `Clear explanation of ${focusArea}`,
        'Practical example or reasoning',
      ]);
      return { question, focusArea, expectedPoints };
    })
    .filter(Boolean)
    .slice(0, clampedCount)
    .map((q, index) => ({
      index,
      ...q,
    }));

  if (questions.length === 0) {
    throw new SarvamApiError('Sarvam LLM returned no valid interview questions', 502);
  }

  return {
    isDemo: false,
    questions,
  };
}

/**
 * Evaluate a completed mock interview session using Sarvam-105B or Demo Mode heuristics.
 */
export async function evaluateInterview({
  topic,
  level = 'Beginner',
  questions = [],
  answers = [],
  language = 'en-IN',
  sarvamConfigured = false,
}) {
  const safeTopic = cleanText(topic) || 'General Programming';
  const safeLevel = cleanText(level) || 'Beginner';
  const safeQuestions = Array.isArray(questions) ? questions : [];
  const safeAnswers = Array.isArray(answers) ? answers : [];
  const langMeta = getLanguageMeta(language);

  if (!sarvamConfigured) {
    return buildDemoEvaluation({
      topic: safeTopic,
      level: safeLevel,
      questions: safeQuestions,
      answers: safeAnswers,
    });
  }

  const qaPairs = safeQuestions.map((q, idx) => {
    const index = Number.isFinite(Number(q?.index)) ? Number(q.index) : idx;
    return {
      index,
      focusArea: cleanText(q?.focusArea) || `Question ${index + 1}`,
      question: cleanText(q?.question),
      expectedPoints: normalizeStringList(q?.expectedPoints),
      candidateAnswer: getAnswerText(safeAnswers, q, idx) || '(No answer provided)',
    };
  });

  const systemPrompt = [
    `You are a fair, encouraging senior interviewer evaluating a ${safeLevel} mock interview on "${safeTopic}" for SkillSaathi.`,
    `Assess each candidate answer against the question and expectedPoints. Give 0-20 for missing/off-topic answers, 40-65 for partial answers, 70-85 for solid answers, and 86-100 for thorough, accurate answers.`,
    `Write verdict, summary, strengths, improvements, and perQuestion feedback/tips naturally in ${langMeta.name} (${langMeta.nativeName}).`,
    `Return ONLY valid JSON matching this exact schema with no extra text:`,
    `{ "overallScore": 78, "verdict": "Strong foundation", "summary": "...", "strengths": ["..."], "improvements": ["..."], "perQuestion": [{ "index": 0, "score": 80, "feedback": "...", "tip": "..." }] }`,
  ].join('\n');

  const userPrompt = JSON.stringify({
    topic: safeTopic,
    level: safeLevel,
    language: `${langMeta.name} (${langMeta.nativeName})`,
    interview: qaPairs,
  });

  const { content } = await generateChatCompletion({
    model: config.models.curriculum,
    temperature: 0.35,
    maxTokens: 1800,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = extractJson(content);
  if (!parsed || typeof parsed !== 'object') {
    throw new SarvamApiError('Sarvam LLM returned invalid interview evaluation', 502);
  }

  const rawPerQuestion = Array.isArray(parsed.perQuestion) ? parsed.perQuestion : [];
  const perQuestion = qaPairs.map((pair, idx) => {
    const match =
      rawPerQuestion.find((item) => item && Number(item.index) === pair.index) ||
      rawPerQuestion[idx] ||
      {};
    return {
      index: pair.index,
      score: clampScore(match.score, 0),
      feedback: cleanText(match.feedback) || 'Evaluated based on relevance and clarity.',
      tip: cleanText(match.tip) || 'Support your explanation with a concrete example.',
    };
  });

  const fallbackOverall =
    perQuestion.length > 0
      ? perQuestion.reduce((sum, item) => sum + item.score, 0) / perQuestion.length
      : 0;
  const overallScore = clampScore(parsed.overallScore ?? parsed.score, fallbackOverall);

  const feedback = {
    overallScore,
    verdict: cleanText(parsed.verdict) || buildDemoVerdict(overallScore),
    summary: cleanText(parsed.summary) || 'Interview evaluation completed.',
    strengths: normalizeStringList(parsed.strengths, [
      `Engaged with ${safeTopic} concepts at a ${safeLevel} level.`,
    ]),
    improvements: normalizeStringList(parsed.improvements, [
      'Include concrete real-world examples and edge cases in your answers.',
    ]),
    perQuestion,
  };

  return {
    isDemo: false,
    score: overallScore,
    feedback,
  };
}
