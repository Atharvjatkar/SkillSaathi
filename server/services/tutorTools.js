import { config, getLanguageMeta, isSarvamConfigured } from '../config.js';
import * as store from '../db/store.js';
import { buildDemoQuiz } from './demoFallback.js';
import { extractJson, generateChatCompletion } from './sarvam.js';

export const TUTOR_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_weak_topics',
      description:
        "Inspect the learner's missed quiz questions, low quiz scores, and incomplete lessons for the current course to identify weak areas.",
      parameters: {
        type: 'object',
        properties: {
          focus: {
            type: 'string',
            description: 'Optional topic or skill area to highlight when summarizing weak spots.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'create_quiz',
      description:
        'Generate a targeted 3-4 question multiple-choice quiz on weak or requested topics in the current course.',
      parameters: {
        type: 'object',
        properties: {
          topic: {
            type: 'string',
            description:
              'Specific topic or weak area to test. If omitted, targets incomplete lessons and missed quiz concepts.',
          },
          numQuestions: {
            type: 'integer',
            description: 'Number of multiple-choice questions to generate (3 or 4).',
            minimum: 3,
            maximum: 4,
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'update_roadmap',
      description:
        'Propose an updated course module and lesson roadmap (adding practice/review lessons or reordering focus) without saving changes yet. The learner must confirm before applying.',
      parameters: {
        type: 'object',
        properties: {
          reason: {
            type: 'string',
            description: 'Why the roadmap adjustment is being proposed for the learner.',
          },
          focusTopic: {
            type: 'string',
            description: 'Topic or module area to reinforce or prioritize.',
          },
          action: {
            type: 'string',
            enum: ['add_review', 'add_practice', 'reorder_focus'],
            description: 'Kind of roadmap adjustment to propose.',
          },
        },
        required: ['reason'],
        additionalProperties: false,
      },
    },
  },
];

function parseToolArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'string') {
    try {
      const parsed = JSON.parse(rawArgs);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof rawArgs === 'object' && !Array.isArray(rawArgs)) {
    return rawArgs;
  }
  return {};
}

function selectRelevantLessons(course, weak, requestedTopic) {
  const allLessons = course.modules.flatMap((m) => m.lessons);
  if (!allLessons.length) return [];

  if (requestedTopic) {
    const terms = requestedTopic
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const matched = allLessons.filter((lesson) => {
      const hay = `${lesson.title} ${lesson.summary}`.toLowerCase();
      return terms.some((term) => hay.includes(term));
    });
    if (matched.length > 0) return matched.slice(0, 4);
  }

  const weakIds = new Set([
    ...(weak?.lowScoreLessons || []).map((l) => l.id),
    ...(weak?.incompleteLessons || []).map((l) => l.id),
  ]);
  const weakMatched = allLessons.filter((l) => weakIds.has(l.id));
  if (weakMatched.length > 0) return weakMatched.slice(0, 4);

  return allLessons.slice(0, 3);
}

function validateQuizPayload(parsed, expectedCount) {
  if (!parsed || typeof parsed !== 'object') return null;
  if (!Array.isArray(parsed.questions) || parsed.questions.length < 3) return null;

  const validatedQuestions = [];
  for (const q of parsed.questions.slice(0, expectedCount)) {
    if (!q || typeof q !== 'object') return null;
    if (typeof q.question !== 'string' || !q.question.trim()) return null;
    if (!Array.isArray(q.options) || q.options.length !== 4) return null;
    const cleanOptions = q.options.map((opt) => String(opt || '').trim());
    if (cleanOptions.some((opt) => !opt)) return null;
    if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex > 3) return null;

    validatedQuestions.push({
      question: q.question.trim(),
      options: cleanOptions,
      correctIndex: q.correctIndex,
      explanation:
        typeof q.explanation === 'string' && q.explanation.trim()
          ? q.explanation.trim()
          : 'Review the lesson concept and compare each option carefully.',
    });
  }

  if (validatedQuestions.length < 3) return null;

  return {
    title:
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 120)
        : 'Targeted Practice Quiz',
    questions: validatedQuestions,
  };
}

