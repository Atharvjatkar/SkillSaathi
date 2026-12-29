import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import {
  config,
  getLanguageMeta,
  isSarvamConfigured,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from '../config.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import {
  extractJson,
  extractTextWithVision,
  generateChatCompletion,
  generateToolChatCompletion,
  SarvamApiError,
  SarvamConfigError,
  streamChatCompletion,
  synthesizeSpeech,
  transcribeAudio,
} from '../services/sarvam.js';
import {
  buildDemoCourse,
  buildDemoLesson,
  buildDemoQuiz,
  buildDemoTutorReply,
} from '../services/demoFallback.js';
import {
  buildVisualizationScene,
  computeVisualizationCacheKey,
  generateVisualizationSection,
  planVisualizationOutline,
  SECTION_ORDER,
} from '../services/visualizer.js';
import { executeTutorTool, TUTOR_TOOLS } from '../services/tutorTools.js';
import {
  extractTextFromUpload,
  generateCourseFromNotes,
} from '../services/notesCourse.js';
import {
  evaluateInterview,
  generateInterviewQuestions,
} from '../services/mockInterview.js';
import {
  hashPassword,
  mintFreshGuestSession,
  normalizeEmail,
  signAndSetSessionCookie,
  verifyPassword,
} from '../services/auth.js';
import {
  buildFlashcardsFromMistakes,
  computeNextReview,
  generateFlashcardsFromLesson,
  previewIntervals,
} from '../services/flashcards.js';
import * as store from '../db/store.js';

const router = express.Router();

const ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;
const ALLOWED_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced']);
const ALLOWED_STT_MODES = new Set(['transcribe', 'translate', 'verbatim', 'translit', 'codemix']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/opus',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/flac',
  'video/webm',
]);
const ALLOWED_VISION_MIMES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'application/pdf']);
const ALLOWED_NOTES_MIMES = new Set(['application/pdf', 'text/plain', 'text/markdown', 'text/x-markdown', 'application/octet-stream']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_AUDIO_MIMES.has(baseMime)) {
      return cb(null, true);
    }
    const err = new Error('Unsupported audio format.');
    err.status = 400;
    err.name = 'InvalidAudioType';
    return cb(err);
  },
});

const visionUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    if (ALLOWED_VISION_MIMES.has(baseMime)) {
      return cb(null, true);
    }
    const err = new Error('Unsupported image format. Please upload PNG, JPEG, or PDF.');
    err.status = 400;
    err.name = 'InvalidImageType';
    return cb(err);
  },
});

function handleUpload(req, res, next) {
  upload.single('audio')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'Audio recording exceeds the 5 MB limit.',
        code: 'PayloadTooLarge',
      });
    }
    return res.status(err.status || 400).json({
      error: err.message || 'Invalid audio upload.',
      code: err.name || 'BadRequest',
    });
  });
}

function handleOptionalAudioUpload(req, res, next) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) return next();
  return handleUpload(req, res, next);
}

function handleVisionUpload(req, res, next) {
  visionUpload.single('image')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        error: 'Image exceeds the 5 MB limit.',
        code: 'PayloadTooLarge',
      });
    }
    return res.status(err.status || 400).json({
      error: err.message || 'Invalid image upload.',
      code: err.name || 'BadRequest',
    });
  });
}

const notesUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, cb) {
    const baseMime = String(file.mimetype || '').split(';')[0].trim().toLowerCase();
    const ext = String(file.originalname || '').toLowerCase();
    if (
      ALLOWED_NOTES_MIMES.has(baseMime) ||
      ext.endsWith('.pdf') ||
      ext.endsWith('.txt') ||
      ext.endsWith('.md')
    ) {
      return cb(null, true);
    }
    const err = new Error('Unsupported notes file. Please upload a PDF, TXT, or MD file.');
    err.status = 400;
    err.name = 'InvalidNotesFile';
    return cb(err);
  },
});

function handleOptionalNotesUpload(req, res, next) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) return next();
  notesUpload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Notes file exceeds the 8 MB limit.', code: 'PayloadTooLarge' });
    }
    return res.status(err.status || 400).json({ error: err.message || 'Invalid upload.', code: err.name || 'BadRequest' });
  });
}

// Endpoint-specific AI rate limiters
const courseGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 6,
  maxPerIp: 12,
  name: 'courses_generate',
});
const lessonGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 12,
  maxPerIp: 24,
  name: 'lesson_generate',
});
const exerciseLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 15,
  maxPerIp: 30,
  name: 'exercise_check',
});
const tutorLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 20,
  maxPerIp: 40,
  name: 'tutor_chat',
});
const quizGenLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 10,
  maxPerIp: 20,
  name: 'quiz_generate',
});
const sttLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 15,
  maxPerIp: 30,
  name: 'voice_stt',
});
const ttsLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 60,
  maxPerIp: 120,
  name: 'voice_tts',
});
const visualizeLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 45,
  maxPerIp: 90,
  name: 'visualize',
});
const teachbackLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 12,
  maxPerIp: 24,
  name: 'teachback',
});
const visionLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 8,
  maxPerIp: 16,
  name: 'vision_extract',
});
const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxPerSession: 20,
  maxPerIp: 30,
  name: 'auth',
});

function sanitizeLogMessage(msg) {
  return String(msg || '').replace(/sk_[a-zA-Z0-9_-]+/g, '[REDACTED_KEY]');
}

function handleApiError(res, err) {
  const safeMsg = sanitizeLogMessage(err?.message);
  console.error(`[API Error] ${err?.name || 'Error'} (${err?.status || 500}): ${safeMsg}`);

  const status = err?.status || 500;
  if (status >= 500) {
    const isUpstream = err?.name === 'SarvamApiError';
    return res.status(isUpstream ? 502 : 500).json({
      error: isUpstream
        ? 'Sarvam AI service is temporarily unavailable. Please try again.'
        : 'An unexpected server error occurred.',
      code: isUpstream ? 'UpstreamUnavailable' : 'InternalError',
    });
  }

  return res.status(status).json({
    error: err?.message || 'Invalid request.',
    code: err?.name || 'BadRequest',
  });
}

