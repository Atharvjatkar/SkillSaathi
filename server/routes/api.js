import express from 'express';
import multer from 'multer';
import { config, getLanguageMeta, isSarvamConfigured, SUPPORTED_LANGUAGES } from '../config.js';
import {
  extractJson,
  generateChatCompletion,
  SarvamApiError,
  SarvamConfigError,
  synthesizeSpeech,
  transcribeAudio,
} from '../services/sarvam.js';
import {
  buildDemoCourse,
  buildDemoLesson,
  buildDemoQuiz,
  buildDemoTutorReply,
} from '../services/demoFallback.js';
import * as store from '../db/store.js';

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

function handleApiError(res, err) {
  console.error('[API Error]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Unexpected server error',
    code: err.name || 'InternalError',
  });
}

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    sarvamConfigured: isSarvamConfigured(),
    mode: isSarvamConfigured() ? 'live' : 'demo',
    models: config.models,
    languages: SUPPORTED_LANGUAGES,
  });
});

router.get('/state', (_req, res) => {
  try {
    res.json({
      ...store.getAppState(),
      sarvamConfigured: isSarvamConfigured(),
      languages: SUPPORTED_LANGUAGES,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/generate', async (req, res) => {
  try {
    const { skill, level = 'Beginner', goal, dailyMinutes = 30, language = 'en-IN' } = req.body || {};

    if (!skill || typeof skill !== 'string' || skill.trim().length < 2) {
      return res.status(400).json({ error: 'Please specify a valid skill to learn.' });
    }
    if (!goal || typeof goal !== 'string' || goal.trim().length < 3) {
      return res.status(400).json({ error: 'Please share a short learning goal.' });
    }

    const cleanSkill = skill.trim();
    const cleanGoal = goal.trim();
    const safeMinutes = Math.min(180, Math.max(10, Number(dailyMinutes) || 30));
    const langMeta = getLanguageMeta(language);

    let generated;
    if (!isSarvamConfigured()) {
      generated = buildDemoCourse({
        skill: cleanSkill,
        level,
        goal: cleanGoal,
        dailyMinutes: safeMinutes,
        language: langMeta.code,
      });
    } else {
      const systemPrompt = `You are SkillSaathi, an expert curriculum architect. Design a practical, motivating, bite-sized learning roadmap.
Return ONLY valid JSON matching this exact schema (no markdown commentary outside JSON):
{
  "title": "Course Title",
  "subtitle": "One-sentence motivating overview",
  "estimatedWeeks": 3,
  "modules": [
    {
      "title": "Module 1: ...",
      "milestone": "Concrete milestone achieved after this module",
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
Create 3 modules with 2-3 lessons each (6-8 lessons total), calibrated to ${safeMinutes} min/day and ${level} level.
Write titles and summaries in ${langMeta.name} (${langMeta.nativeName}), keeping standard technical terms clear.`;

      const userPrompt = `Skill: ${cleanSkill}
Current Experience Level: ${level}
Learner Goal: ${cleanGoal}
Daily Study Time: ${safeMinutes} minutes
Preferred Language: ${langMeta.name} (${langMeta.code})`;

      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        temperature: 0.4,
        maxTokens: 2000,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });

      const parsed = extractJson(completion.content);
      if (!Array.isArray(parsed.modules) || parsed.modules.length === 0) {
        throw new SarvamApiError('Generated roadmap did not contain modules', 502);
      }
      generated = { ...parsed, isDemo: false };
    }

    const course = store.createCourse({
      skill: cleanSkill,
      title: generated.title || `${cleanSkill} Learning Path`,
      subtitle: generated.subtitle || `Personalised ${level} roadmap for ${cleanGoal}`,
      level,
      goal: cleanGoal,
      dailyMinutes: safeMinutes,
      language: langMeta.code,
      estimatedWeeks: generated.estimatedWeeks || 3,
      modules: generated.modules,
      isDemo: generated.isDemo,
    });

    res.status(201).json({ course, isDemo: generated.isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.delete('/courses/:courseId', (req, res) => {
  try {
    store.deleteCourse(req.params.courseId);
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/:courseId/lessons/:lessonId/generate', async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    const { force = false, language } = req.body || {};
    const course = store.getCourseById(courseId);
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found' });

    const existing = store.getLessonContent(lessonId);
    const targetLang = language || course.language;
    if (existing && !force && existing.language === targetLang) {
      return res.json({ content: existing, cached: true });
    }

    const langMeta = getLanguageMeta(targetLang);
    let content;

    if (!isSarvamConfigured()) {
      content = buildDemoLesson({ course, lesson: found.lesson, language: langMeta.code });
    } else {
      const systemPrompt = `You are SkillSaathi, a warm, crystal-clear personal tutor. Create an interactive lesson.
Return ONLY valid JSON with this exact schema:
{
  "objectives": ["Concise objective 1", "Concise objective 2", "Concise objective 3"],
  "explanation": "Clear, structured multi-paragraph explanation in simple language tailored to ${course.level} learners, with real-world intuition.",
  "examples": [
    {
      "title": "Practical example title",
      "description": "What this shows and why it matters",
      "code": "Optional code/formula/worked steps snippet (empty string if non-technical)"
    }
  ],
  "keyTakeaways": ["string", "string", "string"],
  "exercise": {
    "prompt": "Hands-on exercise the learner can type an answer or snippet for",
    "hint": "Helpful nudge without giving away the answer"
  },
  "knowledgeCheck": [
    {
      "question": "Short concept check MCQ",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Why this option is correct"
    }
  ]
}
Include exactly 3 concise learning objectives, 3 key takeaways, 2 knowledgeCheck questions, and 1-2 rich practical examples.
Write in ${langMeta.name} (${langMeta.nativeName}), keeping technical keywords accurate.`;

      const userPrompt = `Course Skill: ${course.skill}
Level: ${course.level}
Learner Goal: ${course.goal}
Module: ${found.module.title}
Lesson Title: ${found.lesson.title}
Lesson Summary: ${found.lesson.summary}
Language: ${langMeta.name} (${langMeta.code})`;

      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        temperature: 0.45,
        maxTokens: 2600,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });

      content = { ...extractJson(completion.content), isDemo: false };
    }

    const enriched = { ...content, language: langMeta.code };
    store.saveLessonContent(courseId, lessonId, enriched);
    res.json({ content: enriched, cached: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/complete', (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, durationMinutes = 15, knowledgeScore = null } = req.body || {};
    if (!courseId) return res.status(400).json({ error: 'courseId is required' });

    store.markLessonComplete(courseId, lessonId, Number(durationMinutes) || 15, knowledgeScore);
    res.json({ ok: true, state: store.getAppState() });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/exercise/check', async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, submission, language = 'en-IN' } = req.body || {};
    if (!courseId || !submission || !submission.trim()) {
      return res.status(400).json({ error: 'Please write an exercise attempt before checking.' });
    }

    const course = store.getCourseById(courseId);
    if (!course) return res.status(404).json({ error: 'Course not found' });
    const found = store.findLessonInCourse(course, lessonId);
    const lessonContent = store.getLessonContent(lessonId);
    const langMeta = getLanguageMeta(language);

    let feedback;
    let isDemo = false;

    if (!isSarvamConfigured()) {
      isDemo = true;
      feedback = `[Demo Mode] Nice effort! You addressed "${found?.lesson?.title || 'the exercise'}". To improve further, verify your edge cases and test one concrete example against "${course.goal}". (Add SARVAM_API_KEY in .env for live AI grading.)`;
    } else {
      const completion = await generateChatCompletion({
        model: config.models.tutor,
        temperature: 0.4,
        maxTokens: 600,
        messages: [
          {
            role: 'system',
            content: `You are SkillSaathi evaluating a ${course.level} learner's hands-on exercise in ${course.skill}. Respond in ${langMeta.name} (${langMeta.nativeName}) with: 1) What they got right, 2) One concrete suggestion or correction, 3) Encouragement. Keep it concise (under 140 words).`,
          },
          {
            role: 'user',
            content: `Lesson: ${found?.lesson?.title}\nExercise Prompt: ${lessonContent?.exercise?.prompt || ''}\nLearner Attempt:\n${submission.trim()}`,
          },
        ],
      });
      feedback = completion.content;
    }

    store.saveExerciseFeedback(courseId, lessonId, submission.trim(), feedback);
    res.json({ feedback, isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/chat', async (req, res) => {
  try {
    const { courseId, lessonId = null, message, language = 'en-IN' } = req.body || {};
    if (!courseId || !message || !message.trim()) {
      return res.status(400).json({ error: 'courseId and message are required.' });
    }

    const course = store.getCourseById(courseId);
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const found = lessonId ? store.findLessonInCourse(course, lessonId) : null;
    const langMeta = getLanguageMeta(language);
    const cleanMsg = message.trim();

    const history = store.getTutorMessages(courseId, 12);
    const userMsg = store.addTutorMessage({
      courseId,
      lessonId,
      role: 'user',
      content: cleanMsg,
      language: langMeta.code,
    });

    let replyText;
    let isDemo = false;
    let usedModel = config.models.tutor;

    if (!isSarvamConfigured()) {
      const demo = buildDemoTutorReply({
        message: cleanMsg,
        course,
        lesson: found?.lesson,
        language: langMeta.code,
      });
      replyText = demo.reply;
      isDemo = true;
      usedModel = demo.model;
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
Respond in ${langMeta.name} (${langMeta.nativeName}) using simple, clear explanations, practical real-world analogies, and concise code/examples when helpful. End with a short check-in question or suggested next thought when natural.`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...history.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content })),
        { role: 'user', content: cleanMsg },
      ];

      const completion = await generateChatCompletion({
        model: config.models.tutor,
        temperature: 0.6,
        maxTokens: 900,
        messages: chatMessages,
      });
      replyText = completion.content;
    }

    const assistantMsg = store.addTutorMessage({
      courseId,
      lessonId,
      role: 'assistant',
      content: replyText,
      language: langMeta.code,
      isDemo,
    });

    store.recordDailyActivity({ minutes: 2 });
    res.json({ userMessage: userMsg, assistantMessage: assistantMsg, model: usedModel, isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/quiz/generate', async (req, res) => {
  try {
    const { courseId, lessonIds = [], language = 'en-IN', numQuestions = 4 } = req.body || {};
    const course = store.getCourseById(courseId);
    if (!course) return res.status(404).json({ error: 'Course not found' });

    const allLessons = course.modules.flatMap((m) => m.lessons);
    const selectedLessons = lessonIds.length
      ? allLessons.filter((l) => lessonIds.includes(l.id))
      : allLessons.slice(0, 3);

    const langMeta = getLanguageMeta(language);
    const count = Math.min(6, Math.max(3, Number(numQuestions) || 4));

    let quiz;
    if (!isSarvamConfigured()) {
      quiz = buildDemoQuiz({ course, lessons: selectedLessons, language: langMeta.name });
    } else {
      const lessonContext = selectedLessons.map((l) => `- ${l.title}: ${l.summary}`).join('\n');
      const systemPrompt = `You are SkillSaathi's assessment designer. Create a ${count}-question multiple-choice quiz testing real understanding (not trivia).
Return ONLY valid JSON:
{
  "title": "Quiz Title",
  "questions": [
    {
      "question": "Clear scenario or concept question",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "Why the right answer works and why common wrong options fail"
    }
  ]
}
Write in ${langMeta.name} (${langMeta.nativeName}), matching ${course.level} difficulty.`;

      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        temperature: 0.45,
        maxTokens: 1800,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Skill: ${course.skill} (${course.level})\nLessons covered:\n${lessonContext}` },
        ],
      });

      const parsed = extractJson(completion.content);
      quiz = { ...parsed, isDemo: false };
    }

    res.json({ quiz });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/quiz/submit', (req, res) => {
  try {
    const { courseId, title, questions, answers, language = 'en-IN' } = req.body || {};
    if (!courseId || !Array.isArray(questions) || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'Invalid quiz submission payload' });
    }

    let score = 0;
    const review = questions.map((q, idx) => {
      const selected = answers[idx];
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return { ...q, selectedIndex: selected, isCorrect };
    });

    const total = questions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    const attempt = store.saveQuizAttempt({
      courseId,
      title: title || 'Checkpoint Quiz',
      questions,
      answers,
      score,
      total,
      percentage,
      language,
    });

    res.json({ attempt, review, state: store.getAppState() });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/stt', upload.single('audio'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Audio file is required.' });
    }
    const languageCode = req.body?.languageCode || 'unknown';
    const mode = req.body?.mode || 'transcribe';

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Saaras Speech-to-Text requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const result = await transcribeAudio({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      filename: req.file.originalname || 'recording.webm',
      languageCode,
      mode,
    });

    res.json({ ...result, isDemo: false, model: config.models.stt });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/tts', async (req, res) => {
  try {
    const { text, languageCode = 'en-IN', speaker, pace = 1.0 } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Text is required for speech synthesis.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Bulbul Text-to-Speech requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const result = await synthesizeSpeech({
      text,
      languageCode,
      speaker,
      pace,
    });

    res.json({ ...result, isDemo: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

export default router;