function buildTargetedDemoQuiz({ course, lessons, topic, count, langMeta }) {
  const base = buildDemoQuiz({ course, lessons, language: langMeta.name });
  const questions = [...base.questions];

  if (questions.length < count) {
    const focusLabel = topic || lessons[0]?.title || course.skill;
    questions.push({
      question: `When reviewing "${focusLabel}" in ${course.skill}, what confirms true mastery?`,
      options: [
        'Solving a fresh problem without peeking at notes',
        'Rereading the summary three times',
        'Skipping practice exercises',
        'Memorizing only the lesson title',
      ],
      correctIndex: 0,
      explanation:
        'Testing yourself on an unseen example verifies active understanding rather than surface familiarity.',
    });
  }

  return {
    isDemo: true,
    courseId: course.id,
    language: langMeta.code,
    title: topic ? `${course.skill}: ${topic} Quiz (${langMeta.name})` : base.title,
    questions: questions.slice(0, count),
  };
}

function buildDeterministicRoadmapProposal({ course, weak, reason, focusTopic, action }) {
  const clonedModules = course.modules.map((mod) => ({
    title: mod.title,
    milestone: mod.milestone,
    lessons: mod.lessons.map((lesson) => ({
      title: lesson.title,
      summary: lesson.summary,
      durationMinutes: lesson.durationMinutes,
    })),
  }));

  const focusLabel =
    focusTopic ||
    weak?.lowScoreLessons?.[0]?.title ||
    weak?.incompleteLessons?.[0]?.title ||
    course.skill;

  const targetModIdx = clonedModules.findIndex((mod) => {
    const hay = `${mod.title} ${mod.lessons.map((l) => l.title).join(' ')}`.toLowerCase();
    return focusLabel
      .toLowerCase()
      .split(/\s+/)
      .some((word) => word.length >= 3 && hay.includes(word));
  });

  const chosenIdx = targetModIdx !== -1 ? targetModIdx : 0;
  let summary;

  if (action === 'reorder_focus' && clonedModules.length > 1 && chosenIdx > 0) {
    const [prioritized] = clonedModules.splice(chosenIdx, 1);
    clonedModules.unshift(prioritized);
    summary = `Moved "${prioritized.title}" to the front so you can prioritize ${focusLabel}. (${reason})`;
  } else {
    const isPractice = action === 'add_practice';
    const lessonTitle = isPractice
      ? `Hands-On Practice: ${focusLabel}`
      : `Targeted Review: ${focusLabel}`;
    const lessonSummary = isPractice
      ? `Focused drills and worked exercises to strengthen ${focusLabel}.`
      : `Revisit core concepts and common mistakes around ${focusLabel}.`;

    clonedModules[chosenIdx].lessons.push({
      title: lessonTitle.slice(0, 160),
      summary: lessonSummary.slice(0, 400),
      durationMinutes: Math.min(30, Math.max(10, course.dailyMinutes || 20)),
    });
    summary = `Added "${lessonTitle}" to "${clonedModules[chosenIdx].title}" to reinforce ${focusLabel}.`;
  }

  return {
    summary,
    modules: store.normalizeModules(course.id, clonedModules),
  };
}

function validateProposedModules(courseId, rawModules) {
  if (!Array.isArray(rawModules) || rawModules.length === 0 || rawModules.length > 8) {
    return null;
  }
  for (const mod of rawModules) {
    if (!mod || typeof mod !== 'object') return null;
    if (typeof mod.title !== 'string' || !mod.title.trim()) return null;
    if (!Array.isArray(mod.lessons) || mod.lessons.length === 0 || mod.lessons.length > 8) {
      return null;
    }
    for (const lesson of mod.lessons) {
      if (!lesson || typeof lesson !== 'object') return null;
      if (typeof lesson.title !== 'string' || !lesson.title.trim()) return null;
    }
  }
  return store.normalizeModules(courseId, rawModules);
}