function isValidId(id) {
  return typeof id === 'string' && ID_RE.test(id);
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

router.get('/state', (req, res) => {
  try {
    res.json({
      ...store.getAppState(req.sessionId),
      sarvamConfigured: isSarvamConfigured(),
      languages: SUPPORTED_LANGUAGES,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/generate', courseGenLimiter, async (req, res) => {
  try {
    const { skill, level = 'Beginner', goal, dailyMinutes = 30, language = 'en-IN' } = req.body || {};

    if (!skill || typeof skill !== 'string' || skill.trim().length < 2 || skill.trim().length > 80) {
      return res.status(400).json({ error: 'Skill must be between 2 and 80 characters.' });
    }
    if (!goal || typeof goal !== 'string' || goal.trim().length < 3 || goal.trim().length > 240) {
      return res.status(400).json({ error: 'Learning goal must be between 3 and 240 characters.' });
    }
    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Level must be Beginner, Intermediate, or Advanced.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const cleanSkill = skill.trim();
    const cleanGoal = goal.trim();
    const safeMinutes = Math.min(180, Math.max(10, Math.round(Number(dailyMinutes) || 30)));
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

    const course = store.createCourse(req.sessionId, {
      skill: cleanSkill,
      title: String(generated.title || `${cleanSkill} Learning Path`).slice(0, 160),
      subtitle: String(generated.subtitle || `Personalised ${level} roadmap for ${cleanGoal}`).slice(0, 300),
      level,
      goal: cleanGoal,
      dailyMinutes: safeMinutes,
      language: langMeta.code,
      estimatedWeeks: Math.min(24, Math.max(1, Number(generated.estimatedWeeks) || 3)),
      modules: generated.modules,
      isDemo: generated.isDemo,
    });

    res.status(201).json({ course, isDemo: generated.isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/from-notes', courseGenLimiter, handleOptionalNotesUpload, async (req, res) => {
  try {
    const body = req.body || {};
    const level = ALLOWED_LEVELS.has(body.level) ? body.level : 'Beginner';
    const language = body.language || 'en-IN';
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    const safeMinutes = Math.min(180, Math.max(10, Math.round(Number(body.dailyMinutes) || 30)));
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
    let notesText = typeof body.notes === 'string' ? body.notes.trim() : '';

    if (req.file && req.file.size > 0) {
      const extracted = await extractTextFromUpload({
        file: req.file,
        languageCode: language,
        sarvamConfigured: isSarvamConfigured(),
      });
      notesText = [notesText, extracted.text].filter(Boolean).join('\n\n').trim();
    }

    if (!notesText || notesText.length < 30) {
      return res.status(400).json({ error: 'Please paste at least 30 characters of notes or upload a readable PDF/text file.' });
    }

    const generated = await generateCourseFromNotes({
      notesText,
      title,
      level,
      dailyMinutes: safeMinutes,
      language,
      sarvamConfigured: isSarvamConfigured(),
    });

    const langMeta = getLanguageMeta(language);
    const course = store.createCourse(req.sessionId, {
      skill: String(generated.skill || title || 'Notes Quest').slice(0, 80),
      title: String(generated.title || title || 'Notes Learning Path').slice(0, 160),
      subtitle: String(generated.subtitle || 'Roadmap generated from your study notes').slice(0, 300),
      level,
      goal: `Master key concepts from ${title || 'uploaded notes'}`.slice(0, 240),
      dailyMinutes: safeMinutes,
      language: langMeta.code,
      estimatedWeeks: Math.min(24, Math.max(1, Number(generated.estimatedWeeks) || 2)),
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
    const { courseId } = req.params;
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Invalid course ID.' });
    }
    const deleted = store.deleteCourse(req.sessionId, courseId);
    if (!deleted) {
      return res.status(404).json({ error: 'Course not found.' });
    }
    res.json({ ok: true });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/:courseId/lessons/:lessonId/generate', lessonGenLimiter, async (req, res) => {
  try {
    const { courseId, lessonId } = req.params;
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid course or lesson ID.' });
    }

    const { force = false, language } = req.body || {};
    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const targetLang = language || course.language;
    if (!isSupportedLanguage(targetLang)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const existing = store.getLessonContent(req.sessionId, lessonId);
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
    store.saveLessonContent(req.sessionId, courseId, lessonId, enriched);
    res.json({ content: enriched, cached: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/complete', (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, durationMinutes = 15, knowledgeScore = null } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const safeDuration = Math.min(180, Math.max(1, Math.round(Number(durationMinutes) || 15)));
    const safeScore =
      knowledgeScore === null || knowledgeScore === undefined
        ? null
        : Math.min(100, Math.max(0, Math.round(Number(knowledgeScore) || 0)));

    store.markLessonComplete(req.sessionId, courseId, lessonId, safeDuration, safeScore);
    res.json({ ok: true, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/lessons/:lessonId/exercise/check', exerciseLimiter, async (req, res) => {
  try {
    const { lessonId } = req.params;
    const { courseId, submission, language = 'en-IN' } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    if (
      !submission ||
      typeof submission !== 'string' ||
      !submission.trim() ||
      submission.trim().length > 4000
    ) {
      return res
        .status(400)
        .json({ error: 'Exercise submission must be between 1 and 4,000 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const lessonContent = store.getLessonContent(req.sessionId, lessonId);
    const langMeta = getLanguageMeta(language);

    let feedback;
    let isDemo = false;

    if (!isSarvamConfigured()) {
      isDemo = true;
      feedback = `[Demo Mode] Nice effort! You addressed "${found.lesson.title}". To improve further, verify your edge cases and test one concrete example against "${course.goal}". (Add SARVAM_API_KEY in .env for live AI grading.)`;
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
            content: `Lesson: ${found.lesson.title}\nExercise Prompt: ${lessonContent?.exercise?.prompt || ''}\nLearner Attempt:\n${submission.trim()}`,
          },
        ],
      });
      feedback = completion.content;
    }

    store.saveExerciseFeedback(req.sessionId, courseId, lessonId, submission.trim(), feedback);
    res.json({ feedback, isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/chat', tutorLimiter, async (req, res) => {
  try {
    const {
      courseId,
      lessonId = null,
      message,
      language = 'en-IN',
      visionContext = '',
    } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (lessonId !== null && !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid lessonId.' });
    }
    if (!message || typeof message !== 'string' || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({ error: 'Message must be between 1 and 1,500 characters.' });
    }
    if (visionContext !== undefined && typeof visionContext !== 'string') {
      return res.status(400).json({ error: 'Invalid visionContext.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = lessonId ? store.findLessonInCourse(course, lessonId) : null;
    if (lessonId && !found) {
      return res.status(404).json({ error: 'Lesson not found in this course.' });
    }

    const langMeta = getLanguageMeta(language);
    const cleanMsg = message.trim();
    const cleanVision = String(visionContext || '').trim().slice(0, 3000);
    const storedUserText = cleanVision
      ? `${cleanMsg}\n\n[Attached image text]: ${cleanVision}`
      : cleanMsg;

    const history = store.getTutorMessages(req.sessionId, courseId, 12);
    const userMsg = store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'user',
      content: storedUserText,
      language: langMeta.code,
    });

    let replyText = '';
    let isDemo = false;
    let usedModel = config.models.tutor;
    const toolEvents = [];
    let createdQuiz = null;
    let pendingRoadmapUpdate = null;

    if (!isSarvamConfigured()) {
      isDemo = true;
      usedModel = 'demo-mode';
      const lower = cleanMsg.toLowerCase();

      if (/weak|struggl|mistake|score|review/.test(lower)) {
        const out = await executeTutorTool({
          sessionId: req.sessionId,
          courseId,
          name: 'get_weak_topics',
          args: {},
          language: langMeta.code,
          sarvamConfigured: false,
        });
        toolEvents.push({ name: 'get_weak_topics', summary: out.result.summary });
        replyText = `[Demo Mode] I checked your progress in ${course.skill}: ${out.result.summary}`;
      } else if (/quiz|test me|practice questions/.test(lower)) {
        const out = await executeTutorTool({
          sessionId: req.sessionId,
          courseId,
          name: 'create_quiz',
          args: { numQuestions: 3 },
          language: langMeta.code,
          sarvamConfigured: false,
        });
        createdQuiz = out.createdQuiz || null;
        toolEvents.push({ name: 'create_quiz', summary: `Created "${out.result.title}"` });
        replyText = `[Demo Mode] I generated a ${out.result.questionCount}-question practice quiz ("${out.result.title}"). Open it below when ready!`;
      } else if (/roadmap|update path|adjust.*plan|add.*lesson|change.*plan/.test(lower)) {
        const out = await executeTutorTool({
          sessionId: req.sessionId,
          courseId,
          name: 'update_roadmap',
          args: { reason: cleanMsg, action: 'add_review' },
          language: langMeta.code,
          sarvamConfigured: false,
        });
        pendingRoadmapUpdate = out.pendingRoadmapUpdate || null;
        toolEvents.push({ name: 'update_roadmap', summary: 'Proposed roadmap update (awaiting confirmation)' });
        replyText = `[Demo Mode] I prepared a roadmap update proposal: ${out.result.summary} Please confirm below if you want me to apply it.`;
      } else {
        const demo = buildDemoTutorReply({
          message: storedUserText,
          course,
          lesson: found?.lesson,
          language: langMeta.code,
        });
        replyText = demo.reply;
      }
    } else {
      const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
You have server tools:
- get_weak_topics: inspect missed quiz questions, low quiz scores, and incomplete lessons.
- create_quiz: build a targeted 3-4 question practice quiz on weak or requested topics.
- update_roadmap: propose adding review/practice lessons or reordering focus. It does NOT save changes until the learner confirms; always ask the learner to confirm before any roadmap change takes effect.
Respond in ${langMeta.name} (${langMeta.nativeName}) using clear, simple explanations.`;

      const chatMessages = [
        { role: 'system', content: systemPrompt },
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
        { role: 'user', content: storedUserText },
      ];

      for (let round = 0; round < 3; round += 1) {
        const completion = await generateToolChatCompletion({
          model: config.models.tutor,
          tools: TUTOR_TOOLS,
          toolChoice: 'auto',
          temperature: 0.55,
          maxTokens: 1100,
          messages: chatMessages,
        });

        const msg = completion.message;
        const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];

        if (calls.length === 0) {
          replyText = (msg.content || '').trim();
          break;
        }

        chatMessages.push({
          role: 'assistant',
          content: msg.content || null,
          tool_calls: calls,
        });

        for (const tc of calls) {
          const fnName = tc?.function?.name;
          const fnArgs = tc?.function?.arguments;
          const out = await executeTutorTool({
            sessionId: req.sessionId,
            courseId,
            name: fnName,
            args: fnArgs,
            language: langMeta.code,
            sarvamConfigured: true,
          });
          if (out.createdQuiz) createdQuiz = out.createdQuiz;
          if (out.pendingRoadmapUpdate) pendingRoadmapUpdate = out.pendingRoadmapUpdate;
          toolEvents.push({
            name: fnName,
            summary: out.result?.summary || out.result?.title || 'Executed tool',
          });

          chatMessages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(out.result),
          });
        }
      }

      if (!replyText) {
        const fallback = await generateChatCompletion({
          model: config.models.tutor,
          temperature: 0.5,
          maxTokens: 700,
          messages: chatMessages,
        });
        replyText = fallback.content;
      }
    }

    const assistantMsg = store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'assistant',
      content: replyText,
      language: langMeta.code,
      isDemo,
    });

    store.recordDailyActivity(req.sessionId, { minutes: 2 });
    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      model: usedModel,
      isDemo,
      toolEvents,
      createdQuiz,
      pendingRoadmapUpdate,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/chat/stream', tutorLimiter, async (req, res) => {
  try {
    const {
      courseId,
      lessonId = null,
      message,
      language = 'en-IN',
      visionContext = '',
    } = req.body || {};

    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (lessonId !== null && !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid lessonId.' });
    }
    if (!message || typeof message !== 'string' || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({ error: 'Message must be between 1 and 1,500 characters.' });
    }
    if (visionContext !== undefined && typeof visionContext !== 'string') {
      return res.status(400).json({ error: 'Invalid visionContext.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const found = lessonId ? store.findLessonInCourse(course, lessonId) : null;
    if (lessonId && !found) {
      return res.status(404).json({ error: 'Lesson not found in this course.' });
    }

    const langMeta = getLanguageMeta(language);
    const cleanMsg = message.trim();
    const cleanVision = String(visionContext || '').trim().slice(0, 3000);
    const storedUserText = cleanVision
      ? `${cleanMsg}\n\n[Attached image text]: ${cleanVision}`
      : cleanMsg;

    const history = store.getTutorMessages(req.sessionId, courseId, 12);
    const userMsg = store.addTutorMessage(req.sessionId, {
      courseId,
      lessonId,
      role: 'user',
      content: storedUserText,
      language: langMeta.code,
    });

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const ac = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) ac.abort();
    });

    const sendEvent = (event, data) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    const emitChunkedText = async (text) => {
      const tokens = String(text || '').match(/\S+\s*/g) || [String(text || '')];
      for (let i = 0; i < tokens.length; i += 3) {
        if (ac.signal.aborted) break;
        sendEvent('delta', { text: tokens.slice(i, i + 3).join('') });
        await new Promise((r) => setTimeout(r, 14));
      }
    };

    sendEvent('meta', { userMessage: userMsg });

    let replyText = '';
    let isDemo = false;
    let usedModel = config.models.tutor;
    const toolEvents = [];
    let createdQuiz = null;
    let pendingRoadmapUpdate = null;

    try {
      if (!isSarvamConfigured()) {
        isDemo = true;
        usedModel = 'demo-mode';
        const lower = cleanMsg.toLowerCase();

        if (/weak|struggl|mistake|score|review/.test(lower)) {
          const out = await executeTutorTool({
            sessionId: req.sessionId,
            courseId,
            name: 'get_weak_topics',
            args: {},
            language: langMeta.code,
            sarvamConfigured: false,
          });
          toolEvents.push({ name: 'get_weak_topics', summary: out.result.summary });
          replyText = `[Demo Mode] I checked your progress in ${course.skill}: ${out.result.summary}`;
        } else if (/quiz|test me|practice questions/.test(lower)) {
          const out = await executeTutorTool({
            sessionId: req.sessionId,
            courseId,
            name: 'create_quiz',
            args: { numQuestions: 3 },
            language: langMeta.code,
            sarvamConfigured: false,
          });
          createdQuiz = out.createdQuiz || null;
          toolEvents.push({ name: 'create_quiz', summary: `Created "${out.result.title}"` });
          replyText = `[Demo Mode] I generated a ${out.result.questionCount}-question practice quiz ("${out.result.title}"). Open it below when ready!`;
        } else if (/roadmap|update path|adjust.*plan|add.*lesson|change.*plan/.test(lower)) {
          const out = await executeTutorTool({
            sessionId: req.sessionId,
            courseId,
            name: 'update_roadmap',
            args: { reason: cleanMsg, action: 'add_review' },
            language: langMeta.code,
            sarvamConfigured: false,
          });
          pendingRoadmapUpdate = out.pendingRoadmapUpdate || null;
          toolEvents.push({ name: 'update_roadmap', summary: 'Proposed roadmap update (awaiting confirmation)' });
          replyText = `[Demo Mode] I prepared a roadmap update proposal: ${out.result.summary} Please confirm below if you want me to apply it.`;
        } else {
          const demo = buildDemoTutorReply({
            message: storedUserText,
            course,
            lesson: found?.lesson,
            language: langMeta.code,
          });
          replyText = demo.reply;
        }
        await emitChunkedText(replyText);
      } else {
        const systemPrompt = `You are SkillSaathi, a friendly, patient personal AI tutor helping a ${course.level} learner master ${course.skill}.
Learner's goal: ${course.goal}.
${found ? `Current lesson: "${found.lesson.title}" (${found.lesson.summary}).` : ''}
You have server tools:
- get_weak_topics: inspect missed quiz questions, low quiz scores, and incomplete lessons.
- create_quiz: build a targeted 3-4 question practice quiz on weak or requested topics.
- update_roadmap: propose adding review/practice lessons or reordering focus. It does NOT save changes until the learner confirms; always ask the learner to confirm before any roadmap change takes effect.
Respond in ${langMeta.name} (${langMeta.nativeName}) using clear, simple explanations.`;

        const chatMessages = [
          { role: 'system', content: systemPrompt },
          ...history.map((m) => ({
            role: m.role === 'assistant' ? 'assistant' : 'user',
            content: m.content,
          })),
          { role: 'user', content: storedUserText },
        ];

        const mightNeedTool = /(weak|struggl|mistake|score|progress|quiz|test me|practice|roadmap|path|adjust|add lesson|schedule|plan)/i.test(cleanMsg);
        if (mightNeedTool) {
          for (let round = 0; round < 2; round += 1) {
            const completion = await generateToolChatCompletion({
              model: config.models.tutor,
              tools: TUTOR_TOOLS,
              toolChoice: 'auto',
              temperature: 0.55,
              maxTokens: 1100,
              messages: chatMessages,
            });
            const msg = completion.message;
            const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
            if (calls.length === 0) {
              if (msg.content) {
                replyText = msg.content.trim();
                await emitChunkedText(replyText);
              }
              break;
            }
            chatMessages.push({
              role: 'assistant',
              content: msg.content || null,
              tool_calls: calls,
            });
            for (const tc of calls) {
              const fnName = tc?.function?.name;
              const fnArgs = tc?.function?.arguments;
              const out = await executeTutorTool({
                sessionId: req.sessionId,
                courseId,
                name: fnName,
                args: fnArgs,
                language: langMeta.code,
                sarvamConfigured: true,
              });
              if (out.createdQuiz) createdQuiz = out.createdQuiz;
              if (out.pendingRoadmapUpdate) pendingRoadmapUpdate = out.pendingRoadmapUpdate;
              toolEvents.push({
                name: fnName,
                summary: out.result?.summary || out.result?.title || 'Executed tool',
              });
              chatMessages.push({
                role: 'tool',
                tool_call_id: tc.id,
                content: JSON.stringify(out.result),
              });
            }
          }
        }

        if (!replyText) {
          const streamed = await streamChatCompletion({
            model: config.models.tutor,
            temperature: 0.55,
            maxTokens: 1100,
            messages: chatMessages,
            signal: ac.signal,
            onDelta: (delta) => sendEvent('delta', { text: delta }),
          });
          replyText = streamed.content;
        }
      }

      const assistantMsg = store.addTutorMessage(req.sessionId, {
        courseId,
        lessonId,
        role: 'assistant',
        content: replyText,
        language: langMeta.code,
        isDemo,
      });

      store.recordDailyActivity(req.sessionId, { minutes: 2 });
      sendEvent('done', {
        userMessage: userMsg,
        assistantMessage: assistantMsg,
        model: usedModel,
        isDemo,
        toolEvents,
        createdQuiz,
        pendingRoadmapUpdate,
      });
      res.end();
    } catch (streamErr) {
      if (!res.writableEnded) {
        sendEvent('error', { error: sanitizeLogMessage(streamErr?.message) || 'Tutor stream failed.' });
        res.end();
      }
    }
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/tutor/hint', tutorLimiter, async (req, res) => {
  try {
    const {
      courseId,
      lessonId = null,
      kind = 'exercise',
      problem,
      learnerAnswer = '',
      errorText = '',
      level = 1,
      revealAnswerAllowed = true,
      language = 'en-IN',
    } = req.body || {};

    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (lessonId !== null && !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid lessonId.' });
    }
    if (kind !== 'exercise' && kind !== 'quiz') {
      return res.status(400).json({ error: 'kind must be exercise or quiz.' });
    }
    if (!problem || typeof problem !== 'string' || !problem.trim() || problem.trim().length > 2000) {
      return res.status(400).json({ error: 'Problem text must be 1–2,000 characters.' });
    }
    if (typeof learnerAnswer !== 'string' || learnerAnswer.length > 2000) {
      return res.status(400).json({ error: 'learnerAnswer exceeds 2,000 characters.' });
    }
    if (typeof errorText !== 'string' || errorText.length > 1000) {
      return res.status(400).json({ error: 'errorText exceeds 1,000 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const hintLevel = Math.min(3, Math.max(1, Math.round(Number(level) || 1)));
    const allowSolution = Boolean(revealAnswerAllowed);

    if (kind === 'quiz' && !allowSolution && hintLevel >= 3) {
      return res.status(403).json({
        error: 'Submit your quiz answer first before unlocking the solution.',
        code: 'HintSolutionLocked',
      });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const levelLabels = { 1: 'Nudge', 2: 'Approach', 3: 'Solution' };
    const langMeta = getLanguageMeta(language);
    let hint;
    let isDemo = false;

    if (!isSarvamConfigured()) {
      isDemo = true;
      if (hintLevel === 1) {
        hint = `[Demo Mode — Nudge] Focus on the key rule in "${problem.slice(0, 80)}...". Check what input you are given and what the question is actually asking for.`;
      } else if (hintLevel === 2) {
        hint = `[Demo Mode — Approach] Break it into 2 small steps: (1) identify the core pattern or constraint, (2) eliminate options or test a tiny sample input against your attempt.`;
      } else {
        hint = `[Demo Mode — Solution] Walk through the problem step-by-step using the lesson rule and verify the final output matches all constraints.`;
      }
    } else {
      const levelInstruction =
        hintLevel === 1
          ? 'Give ONLY a short Level 1 Nudge (1-2 sentences): point out what to notice or check without giving away the method or final answer.'
          : hintLevel === 2
            ? 'Give ONLY a Level 2 Approach (2-4 bullet points or short sentences): outline the step-by-step strategy without writing the final answer or complete solution code.'
            : 'Give a clear Level 3 Solution with brief explanation of why it works.';

      const quizGuard =
        kind === 'quiz' && !allowSolution
          ? 'CRITICAL: This is an unsubmitted quiz question. You MUST NOT reveal which option is correct or state the final answer.'
          : '';

      const completion = await generateChatCompletion({
        model: config.models.tutor,
        temperature: 0.4,
        maxTokens: 500,
        messages: [
          {
            role: 'system',
            content: `You are SkillSaathi giving a Level ${hintLevel} (${levelLabels[hintLevel]}) hint for a ${course.level} ${course.skill} ${kind}. ${levelInstruction} ${quizGuard} Respond in ${langMeta.name} (${langMeta.nativeName}).`,
          },
          {
            role: 'user',
            content: `Problem:\n${problem.trim()}\n\nLearner's current answer/code:\n${learnerAnswer.trim() || '(none yet)'}\n\nError or feedback:\n${errorText.trim() || '(none)'}`,
          },
        ],
      });
      hint = completion.content;
    }

    res.json({
      hint,
      level: hintLevel,
      label: levelLabels[hintLevel],
      maxAllowedLevel: kind === 'quiz' && !allowSolution ? 2 : 3,
      isDemo,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/courses/:courseId/roadmap/apply', (req, res) => {
  try {
    const { courseId } = req.params;
    const { modules } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Invalid courseId.' });
    }
    if (!Array.isArray(modules) || modules.length === 0 || modules.length > 8) {
      return res.status(400).json({ error: 'Modules must be an array of 1–8 modules.' });
    }
    for (const mod of modules) {
      if (!mod || typeof mod.title !== 'string' || !mod.title.trim()) {
        return res.status(400).json({ error: 'Each module must have a title.' });
      }
      if (!Array.isArray(mod.lessons) || mod.lessons.length === 0 || mod.lessons.length > 8) {
        return res.status(400).json({ error: 'Each module must contain 1–8 lessons.' });
      }
    }

    const updated = store.updateCourseModules(req.sessionId, courseId, modules);
    if (!updated) {
      return res.status(404).json({ error: 'Course not found.' });
    }

    res.json({ course: updated, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/visualize/outline', visualizeLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const sourceType = String(body.sourceType || 'lesson').trim().slice(0, 40);
    const sourceId = String(body.sourceId || '').trim().slice(0, 120);
    const title = String(body.title || '').trim().slice(0, 200);
    const content = String(body.content || '').trim().slice(0, 6000);
    const skill = String(body.skill || '').trim().slice(0, 120);
    const level = ALLOWED_LEVELS.has(body.level) ? body.level : 'Beginner';
    const learnerLanguage = String(body.learnerLanguage || 'en-IN').trim();
    const targetLanguage = String(body.targetLanguage || 'auto').trim().slice(0, 40);
    const force = Boolean(body.force);

    if (!content && !title) {
      return res.status(400).json({ error: 'Lesson or explanation content is required to visualize.' });
    }
    if (!isSupportedLanguage(learnerLanguage)) {
      return res.status(400).json({ error: 'Unsupported learner language code.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Needs Sarvam API: add SARVAM_API_KEY in .env to generate multi-scene narrated explainers.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const cacheKey = computeVisualizationCacheKey({
      sourceType,
      sourceId,
      title,
      content,
      level,
      learnerLanguage,
      targetLanguage,
    });

    if (!force) {
      const cached = store.getCachedVisualization(req.sessionId, cacheKey);
      if (cached?.outline && Array.isArray(cached.outline.sections)) {
        const allComplete = SECTION_ORDER.every(
          (s) => Array.isArray(cached.sections?.[s.key]) && cached.sections[s.key].length > 0
        );
        if (allComplete) {
          const totalScenes = SECTION_ORDER.reduce(
            (sum, s) => sum + (cached.sections[s.key]?.length || 0),
            0
          );
          console.log(
            '[Visualize]',
            JSON.stringify({
              event: 'cache_hit',
              sceneCount: totalScenes,
              failedSections: [],
              generationTimeMs: 0,
              cached: true,
            })
          );
          return res.json({
            cacheKey,
            outline: cached.outline,
            cachedSections: cached.sections,
            cached: true,
            generationTimeMs: 0,
          });
        }
      }
    }

    const planned = await planVisualizationOutline({
      sourceType,
      title,
      content,
      skill,
      level,
      learnerLanguage,
      targetLanguage,
    });

    store.saveVisualizationOutline(req.sessionId, cacheKey, planned.outline);

    res.json({
      cacheKey,
      outline: planned.outline,
      cachedSections: {},
      cached: false,
      generationTimeMs: planned.generationTimeMs,
      model: planned.model,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/visualize/section', visualizeLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const cacheKey = String(body.cacheKey || '').trim().slice(0, 64);
    const sectionKey = String(body.sectionKey || '').trim().toLowerCase();
    const force = Boolean(body.force);
    const outline = body.outline;
    const context = body.context || {};
    const priorSummary = String(body.priorSummary || '').slice(0, 600);
    const existingElementIds = Array.isArray(body.existingElementIds)
      ? body.existingElementIds.map((id) => String(id).slice(0, 50)).slice(0, 20)
      : [];

    if (!cacheKey || !SECTION_ORDER.some((s) => s.key === sectionKey)) {
      return res.status(400).json({ error: 'Valid cacheKey and sectionKey are required.' });
    }
    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Needs Sarvam API: add SARVAM_API_KEY in .env to generate multi-scene narrated explainers.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    // Read cached outline/section if present; works seamlessly even if cache is empty (Render restart safe)
    const cachedDoc = store.getCachedVisualization(req.sessionId, cacheKey);
    if (!force && Array.isArray(cachedDoc?.sections?.[sectionKey]) && cachedDoc.sections[sectionKey].length > 0) {
      return res.json({
        cacheKey,
        sectionKey,
        scenes: cachedDoc.sections[sectionKey],
        cached: true,
        generationTimeMs: 0,
      });
    }

    const activeOutline = cachedDoc?.outline || outline;
    if (!activeOutline || !Array.isArray(activeOutline.sections)) {
      return res.status(400).json({ error: 'Missing explainer outline context.' });
    }
    const sectionMeta =
      activeOutline.sections.find((s) => s.key === sectionKey) ||
      body.section;
    if (!sectionMeta) {
      return res.status(400).json({ error: 'Requested section does not exist in outline.' });
    }

    const result = await generateVisualizationSection({
      context: {
        title: String(context.title || activeOutline.title || '').slice(0, 200),
        skill: String(context.skill || '').slice(0, 120),
        level: String(context.level || 'Beginner').slice(0, 40),
        content: String(context.content || '').slice(0, 5000),
      },
      outline: activeOutline,
      section: sectionMeta,
      priorSummary,
      existingElementIds,
    });

    store.saveVisualizationSection(req.sessionId, cacheKey, sectionKey, result.scenes, activeOutline);

    res.json({
      cacheKey,
      sectionKey,
      scenes: result.scenes,
      cached: false,
      generationTimeMs: result.generationTimeMs,
      model: result.model,
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/visualize', visualizeLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const type = body.type ?? body.structure ?? 'array';
    const operation = body.operation ?? 'traversal';
    const data = body.data ?? body.values;
    const target = body.target ?? null;
    const language = body.language ?? 'en-IN';

    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const result = await buildVisualizationScene({
      type,
      operation,
      data,
      target,
      language,
      sarvamConfigured: isSarvamConfigured(),
    });

    res.json(result);
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post(
  '/lessons/:lessonId/teachback',
  teachbackLimiter,
  handleOptionalAudioUpload,
  async (req, res) => {
    try {
      const { lessonId } = req.params;
      const courseId = req.body?.courseId;
      const language = req.body?.language || 'en-IN';
      let transcriptText = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';

      if (!isValidId(courseId) || !isValidId(lessonId)) {
        return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
      }
      if (!isSupportedLanguage(language)) {
        return res.status(400).json({ error: 'Unsupported language code.' });
      }

      const course = store.getCourseById(req.sessionId, courseId);
      if (!course) return res.status(404).json({ error: 'Course not found.' });
      const found = store.findLessonInCourse(course, lessonId);
      if (!found) return res.status(404).json({ error: 'Lesson not found.' });

      if (req.file) {
        if (!isSarvamConfigured()) {
          return res.status(503).json({
            error: 'Saaras Speech-to-Text for Teach-Back requires SARVAM_API_KEY in .env.',
            code: 'SarvamConfigError',
            isDemo: true,
          });
        }
        const stt = await transcribeAudio({
          buffer: req.file.buffer,
          mimetype: req.file.mimetype,
          filename: 'teachback.webm',
          languageCode: language,
          mode: 'transcribe',
        });
        transcriptText = (stt.transcript || '').trim();
      }

      if (!transcriptText || transcriptText.length > 4000) {
        return res
          .status(400)
          .json({ error: 'Please record or enter your explanation (1–4,000 characters).' });
      }

      const lessonContent = store.getLessonContent(req.sessionId, lessonId);
      const rawObjectives = Array.isArray(lessonContent?.objectives)
        ? lessonContent.objectives.slice(0, 3)
        : [];
      const objectives =
        rawObjectives.length === 3
          ? rawObjectives
          : [
              `Explain the core idea of ${found.lesson.title}`,
              `Describe a practical example or use case in ${course.skill}`,
              `Identify key rules or pitfalls to watch out for`,
            ];

      const langMeta = getLanguageMeta(language);
      let evaluation = null;
      let isDemo = false;

      if (!isSarvamConfigured()) {
        isDemo = true;
        const wordCount = transcriptText.split(/\s+/).filter(Boolean).length;
        evaluation = {
          objectives: objectives.map((obj, idx) => ({
            objective: obj,
            covered: idx === 0 || wordCount >= (idx + 1) * 5,
            misconception:
              idx === 0 || wordCount >= (idx + 1) * 5
                ? ''
                : `[Demo Mode] Mention a concrete example or rule covering "${obj}".`,
          })),
          followUpQuestion: `[Demo Mode] Can you walk through one quick real-world example of "${found.lesson.title}"?`,
        };
      } else {
        const systemPrompt = `You are SkillSaathi evaluating a learner's spoken "Teach-Back" explanation of a lesson.
Compare the learner's explanation against the 3 lesson objectives below.
Return ONLY valid JSON with this exact schema:
{
  "objectives": [
    {
      "objective": "exact objective text",
      "covered": true,
      "misconception": "empty string if covered accurately, otherwise a brief 1-sentence note on what was missed or misunderstood"
    }
  ],
  "followUpQuestion": "One targeted follow-up question in ${langMeta.name} (${langMeta.nativeName}) to deepen understanding"
}
Include exactly 3 items in "objectives" matching the 3 lesson objectives.`;

        const completion = await generateChatCompletion({
          model: config.models.tutor,
          temperature: 0.35,
          maxTokens: 900,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Lesson: ${found.lesson.title} (${course.skill}, ${course.level})\nObjectives:\n1. ${objectives[0]}\n2. ${objectives[1]}\n3. ${objectives[2]}\n\nLearner's Teach-Back Explanation:\n${transcriptText}`,
            },
          ],
        });

        const parsed = extractJson(completion.content);
        if (Array.isArray(parsed?.objectives) && parsed.objectives.length > 0) {
          evaluation = {
            objectives: objectives.map((obj, idx) => {
              const item = parsed.objectives[idx] || {};
              return {
                objective: obj,
                covered: Boolean(item.covered),
                misconception:
                  typeof item.misconception === 'string' ? item.misconception.trim() : '',
              };
            }),
            followUpQuestion:
              typeof parsed.followUpQuestion === 'string' && parsed.followUpQuestion.trim()
                ? parsed.followUpQuestion.trim()
                : `How would you apply ${found.lesson.title} in a real project?`,
          };
        } else {
          throw new SarvamApiError('Invalid Teach-Back evaluation format from AI', 502);
        }
      }

      store.recordDailyActivity(req.sessionId, { minutes: 5 });
      res.json({
        transcript: transcriptText,
        objectives: evaluation.objectives,
        followUpQuestion: evaluation.followUpQuestion,
        isDemo,
      });
    } catch (err) {
      handleApiError(res, err);
    }
  }
);

router.post('/quiz/generate', quizGenLimiter, async (req, res) => {
  try {
    const { courseId, lessonIds = [], language = 'en-IN', numQuestions = 4 } = req.body || {};
    if (!isValidId(courseId)) {
      return res.status(400).json({ error: 'Valid courseId is required.' });
    }
    if (!Array.isArray(lessonIds) || lessonIds.length > 20) {
      return res.status(400).json({ error: 'Invalid lessonIds selection.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    const allLessons = course.modules.flatMap((m) => m.lessons);
    const validIds = new Set(lessonIds.filter((id) => isValidId(id)));
    const selectedLessons = validIds.size
      ? allLessons.filter((l) => validIds.has(l.id))
      : allLessons.slice(0, 3);

    const langMeta = getLanguageMeta(language);
    const count = Math.min(6, Math.max(3, Math.round(Number(numQuestions) || 4)));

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
    if (!isValidId(courseId) || !Array.isArray(questions) || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'Invalid quiz submission payload.' });
    }
    if (questions.length === 0 || questions.length > 20 || answers.length !== questions.length) {
      return res.status(400).json({ error: 'Questions and answers counts must match (1–20).' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });

    let score = 0;
    const review = questions.map((q, idx) => {
      const selected = Number.isInteger(answers[idx]) ? answers[idx] : -1;
      const isCorrect = selected === q.correctIndex;
      if (isCorrect) score += 1;
      return { ...q, selectedIndex: selected, isCorrect };
    });

    const total = questions.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

    const attempt = store.saveQuizAttempt(req.sessionId, {
      courseId,
      title: String(title || 'Checkpoint Quiz').slice(0, 120),
      questions,
      answers,
      score,
      total,
      percentage,
      language,
    });

    const mistakes = review.filter((r) => !r.isCorrect);
    let createdFlashcardsCount = 0;
    if (mistakes.length > 0) {
      const fcPayloads = buildFlashcardsFromMistakes({ mistakes, language }).map((c) => ({
        ...c,
        courseId,
        source: 'quiz_mistake',
        language,
      }));
      const savedCards = store.createFlashcards(req.sessionId, fcPayloads);
      createdFlashcardsCount = savedCards.length;
    }

    res.json({ attempt, review, createdFlashcardsCount, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/stt', sttLimiter, handleUpload, async (req, res) => {
  try {
    if (!req.file || req.file.size < 100) {
      return res.status(400).json({ error: 'Valid audio file is required.' });
    }
    const languageCode = req.body?.languageCode || 'unknown';
    const mode = req.body?.mode || 'transcribe';

    if (languageCode !== 'unknown' && !isSupportedLanguage(languageCode)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    if (!ALLOWED_STT_MODES.has(mode)) {
      return res.status(400).json({ error: 'Invalid transcription mode.' });
    }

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
      filename: 'recording.webm',
      languageCode,
      mode,
    });

    res.json({ ...result, isDemo: false, model: config.models.stt });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/voice/tts', ttsLimiter, async (req, res) => {
  try {
    const { text, languageCode = 'en-IN', speaker, pace = 1.0 } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim() || text.length > 10_000) {
      return res.status(400).json({ error: 'Text for speech synthesis must be 1–10,000 characters.' });
    }
    if (!isSupportedLanguage(languageCode)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }
    if (speaker !== undefined && (typeof speaker !== 'string' || !/^[a-z0-9_]{2,50}$/i.test(speaker))) {
      return res.status(400).json({ error: 'Invalid speaker identifier.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Bulbul Text-to-Speech requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const langMeta = getLanguageMeta(languageCode);
    const chosenSpeaker = speaker || langMeta.defaultSpeaker;
    const roundedPace = Math.min(2.0, Math.max(0.5, Number(pace) || 1.0)).toFixed(2);
    const ttsCacheKey = crypto
      .createHash('sha256')
      .update(JSON.stringify({ text: text.trim(), languageCode: langMeta.code, speaker: chosenSpeaker, pace: roundedPace }))
      .digest('hex');

    const cachedAudio = store.getCachedTts(ttsCacheKey);
    if (cachedAudio) {
      return res.json({
        ...cachedAudio,
        model: config.models.tts,
        isDemo: false,
      });
    }

    const result = await synthesizeSpeech({
      text,
      languageCode: langMeta.code,
      speaker: chosenSpeaker,
      pace: Number(roundedPace),
    });

    store.saveCachedTts(ttsCacheKey, {
      languageCode: result.languageCode,
      speaker: result.speaker,
      mimeType: result.mimeType,
      audioBase64: result.audioBase64,
    });

    res.json({ ...result, cached: false, isDemo: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

function withCardMeta(card) {
  return {
    ...card,
    isDue: new Date(card.dueAt).getTime() <= Date.now(),
    previews: previewIntervals(card),
  };
}

router.get('/flashcards', (req, res) => {
  try {
    const cards = store.listFlashcards(req.sessionId).map(withCardMeta);
    const dueToday = cards.filter((c) => c.isDue);
    const masteredCount = cards.filter((c) => c.repetitions >= 2 && c.intervalDays >= 4).length;
    res.json({
      cards,
      dueToday,
      stats: { total: cards.length, dueCount: dueToday.length, masteredCount },
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/flashcards', (req, res) => {
  try {
    const { courseId = null, lessonId = null, front, back, hint = '', language = 'en-IN' } = req.body || {};
    if (courseId !== null && !isValidId(courseId)) {
      return res.status(400).json({ error: 'Invalid courseId.' });
    }
    if (lessonId !== null && !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Invalid lessonId.' });
    }
    if (!front || typeof front !== 'string' || !front.trim() || front.trim().length > 300) {
      return res.status(400).json({ error: 'Front text must be 1–300 characters.' });
    }
    if (!back || typeof back !== 'string' || !back.trim() || back.trim().length > 800) {
      return res.status(400).json({ error: 'Back text must be 1–800 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const created = store.createFlashcards(req.sessionId, [
      { courseId, lessonId, source: 'manual', front: front.trim(), back: back.trim(), hint, language },
    ]);
    res.status(201).json({
      cards: created.map(withCardMeta),
      state: store.getAppState(req.sessionId),
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/flashcards/generate-lesson', lessonGenLimiter, async (req, res) => {
  try {
    const { courseId, lessonId, language } = req.body || {};
    if (!isValidId(courseId) || !isValidId(lessonId)) {
      return res.status(400).json({ error: 'Valid courseId and lessonId are required.' });
    }
    const course = store.getCourseById(req.sessionId, courseId);
    if (!course) return res.status(404).json({ error: 'Course not found.' });
    const found = store.findLessonInCourse(course, lessonId);
    if (!found) return res.status(404).json({ error: 'Lesson not found.' });

    const targetLang = language || course.language || 'en-IN';
    if (!isSupportedLanguage(targetLang)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const content = store.getLessonContent(req.sessionId, lessonId) || {
      objectives: [found.lesson.summary],
      explanation: found.lesson.summary,
      keyTakeaways: [found.lesson.summary],
    };

    const generated = await generateFlashcardsFromLesson({
      course,
      lesson: found.lesson,
      content,
      language: targetLang,
      sarvamConfigured: isSarvamConfigured(),
    });

    const saved = store.createFlashcards(
      req.sessionId,
      generated.cards.map((c) => ({
        ...c,
        courseId,
        lessonId,
        source: 'lesson',
        language: targetLang,
      }))
    );

    res.status(201).json({
      cards: saved.map(withCardMeta),
      isDemo: generated.isDemo,
      state: store.getAppState(req.sessionId),
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/flashcards/:cardId/review', (req, res) => {
  try {
    const { cardId } = req.params;
    const { rating } = req.body || {};
    if (!isValidId(cardId)) {
      return res.status(400).json({ error: 'Invalid cardId.' });
    }
    const card = store.getFlashcardById(req.sessionId, cardId);
    if (!card) return res.status(404).json({ error: 'Flashcard not found.' });

    const next = computeNextReview(card, rating);
    const updated = store.updateFlashcardReview(req.sessionId, cardId, next);
    store.recordDailyActivity(req.sessionId, { minutes: 1 });
    res.json({
      card: withCardMeta(updated),
      state: store.getAppState(req.sessionId),
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.delete('/flashcards/:cardId', (req, res) => {
  try {
    const { cardId } = req.params;
    if (!isValidId(cardId)) {
      return res.status(400).json({ error: 'Invalid cardId.' });
    }
    const ok = store.deleteFlashcard(req.sessionId, cardId);
    if (!ok) return res.status(404).json({ error: 'Flashcard not found.' });
    res.json({ ok: true, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

// Browser Coding Practice: persists browser Web Worker test outcomes without ever executing user code on server
router.post('/coding/submit', (req, res) => {
  try {
    const { problemId, codeLanguage = 'python', code = '', passed = false, passedCount = 0, totalCount = 0 } = req.body || {};
    if (!isValidId(problemId)) {
      return res.status(400).json({ error: 'Invalid problemId.' });
    }
    if (codeLanguage !== 'python' && codeLanguage !== 'javascript') {
      return res.status(400).json({ error: 'codeLanguage must be python or javascript.' });
    }
    if (typeof code !== 'string' || code.length > 12000) {
      return res.status(400).json({ error: 'Code exceeds 12,000 characters.' });
    }
    const submission = store.saveCodingSubmission(req.sessionId, {
      problemId,
      language: codeLanguage,
      code,
      passed: Boolean(passed),
      passedCount,
      totalCount,
    });
    res.status(201).json({ submission, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/coding/hint', tutorLimiter, async (req, res) => {
  try {
    const {
      problemTitle = '',
      problemPrompt = '',
      codeLanguage = 'python',
      code = '',
      errorText = '',
      level = 1,
      language = 'en-IN',
    } = req.body || {};
    if (!problemPrompt || typeof problemPrompt !== 'string' || problemPrompt.length > 2500) {
      return res.status(400).json({ error: 'Problem description is required.' });
    }
    if (typeof code !== 'string' || code.length > 8000) {
      return res.status(400).json({ error: 'Code exceeds 8,000 characters.' });
    }
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    const hintLevel = Math.min(3, Math.max(1, Math.round(Number(level) || 1)));
    const labels = { 1: 'Nudge', 2: 'Approach', 3: 'Solution' };
    const langMeta = getLanguageMeta(language);
    let hint = '';
    let isDemo = false;

    if (!isSarvamConfigured()) {
      isDemo = true;
      if (hintLevel === 1) {
        hint = `[Demo Mode — Nudge] Look closely at the edge cases in "${problemTitle || 'this problem'}" (empty input, negatives, or boundary values) in your ${codeLanguage} function.`;
      } else if (hintLevel === 2) {
        hint = `[Demo Mode — Approach] Trace a small example by hand, track what state variable or map you need, and return the exact expected type (${codeLanguage}).`;
      } else {
        hint = `[Demo Mode — Solution] Ensure your function initializes its accumulator cleanly, loops through inputs handling edge cases first, and returns the result rather than printing it.`;
      }
    } else {
      const levelGuide =
        hintLevel === 1
          ? 'Give ONLY a short Level 1 Nudge (1-2 sentences) pointing out what to check or notice.'
          : hintLevel === 2
            ? 'Give ONLY a Level 2 Approach (2-4 concise steps) explaining the algorithm without full code.'
            : `Give a Level 3 Solution with a clean ${codeLanguage} implementation and brief explanation.`;
      const completion = await generateChatCompletion({
        model: config.models.tutor,
        temperature: 0.4,
        maxTokens: 700,
        messages: [
          {
            role: 'system',
            content: `You are SkillSaathi's coding mentor helping with a ${codeLanguage} problem. ${levelGuide} Respond in ${langMeta.name} (${langMeta.nativeName}).`,
          },
          {
            role: 'user',
            content: `Problem: ${problemTitle}\n${problemPrompt}\n\nUser's ${codeLanguage} code:\n${code || '(empty)'}\n\nTest output/error:\n${String(errorText || '').slice(0, 1000) || '(none)'}`,
          },
        ],
      });
      hint = completion.content;
    }

    res.json({ hint, level: hintLevel, label: labels[hintLevel], isDemo });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/interview/start', courseGenLimiter, async (req, res) => {
  try {
    const {
      courseId = null,
      topic = '',
      level = 'Beginner',
      count = 4,
      language = 'en-IN',
    } = req.body || {};
    if (courseId !== null && !isValidId(courseId)) {
      return res.status(400).json({ error: 'Invalid courseId.' });
    }
    const cleanTopic = String(topic || '').trim().slice(0, 120);
    if (cleanTopic.length < 2) {
      return res.status(400).json({ error: 'Topic must be at least 2 characters.' });
    }
    const safeLevel = ALLOWED_LEVELS.has(level) ? level : 'Beginner';
    if (!isSupportedLanguage(language)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    let courseGoal = '';
    if (courseId) {
      const course = store.getCourseById(req.sessionId, courseId);
      if (course) courseGoal = course.goal;
    }

    const gen = await generateInterviewQuestions({
      topic: cleanTopic,
      level: safeLevel,
      goal: courseGoal,
      count,
      language,
      sarvamConfigured: isSarvamConfigured(),
    });

    const interview = store.createMockInterview(req.sessionId, {
      courseId,
      topic: cleanTopic,
      level: safeLevel,
      language,
      questions: gen.questions,
    });

    res.status(201).json({ interview, isDemo: gen.isDemo, state: store.getAppState(req.sessionId) });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/interview/:interviewId/answer', (req, res) => {
  try {
    const { interviewId } = req.params;
    const { questionIndex, answerText = '' } = req.body || {};
    if (!isValidId(interviewId)) {
      return res.status(400).json({ error: 'Invalid interviewId.' });
    }
    const idx = Number(questionIndex);
    if (!Number.isInteger(idx) || idx < 0 || idx > 10) {
      return res.status(400).json({ error: 'Invalid questionIndex.' });
    }
    if (typeof answerText !== 'string' || answerText.length > 4000) {
      return res.status(400).json({ error: 'Answer must be <= 4,000 characters.' });
    }
    const updated = store.saveMockInterviewAnswer(req.sessionId, interviewId, {
      questionIndex: idx,
      answerText,
    });
    if (!updated) {
      return res.status(404).json({ error: 'Mock interview not found.' });
    }
    res.json({ interview: updated });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/interview/:interviewId/finish', tutorLimiter, async (req, res) => {
  try {
    const { interviewId } = req.params;
    if (!isValidId(interviewId)) {
      return res.status(400).json({ error: 'Invalid interviewId.' });
    }
    const interview = store.getMockInterviewById(req.sessionId, interviewId);
    if (!interview) {
      return res.status(404).json({ error: 'Mock interview not found.' });
    }

    const lang = req.body?.language && isSupportedLanguage(req.body.language)
      ? req.body.language
      : interview.language;

    const normalizedAnswers = (interview.questions || []).map((q, i) => {
      const found = (interview.answers || []).find((a) => a.questionIndex === i);
      return { index: i, answer: found?.answerText || '' };
    });

    const evalRes = await evaluateInterview({
      topic: interview.topic,
      level: interview.level,
      questions: interview.questions,
      answers: normalizedAnswers,
      language: lang,
      sarvamConfigured: isSarvamConfigured(),
    });

    const completed = store.completeMockInterview(req.sessionId, interviewId, {
      score: evalRes.score,
      feedback: evalRes.feedback,
    });

    res.json({
      interview: completed,
      isDemo: evalRes.isDemo,
      state: store.getAppState(req.sessionId),
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/auth/signup', authLimiter, (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    const cleanName = String(name || '').trim().slice(0, 80);
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Name must be at least 2 characters.' });
    }
    const cleanEmail = normalizeEmail(email);
    const existing = store.getUserByEmailWithHash(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    if (store.getUserBySession(req.sessionId)) {
      return res.status(409).json({ error: 'This session is already linked to a signed-in account.' });
    }

    const passwordHash = hashPassword(password);
    // Bind current guest session ID so all existing courses, progress, quizzes, flashcards & code stay intact
    const user = store.createUser({
      email: cleanEmail,
      name: cleanName,
      passwordHash,
      primarySessionId: req.sessionId,
    });
    signAndSetSessionCookie(res, req, req.sessionId);

    res.status(201).json({
      user,
      state: store.getAppState(req.sessionId),
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/auth/login', authLimiter, (req, res) => {
  try {
    const { email, password } = req.body || {};
    const cleanEmail = normalizeEmail(email);
    const found = store.getUserByEmailWithHash(cleanEmail);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    signAndSetSessionCookie(res, req, found.primarySessionId);
    const user = {
      id: found.id,
      email: found.email,
      name: found.name,
      createdAt: found.createdAt,
    };
    res.json({
      user,
      state: {
        ...store.getAppState(found.primarySessionId),
        sarvamConfigured: isSarvamConfigured(),
        languages: SUPPORTED_LANGUAGES,
      },
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/auth/logout', (req, res) => {
  try {
    const guestSid = mintFreshGuestSession(res, req);
    res.json({
      ok: true,
      user: null,
      state: {
        ...store.getAppState(guestSid),
        sarvamConfigured: isSarvamConfigured(),
        languages: SUPPORTED_LANGUAGES,
      },
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.get('/account/export', (req, res) => {
  try {
    const bundle = store.exportSessionData(req.sessionId);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="skillsaathi-export.json"');
    res.send(JSON.stringify(bundle, null, 2));
  } catch (err) {
    handleApiError(res, err);
  }
});

router.delete('/account', (req, res) => {
  try {
    const confirm = String(req.body?.confirm || '').trim();
    if (confirm !== 'DELETE') {
      return res.status(400).json({ error: 'Please type DELETE to confirm account & data deletion.' });
    }
    store.deleteAccountAndData(req.sessionId);
    const guestSid = mintFreshGuestSession(res, req);
    res.json({
      ok: true,
      user: null,
      state: {
        ...store.getAppState(guestSid),
        sarvamConfigured: isSarvamConfigured(),
        languages: SUPPORTED_LANGUAGES,
      },
    });
  } catch (err) {
    handleApiError(res, err);
  }
});

router.post('/vision/extract', visionLimiter, handleVisionUpload, async (req, res) => {
  try {
    if (!req.file || req.file.size < 100) {
      return res.status(400).json({ error: 'Valid image or PDF file is required.' });
    }
    const languageCode = req.body?.languageCode || 'en-IN';
    if (!isSupportedLanguage(languageCode)) {
      return res.status(400).json({ error: 'Unsupported language code.' });
    }

    if (!isSarvamConfigured()) {
      return res.status(503).json({
        error: 'Sarvam Vision (Document AI) requires SARVAM_API_KEY in .env.',
        code: 'SarvamConfigError',
        isDemo: true,
      });
    }

    const result = await extractTextWithVision({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
      filename: req.file.originalname || 'doubt.png',
      languageCode,
    });

    res.json({ ...result, isDemo: false });
  } catch (err) {
    handleApiError(res, err);
  }
});

export default router;