async function handleGetWeakTopics({ sessionId, courseId, args }) {
  const weak = store.getWeakTopics(sessionId, courseId);
  const lowQuizScores = (weak.recentQuizScores || []).filter((q) => q.percentage < 70);
  const focus = typeof args.focus === 'string' && args.focus.trim() ? args.focus.trim() : null;

  const parts = [];
  if (weak.missedQuestions.length > 0) {
    parts.push(`${weak.missedQuestions.length} missed quiz question(s)`);
  }
  if (lowQuizScores.length > 0) {
    parts.push(`${lowQuizScores.length} low-scoring quiz attempt(s) (<70%)`);
  }
  if (weak.lowScoreLessons.length > 0) {
    parts.push(`${weak.lowScoreLessons.length} low-score lesson(s)`);
  }
  if (weak.incompleteLessons.length > 0) {
    parts.push(`${weak.incompleteLessons.length} incomplete lesson(s)`);
  }

  const summary =
    parts.length > 0
      ? `Found ${parts.join(', ')} in "${weak.courseTitle}".`
      : `No weak areas recorded yet in "${weak.courseTitle}".`;

  return {
    result: {
      ok: true,
      focus,
      summary,
      courseTitle: weak.courseTitle,
      skill: weak.skill,
      missedQuestions: weak.missedQuestions,
      lowQuizScores,
      lowScoreLessons: weak.lowScoreLessons,
      incompleteLessons: weak.incompleteLessons,
      recentQuizScores: weak.recentQuizScores,
    },
  };
}

async function handleCreateQuiz({ sessionId, course, args, langMeta, useSarvam }) {
  const count = Math.min(4, Math.max(3, Math.round(Number(args.numQuestions) || 4)));
  const topic = typeof args.topic === 'string' && args.topic.trim() ? args.topic.trim().slice(0, 120) : '';
  const weak = store.getWeakTopics(sessionId, course.id);
  const selectedLessons = selectRelevantLessons(course, weak, topic);

  let createdQuiz;

  if (!useSarvam) {
    createdQuiz = buildTargetedDemoQuiz({
      course,
      lessons: selectedLessons,
      topic,
      count,
      langMeta,
    });
  } else {
    const lessonContext = selectedLessons.map((l) => `- ${l.title}: ${l.summary}`).join('\n');
    const missedContext = (weak?.missedQuestions || [])
      .slice(0, 4)
      .map((m) => `- Missed: ${m.question}`)
      .join('\n');

    const systemPrompt = `You are SkillSaathi's assessment designer. Create a targeted ${count}-question multiple-choice quiz.
Return ONLY valid JSON:
{
  "title": "Quiz Title",
  "questions": [
    {
      "question": "Clear scenario or concept question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why the right answer works and why other options fail"
    }
  ]
}
Include exactly ${count} questions, each with 4 options and correctIndex 0-3.
Write in ${langMeta.name} (${langMeta.nativeName}), calibrated to ${course.level} difficulty.`;

    const userPrompt = `Skill: ${course.skill} (${course.level})
Requested Focus Topic: ${topic || 'Learner weak areas'}
Relevant Lessons:
${lessonContext || `- ${course.title}`}
${missedContext ? `Previously Missed Questions:\n${missedContext}` : ''}`;

    try {
      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        reasoningEffort: null,
        temperature: 0.45,
        maxTokens: 1800,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });

      const parsed = extractJson(completion.content);
      const validated = validateQuizPayload(parsed, count);
      if (validated) {
        createdQuiz = {
          ...validated,
          courseId: course.id,
          language: langMeta.code,
          isDemo: false,
        };
      } else {
        createdQuiz = buildTargetedDemoQuiz({
          course,
          lessons: selectedLessons,
          topic,
          count,
          langMeta,
        });
      }
    } catch {
      createdQuiz = buildTargetedDemoQuiz({
        course,
        lessons: selectedLessons,
        topic,
        count,
        langMeta,
      });
    }
  }

  return {
    result: {
      ok: true,
      title: createdQuiz.title,
      questionCount: createdQuiz.questions.length,
      topicsCovered: selectedLessons.map((l) => l.title),
      isDemo: Boolean(createdQuiz.isDemo),
    },
    createdQuiz,
  };
}

async function handleUpdateRoadmap({ sessionId, course, args, langMeta, useSarvam }) {
  const reason =
    typeof args.reason === 'string' && args.reason.trim()
      ? args.reason.trim().slice(0, 240)
      : 'Strengthen weak topics with targeted practice';
  const focusTopic =
    typeof args.focusTopic === 'string' && args.focusTopic.trim()
      ? args.focusTopic.trim().slice(0, 120)
      : '';
  const action =
    args.action === 'reorder_focus' || args.action === 'add_practice' || args.action === 'add_review'
      ? args.action
      : 'add_review';

  const weak = store.getWeakTopics(sessionId, course.id);
  let proposal;
  let isDemo = !useSarvam;

  if (useSarvam) {
    const systemPrompt = `You are SkillSaathi's curriculum planner. Propose an updated course roadmap based on the learner's needs.
Return ONLY valid JSON:
{
  "summary": "1-2 sentence explanation of what changed and why",
  "modules": [
    {
      "title": "Module title",
      "milestone": "Concrete milestone",
      "lessons": [
        {
          "title": "Lesson title",
          "summary": "1-sentence practical outcome",
          "durationMinutes": 20
        }
      ]
    }
  ]
}
Keep existing strong modules intact while adding targeted review/practice lessons or reordering focus as requested.
Write in ${langMeta.name} (${langMeta.nativeName}).`;

    const userPrompt = `Course: ${course.title} (${course.skill}, ${course.level})
Adjustment Action: ${action}
Reason: ${reason}
Focus Topic: ${focusTopic || 'Weak areas'}
Current Modules:
${JSON.stringify(course.modules)}
Weak Topics:
${JSON.stringify({
  lowScoreLessons: weak.lowScoreLessons,
  incompleteLessons: weak.incompleteLessons,
  missedQuestions: weak.missedQuestions.slice(0, 3),
})}`;

    try {
      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        reasoningEffort: null,
        temperature: 0.35,
        maxTokens: 2000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const parsed = extractJson(completion.content);
      const validatedModules = validateProposedModules(course.id, parsed?.modules);
      if (validatedModules && typeof parsed?.summary === 'string' && parsed.summary.trim()) {
        proposal = {
          summary: parsed.summary.trim().slice(0, 300),
          modules: validatedModules,
        };
      }
    } catch {
      // Fall back cleanly to deterministic proposal below
    }
  }

  if (!proposal) {
    proposal = buildDeterministicRoadmapProposal({
      course,
      weak,
      reason,
      focusTopic,
      action,
    });
    if (useSarvam) {
      isDemo = true;
    }
  }

  const pendingRoadmapUpdate = {
    requiresConfirmation: true,
    courseId: course.id,
    summary: proposal.summary,
    modules: proposal.modules,
    isDemo,
  };

  return {
    result: {
      ok: true,
      requiresConfirmation: true,
      summary: pendingRoadmapUpdate.summary,
      moduleCount: pendingRoadmapUpdate.modules.length,
      lessonCount: pendingRoadmapUpdate.modules.reduce((sum, m) => sum + m.lessons.length, 0),
      message: 'Roadmap proposal ready. Ask the learner to confirm before saving.',
    },
    pendingRoadmapUpdate,
  };
}

/**
 * Execute a tutor function tool strictly scoped to (sessionId, courseId).
 * Never mutates course modules directly; roadmap updates return a pending confirmation proposal.
 */
export async function executeTutorTool({
  sessionId,
  courseId,
  name,
  args,
  language,
  sarvamConfigured,
} = {}) {
  if (!sessionId || typeof sessionId !== 'string') {
    const err = new Error('Valid sessionId is required.');
    err.status = 400;
    throw err;
  }
  if (!courseId || typeof courseId !== 'string') {
    const err = new Error('Valid courseId is required.');
    err.status = 400;
    throw err;
  }

  const course = store.getCourseById(sessionId, courseId);
  if (!course) {
    const err = new Error('Course not found for this session.');
    err.status = 404;
    throw err;
  }

  const parsedArgs = parseToolArgs(args);
  const langMeta = getLanguageMeta(language || course.language || 'en-IN');
  const useSarvam =
    typeof sarvamConfigured === 'boolean' ? sarvamConfigured : isSarvamConfigured();

  switch (name) {
    case 'get_weak_topics':
      return handleGetWeakTopics({ sessionId, courseId, args: parsedArgs });
    case 'create_quiz':
      return handleCreateQuiz({ sessionId, course, args: parsedArgs, langMeta, useSarvam });
    case 'update_roadmap':
      return handleUpdateRoadmap({ sessionId, course, args: parsedArgs, langMeta, useSarvam });
    default:
      return {
        result: {
          ok: false,
          error: `Unsupported tutor tool: ${String(name || '')}`,
        },
      };
  }
}
