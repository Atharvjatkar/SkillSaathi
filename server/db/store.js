import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
const dbPath = path.join(config.dataDir, 'skillsaathi.db');
const db = new DatabaseSync(dbPath);

function tableHasColumn(tableName, columnName) {
  const cols = db.prepare(`PRAGMA table_info(${tableName})`).all();
  return cols.length === 0 || cols.some((c) => c.name === columnName);
}

// Migrate legacy single-user tables without session_id cleanly so no pre-hardening data leaks across sessions
const legacyTables = [
  'courses',
  'lesson_contents',
  'lesson_progress',
  'quiz_attempts',
  'tutor_messages',
  'daily_logs',
];
if (legacyTables.some((t) => !tableHasColumn(t, 'session_id'))) {
  db.exec(`
    DROP TABLE IF EXISTS lesson_contents;
    DROP TABLE IF EXISTS lesson_progress;
    DROP TABLE IF EXISTS quiz_attempts;
    DROP TABLE IF EXISTS tutor_messages;
    DROP TABLE IF EXISTS daily_logs;
    DROP TABLE IF EXISTS courses;
  `);
}

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    skill TEXT NOT NULL,
    title TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    level TEXT NOT NULL,
    goal TEXT NOT NULL,
    daily_minutes INTEGER NOT NULL,
    language TEXT NOT NULL,
    estimated_weeks INTEGER NOT NULL DEFAULT 3,
    modules_json TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_courses_session ON courses(session_id, created_at);

  CREATE TABLE IF NOT EXISTS lesson_contents (
    lesson_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    content_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_lesson_contents_session ON lesson_contents(session_id, course_id);

  CREATE TABLE IF NOT EXISTS lesson_progress (
    lesson_id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    exercise_submission TEXT,
    exercise_feedback TEXT,
    knowledge_score INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_lesson_progress_session ON lesson_progress(session_id, course_id);

  CREATE TABLE IF NOT EXISTS quiz_attempts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    title TEXT NOT NULL,
    questions_json TEXT NOT NULL,
    answers_json TEXT NOT NULL,
    score INTEGER NOT NULL,
    total INTEGER NOT NULL,
    percentage INTEGER NOT NULL,
    language TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_quiz_attempts_session ON quiz_attempts(session_id, created_at);

  CREATE TABLE IF NOT EXISTS tutor_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT NOT NULL,
    lesson_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    language TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tutor_messages_session ON tutor_messages(session_id, course_id, created_at);

  CREATE TABLE IF NOT EXISTS daily_logs (
    session_id TEXT NOT NULL,
    date TEXT NOT NULL,
    minutes_studied INTEGER NOT NULL DEFAULT 0,
    lessons_completed INTEGER NOT NULL DEFAULT 0,
    quizzes_taken INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, date)
  );

  CREATE TABLE IF NOT EXISTS visualization_cache (
    session_id TEXT NOT NULL,
    cache_key TEXT NOT NULL,
    outline_json TEXT NOT NULL,
    sections_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (session_id, cache_key)
  );

  CREATE TABLE IF NOT EXISTS tts_cache (
    cache_key TEXT PRIMARY KEY,
    language_code TEXT NOT NULL,
    speaker TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    audio_base64 TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS flashcards (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT,
    lesson_id TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    front TEXT NOT NULL,
    back TEXT NOT NULL,
    hint TEXT DEFAULT '',
    language TEXT NOT NULL DEFAULT 'en-IN',
    ease REAL NOT NULL DEFAULT 2.5,
    interval_days INTEGER NOT NULL DEFAULT 0,
    repetitions INTEGER NOT NULL DEFAULT 0,
    due_at TEXT NOT NULL,
    last_reviewed_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_flashcards_session ON flashcards(session_id, due_at);

  CREATE TABLE IF NOT EXISTS coding_submissions (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    problem_id TEXT NOT NULL,
    language TEXT NOT NULL,
    code TEXT NOT NULL,
    passed INTEGER NOT NULL DEFAULT 0,
    passed_count INTEGER NOT NULL DEFAULT 0,
    total_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_coding_session ON coding_submissions(session_id, problem_id, created_at);

  CREATE TABLE IF NOT EXISTS mock_interviews (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    course_id TEXT,
    topic TEXT NOT NULL,
    level TEXT NOT NULL,
    language TEXT NOT NULL DEFAULT 'en-IN',
    questions_json TEXT NOT NULL,
    answers_json TEXT NOT NULL DEFAULT '[]',
    feedback_json TEXT,
    score INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mock_interviews_session ON mock_interviews(session_id, created_at);

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    primary_session_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_users_session ON users(primary_session_id);
`);

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
}

export function normalizeModules(courseId, rawModules) {
  return (rawModules || []).map((mod, mIdx) => {
    const modId = `${courseId}_m${mIdx + 1}`;
    const lessons = (mod.lessons || []).map((lesson, lIdx) => ({
      id: `${modId}_l${lIdx + 1}`,
      title: String(lesson.title || `Lesson ${lIdx + 1}`).slice(0, 160),
      summary: String(lesson.summary || '').slice(0, 400),
      durationMinutes: Math.min(120, Math.max(5, Number(lesson.durationMinutes) || 15)),
    }));
    return {
      id: modId,
      title: String(mod.title || `Module ${mIdx + 1}`).slice(0, 160),
      milestone: String(mod.milestone || '').slice(0, 300),
      lessons,
    };
  });
}

export function createCourse(
  sessionId,
  { skill, title, subtitle, level, goal, dailyMinutes, language, estimatedWeeks, modules, isDemo }
) {
  const id = uid('course');
  const normalizedModules = normalizeModules(id, modules);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO courses (id, session_id, skill, title, subtitle, level, goal, daily_minutes, language, estimated_weeks, modules_json, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    skill,
    title,
    subtitle,
    level,
    goal,
    dailyMinutes,
    language,
    estimatedWeeks || 3,
    JSON.stringify(normalizedModules),
    isDemo ? 1 : 0,
    createdAt
  );

  return getCourseById(sessionId, id);
}

export function getCourseById(sessionId, courseId) {
  const row = db
    .prepare(`SELECT * FROM courses WHERE id = ? AND session_id = ?`)
    .get(courseId, sessionId);
  if (!row) return null;
  return {
    id: row.id,
    skill: row.skill,
    title: row.title,
    subtitle: row.subtitle,
    level: row.level,
    goal: row.goal,
    dailyMinutes: row.daily_minutes,
    language: row.language,
    estimatedWeeks: row.estimated_weeks,
    modules: JSON.parse(row.modules_json),
    isDemo: Boolean(row.is_demo),
    createdAt: row.created_at,
  };
}

export function deleteCourse(sessionId, courseId) {
  const existing = getCourseById(sessionId, courseId);
  if (!existing) return false;

  db.prepare(`DELETE FROM lesson_contents WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM lesson_progress WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM quiz_attempts WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  db.prepare(`DELETE FROM tutor_messages WHERE course_id = ? AND session_id = ?`).run(courseId, sessionId);
  const res = db.prepare(`DELETE FROM courses WHERE id = ? AND session_id = ?`).run(courseId, sessionId);
  return res.changes > 0;
}

export function updateCourseModules(sessionId, courseId, newModules) {
  const existing = getCourseById(sessionId, courseId);
  if (!existing) return null;
  const normalizedModules = normalizeModules(courseId, newModules);
  db.prepare(`UPDATE courses SET modules_json = ? WHERE id = ? AND session_id = ?`).run(
    JSON.stringify(normalizedModules),
    courseId,
    sessionId
  );
  return getCourseById(sessionId, courseId);
}

export function getWeakTopics(sessionId, courseId) {
  const course = getCourseById(sessionId, courseId);
  if (!course) return null;

  const progressRows = db
    .prepare(`SELECT * FROM lesson_progress WHERE session_id = ? AND course_id = ?`)
    .all(sessionId, courseId);
  const progressMap = new Map(progressRows.map((r) => [r.lesson_id, r]));

  const incompleteLessons = [];
  const lowScoreLessons = [];
  for (const mod of course.modules) {
    for (const lesson of mod.lessons) {
      const p = progressMap.get(lesson.id);
      if (!p || !p.completed) {
        incompleteLessons.push({ id: lesson.id, title: lesson.title, module: mod.title });
      } else if (p.knowledge_score !== null && p.knowledge_score < 70) {
        lowScoreLessons.push({
          id: lesson.id,
          title: lesson.title,
          knowledgeScore: p.knowledge_score,
        });
      }
    }
  }

  const attempts = db
    .prepare(
      `SELECT title, questions_json, answers_json, percentage, created_at
       FROM quiz_attempts WHERE session_id = ? AND course_id = ?
       ORDER BY created_at DESC LIMIT 10`
    )
    .all(sessionId, courseId);

  const missedQuestions = [];
  for (const a of attempts) {
    const questions = JSON.parse(a.questions_json || '[]');
    const answers = JSON.parse(a.answers_json || '[]');
    questions.forEach((q, idx) => {
      if (answers[idx] !== q.correctIndex) {
        missedQuestions.push({
          quizTitle: a.title,
          question: q.question,
          explanation: q.explanation,
        });
      }
    });
  }

  return {
    courseTitle: course.title,
    skill: course.skill,
    incompleteLessons: incompleteLessons.slice(0, 5),
    lowScoreLessons,
    missedQuestions: missedQuestions.slice(0, 6),
    recentQuizScores: attempts.map((a) => ({ title: a.title, percentage: a.percentage })),
  };
}

export function findLessonInCourse(course, lessonId) {
  for (const mod of course.modules) {
    const found = mod.lessons.find((l) => l.id === lessonId);
    if (found) return { module: mod, lesson: found };
  }
  return null;
}

export function getLessonContent(sessionId, lessonId) {
  const row = db
    .prepare(`SELECT content_json FROM lesson_contents WHERE lesson_id = ? AND session_id = ?`)
    .get(lessonId, sessionId);
  return row ? JSON.parse(row.content_json) : null;
}

export function saveLessonContent(sessionId, courseId, lessonId, content) {
  db.prepare(
    `INSERT INTO lesson_contents (lesson_id, session_id, course_id, content_json, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at
     WHERE lesson_contents.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, JSON.stringify(content), new Date().toISOString());
}

export function recordDailyActivity(sessionId, { minutes = 0, lessonsCompleted = 0, quizzesTaken = 0 }) {
  const today = todayIsoDate();
  db.prepare(
    `INSERT INTO daily_logs (session_id, date, minutes_studied, lessons_completed, quizzes_taken)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(session_id, date) DO UPDATE SET
       minutes_studied = daily_logs.minutes_studied + excluded.minutes_studied,
       lessons_completed = daily_logs.lessons_completed + excluded.lessons_completed,
       quizzes_taken = daily_logs.quizzes_taken + excluded.quizzes_taken`
  ).run(sessionId, today, minutes, lessonsCompleted, quizzesTaken);
}

export function markLessonComplete(sessionId, courseId, lessonId, durationMinutes = 15, knowledgeScore = null) {
  const existing = db
    .prepare(`SELECT completed FROM lesson_progress WHERE lesson_id = ? AND session_id = ?`)
    .get(lessonId, sessionId);
  const alreadyDone = Boolean(existing?.completed);

  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, session_id, course_id, completed, completed_at, knowledge_score)
     VALUES (?, ?, ?, 1, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       completed = 1,
       completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
       knowledge_score = COALESCE(excluded.knowledge_score, lesson_progress.knowledge_score)
     WHERE lesson_progress.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, new Date().toISOString(), knowledgeScore);

  if (!alreadyDone) {
    recordDailyActivity(sessionId, { minutes: durationMinutes, lessonsCompleted: 1 });
  }
}

export function saveExerciseFeedback(sessionId, courseId, lessonId, submission, feedback) {
  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, session_id, course_id, completed, exercise_submission, exercise_feedback)
     VALUES (?, ?, ?, 0, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       exercise_submission = excluded.exercise_submission,
       exercise_feedback = excluded.exercise_feedback
     WHERE lesson_progress.session_id = excluded.session_id`
  ).run(lessonId, sessionId, courseId, submission, feedback);
}

export function saveQuizAttempt(
  sessionId,
  { courseId, title, questions, answers, score, total, percentage, language }
) {
  const id = uid('quiz');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO quiz_attempts (id, session_id, course_id, title, questions_json, answers_json, score, total, percentage, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    courseId,
    title,
    JSON.stringify(questions),
    JSON.stringify(answers),
    score,
    total,
    percentage,
    language,
    createdAt
  );

  recordDailyActivity(sessionId, { minutes: 5, quizzesTaken: 1 });
  return { id, courseId, title, questions, answers, score, total, percentage, language, createdAt };
}

export function addTutorMessage(
  sessionId,
  { courseId, lessonId = null, role, content, language, isDemo = false }
) {
  const id = uid('msg');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO tutor_messages (id, session_id, course_id, lesson_id, role, content, language, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, sessionId, courseId, lessonId, role, content, language, isDemo ? 1 : 0, createdAt);
  return { id, courseId, lessonId, role, content, language, isDemo: Boolean(isDemo), createdAt };
}

export function getTutorMessages(sessionId, courseId, limit = 30) {
  return db
    .prepare(
      `SELECT * FROM tutor_messages WHERE session_id = ? AND course_id = ? ORDER BY created_at ASC LIMIT ?`
    )
    .all(sessionId, courseId, limit)
    .map((row) => ({
      id: row.id,
      courseId: row.course_id,
      lessonId: row.lesson_id,
      role: row.role,
      content: row.content,
      language: row.language,
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    }));
}

function calculateStreak(dailyLogs) {
  if (!dailyLogs.length) return 0;
  const activeDates = new Set(
    dailyLogs
      .filter((d) => d.minutes_studied > 0 || d.lessons_completed > 0 || d.quizzes_taken > 0)
      .map((d) => d.date)
  );
  let streak = 0;
  const cursor = new Date();
  const todayStr = cursor.toISOString().slice(0, 10);

  if (!activeDates.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  while (true) {
    const key = cursor.toISOString().slice(0, 10);
    if (!activeDates.has(key)) break;
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function getCachedVisualization(sessionId, cacheKey) {
  const row = db
    .prepare(
      `SELECT outline_json, sections_json, updated_at FROM visualization_cache WHERE session_id = ? AND cache_key = ?`
    )
    .get(sessionId, cacheKey);
  if (!row) return null;
  try {
    return {
      outline: JSON.parse(row.outline_json),
      sections: JSON.parse(row.sections_json || '{}'),
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

export function saveVisualizationOutline(sessionId, cacheKey, outline) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO visualization_cache (session_id, cache_key, outline_json, sections_json, updated_at)
     VALUES (?, ?, ?, '{}', ?)
     ON CONFLICT(session_id, cache_key) DO UPDATE SET
       outline_json = excluded.outline_json,
       sections_json = '{}',
       updated_at = excluded.updated_at`
  ).run(sessionId, cacheKey, JSON.stringify(outline), now);
}

export function saveVisualizationSection(
  sessionId,
  cacheKey,
  sectionKey,
  sectionPayload,
  fallbackOutline = null
) {
  const now = new Date().toISOString();
  const existing = db
    .prepare(`SELECT sections_json FROM visualization_cache WHERE session_id = ? AND cache_key = ?`)
    .get(sessionId, cacheKey);

  let sections = {};
  if (existing?.sections_json) {
    try {
      sections = JSON.parse(existing.sections_json);
    } catch {
      sections = {};
    }
  }
  sections[sectionKey] = sectionPayload;

  if (existing) {
    db.prepare(
      `UPDATE visualization_cache SET sections_json = ?, updated_at = ? WHERE session_id = ? AND cache_key = ?`
    ).run(JSON.stringify(sections), now, sessionId, cacheKey);
  } else if (fallbackOutline) {
    db.prepare(
      `INSERT INTO visualization_cache (session_id, cache_key, outline_json, sections_json, updated_at)
       VALUES (?, ?, ?, ?, ?)`
    ).run(sessionId, cacheKey, JSON.stringify(fallbackOutline), JSON.stringify(sections), now);
  }
}

export function getCachedTts(cacheKey) {
  const row = db
    .prepare(
      `SELECT language_code, speaker, mime_type, audio_base64 FROM tts_cache WHERE cache_key = ?`
    )
    .get(cacheKey);
  if (!row) return null;
  return {
    languageCode: row.language_code,
    speaker: row.speaker,
    mimeType: row.mime_type,
    audioBase64: row.audio_base64,
    cached: true,
  };
}

export function saveCachedTts(cacheKey, { languageCode, speaker, mimeType, audioBase64 }) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO tts_cache (cache_key, language_code, speaker, mime_type, audio_base64, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(cacheKey, languageCode, speaker, mimeType, audioBase64, now);

  db.prepare(
    `DELETE FROM tts_cache WHERE cache_key NOT IN (
       SELECT cache_key FROM tts_cache ORDER BY created_at DESC LIMIT 200
     )`
  ).run();
}

export function getAppState(sessionId) {
  const courses = db
    .prepare(`SELECT * FROM courses WHERE session_id = ? ORDER BY created_at DESC`)
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      skill: row.skill,
      title: row.title,
      subtitle: row.subtitle,
      level: row.level,
      goal: row.goal,
      dailyMinutes: row.daily_minutes,
      language: row.language,
      estimatedWeeks: row.estimated_weeks,
      modules: JSON.parse(row.modules_json),
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    }));

  const progressRows = db
    .prepare(`SELECT * FROM lesson_progress WHERE session_id = ?`)
    .all(sessionId);
  const lessonProgress = {};
  for (const row of progressRows) {
    lessonProgress[row.lesson_id] = {
      lessonId: row.lesson_id,
      courseId: row.course_id,
      completed: Boolean(row.completed),
      completedAt: row.completed_at,
      exerciseSubmission: row.exercise_submission,
      exerciseFeedback: row.exercise_feedback,
      knowledgeScore: row.knowledge_score,
    };
  }

  const contentRows = db
    .prepare(`SELECT lesson_id, content_json FROM lesson_contents WHERE session_id = ?`)
    .all(sessionId);
  const lessonContents = {};
  for (const row of contentRows) {
    lessonContents[row.lesson_id] = JSON.parse(row.content_json);
  }

  const quizAttempts = db
    .prepare(`SELECT * FROM quiz_attempts WHERE session_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      courseId: row.course_id,
      title: row.title,
      questions: JSON.parse(row.questions_json),
      answers: JSON.parse(row.answers_json),
      score: row.score,
      total: row.total,
      percentage: row.percentage,
      language: row.language,
      createdAt: row.created_at,
    }));

  const tutorRows = db
    .prepare(`SELECT * FROM tutor_messages WHERE session_id = ? ORDER BY created_at ASC`)
    .all(sessionId);
  const tutorByCourse = {};
  for (const row of tutorRows) {
    if (!tutorByCourse[row.course_id]) tutorByCourse[row.course_id] = [];
    tutorByCourse[row.course_id].push({
      id: row.id,
      courseId: row.course_id,
      lessonId: row.lesson_id,
      role: row.role,
      content: row.content,
      language: row.language,
      isDemo: Boolean(row.is_demo),
      createdAt: row.created_at,
    });
  }

  const dailyLogs = db
    .prepare(`SELECT * FROM daily_logs WHERE session_id = ? ORDER BY date DESC LIMIT 30`)
    .all(sessionId);
  const todayStr = todayIsoDate();
  const todayLog = dailyLogs.find((d) => d.date === todayStr) || {
    date: todayStr,
    minutes_studied: 0,
    lessons_completed: 0,
    quizzes_taken: 0,
  };

  const totalLessons = courses.reduce(
    (sum, c) => sum + c.modules.reduce((mSum, m) => mSum + m.lessons.length, 0),
    0
  );
  const completedLessons = Object.values(lessonProgress).filter((p) => p.completed).length;
  const overallProgress = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const avgQuizScore = quizAttempts.length
    ? Math.round(quizAttempts.reduce((sum, q) => sum + q.percentage, 0) / quizAttempts.length)
    : 0;
  const streak = calculateStreak(dailyLogs);

  const dailyGoalMinutes = courses[0]?.dailyMinutes || 30;
  const hasHighQuiz = quizAttempts.some((q) => q.percentage >= 80);
  const hasCompletedCourse = courses.some((c) => {
    const ids = c.modules.flatMap((m) => m.lessons.map((l) => l.id));
    return ids.length > 0 && ids.every((id) => lessonProgress[id]?.completed);
  });

  const achievements = [
    {
      id: 'first_path',
      title: 'Pathfinder',
      description: 'Created your first personalised roadmap',
      unlocked: courses.length >= 1,
    },
    {
      id: 'first_lesson',
      title: 'First Milestone',
      description: 'Completed your first interactive lesson',
      unlocked: completedLessons >= 1,
    },
    {
      id: 'quiz_ace',
      title: 'Sharp Recall',
      description: 'Scored 80%+ on an AI checkpoint quiz',
      unlocked: hasHighQuiz,
    },
    {
      id: 'daily_habit',
      title: 'Daily Momentum',
      description: 'Hit your daily study goal or 2-day streak',
      unlocked: todayLog.minutes_studied >= dailyGoalMinutes || streak >= 2,
    },
    {
      id: 'course_graduate',
      title: 'Skill Finisher',
      description: 'Completed every lesson in a course',
      unlocked: hasCompletedCourse,
    },
  ];

  return {
    courses,
    lessonProgress,
    lessonContents,
    quizAttempts,
    tutorByCourse,
    stats: {
      totalCourses: courses.length,
      totalLessons,
      completedLessons,
      overallProgress,
      avgQuizScore,
      quizzesTaken: quizAttempts.length,
      streak,
      todayMinutes: todayLog.minutes_studied,
      dailyGoalMinutes,
    },
    achievements,
    flashcards: listFlashcards(sessionId),
    codingSubmissions: listCodingSubmissions(sessionId),
    mockInterviews: listMockInterviews(sessionId),
    user: getUserBySession(sessionId),
  };
}

function mapFlashcardRow(row) {
  return {
    id: row.id,
    courseId: row.course_id || null,
    lessonId: row.lesson_id || null,
    source: row.source || 'manual',
    front: row.front,
    back: row.back,
    hint: row.hint || '',
    language: row.language || 'en-IN',
    ease: Number(row.ease) || 2.5,
    intervalDays: Number(row.interval_days) || 0,
    repetitions: Number(row.repetitions) || 0,
    dueAt: row.due_at,
    lastReviewedAt: row.last_reviewed_at || null,
    createdAt: row.created_at,
  };
}

export function listFlashcards(sessionId) {
  return db
    .prepare(`SELECT * FROM flashcards WHERE session_id = ? ORDER BY due_at ASC, created_at DESC`)
    .all(sessionId)
    .map(mapFlashcardRow);
}

export function getFlashcardById(sessionId, cardId) {
  const row = db
    .prepare(`SELECT * FROM flashcards WHERE id = ? AND session_id = ?`)
    .get(cardId, sessionId);
  return row ? mapFlashcardRow(row) : null;
}

export function createFlashcards(sessionId, cards = []) {
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO flashcards (id, session_id, course_id, lesson_id, source, front, back, hint, language, ease, interval_days, repetitions, due_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 2.5, 0, 0, ?, ?)`
  );
  const created = [];
  for (const c of cards) {
    const front = String(c.front || '').trim().slice(0, 300);
    const back = String(c.back || '').trim().slice(0, 800);
    if (!front || !back) continue;
    const id = uid('fc');
    const dueAt = c.dueAt || now;
    stmt.run(
      id,
      sessionId,
      c.courseId || null,
      c.lessonId || null,
      c.source || 'manual',
      front,
      back,
      String(c.hint || '').trim().slice(0, 240),
      c.language || 'en-IN',
      dueAt,
      now
    );
    created.push(getFlashcardById(sessionId, id));
  }
  return created;
}

export function updateFlashcardReview(sessionId, cardId, { ease, intervalDays, repetitions, dueAt }) {
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `UPDATE flashcards
       SET ease = ?, interval_days = ?, repetitions = ?, due_at = ?, last_reviewed_at = ?
       WHERE id = ? AND session_id = ?`
    )
    .run(ease, intervalDays, repetitions, dueAt, now, cardId, sessionId);
  if (!info.changes) return null;
  return getFlashcardById(sessionId, cardId);
}

export function deleteFlashcard(sessionId, cardId) {
  const info = db
    .prepare(`DELETE FROM flashcards WHERE id = ? AND session_id = ?`)
    .run(cardId, sessionId);
  return info.changes > 0;
}

export function listCodingSubmissions(sessionId) {
  return db
    .prepare(
      `SELECT id, problem_id, language, code, passed, passed_count, total_count, created_at
       FROM coding_submissions WHERE session_id = ? ORDER BY created_at DESC LIMIT 300`
    )
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      problemId: row.problem_id,
      language: row.language,
      code: row.code,
      passed: Boolean(row.passed),
      passedCount: Number(row.passed_count) || 0,
      totalCount: Number(row.total_count) || 0,
      createdAt: row.created_at,
    }));
}

export function saveCodingSubmission(sessionId, { problemId, language, code, passed, passedCount, totalCount }) {
  const id = uid('code');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO coding_submissions (id, session_id, problem_id, language, code, passed, passed_count, total_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    problemId,
    language,
    String(code || '').slice(0, 12000),
    passed ? 1 : 0,
    Math.max(0, Number(passedCount) || 0),
    Math.max(0, Number(totalCount) || 0),
    now
  );
  if (passed) {
    recordDailyActivity(sessionId, { minutes: 3 });
  }
  return {
    id,
    problemId,
    language,
    passed: Boolean(passed),
    passedCount: Math.max(0, Number(passedCount) || 0),
    totalCount: Math.max(0, Number(totalCount) || 0),
    createdAt: now,
  };
}

function mapInterviewRow(row) {
  return {
    id: row.id,
    courseId: row.course_id || null,
    topic: row.topic,
    level: row.level,
    language: row.language,
    questions: JSON.parse(row.questions_json || '[]'),
    answers: JSON.parse(row.answers_json || '[]'),
    feedback: row.feedback_json ? JSON.parse(row.feedback_json) : null,
    score: row.score === null || row.score === undefined ? null : Number(row.score),
    status: row.status,
    createdAt: row.created_at,
  };
}

export function listMockInterviews(sessionId) {
  return db
    .prepare(`SELECT * FROM mock_interviews WHERE session_id = ? ORDER BY created_at DESC LIMIT 20`)
    .all(sessionId)
    .map(mapInterviewRow);
}

export function getMockInterviewById(sessionId, interviewId) {
  const row = db
    .prepare(`SELECT * FROM mock_interviews WHERE id = ? AND session_id = ?`)
    .get(interviewId, sessionId);
  return row ? mapInterviewRow(row) : null;
}

export function createMockInterview(sessionId, { courseId = null, topic, level, language, questions }) {
  const id = uid('intv');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO mock_interviews (id, session_id, course_id, topic, level, language, questions_json, answers_json, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, '[]', 'active', ?)`
  ).run(id, sessionId, courseId, topic, level, language, JSON.stringify(questions || []), now);
  return getMockInterviewById(sessionId, id);
}

export function saveMockInterviewAnswer(sessionId, interviewId, { questionIndex, answerText }) {
  const interview = getMockInterviewById(sessionId, interviewId);
  if (!interview) return null;
  const nextAnswers = [...interview.answers.filter((a) => a.questionIndex !== questionIndex)];
  nextAnswers.push({
    questionIndex,
    answerText: String(answerText || '').trim().slice(0, 4000),
    answeredAt: new Date().toISOString(),
  });
  nextAnswers.sort((a, b) => a.questionIndex - b.questionIndex);

  db.prepare(`UPDATE mock_interviews SET answers_json = ? WHERE id = ? AND session_id = ?`).run(
    JSON.stringify(nextAnswers),
    interviewId,
    sessionId
  );
  return getMockInterviewById(sessionId, interviewId);
}

export function completeMockInterview(sessionId, interviewId, { score, feedback }) {
  db.prepare(
    `UPDATE mock_interviews SET score = ?, feedback_json = ?, status = 'completed' WHERE id = ? AND session_id = ?`
  ).run(
    Math.min(100, Math.max(0, Math.round(Number(score) || 0))),
    JSON.stringify(feedback || {}),
    interviewId,
    sessionId
  );
  recordDailyActivity(sessionId, { minutes: 5 });
  return getMockInterviewById(sessionId, interviewId);
}

export function getUserBySession(sessionId) {
  const row = db
    .prepare(`SELECT id, email, name, created_at FROM users WHERE primary_session_id = ?`)
    .get(sessionId);
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
  };
}

export function getUserByEmailWithHash(email) {
  const row = db
    .prepare(`SELECT * FROM users WHERE email = ?`)
    .get(email);
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    primarySessionId: row.primary_session_id,
    createdAt: row.created_at,
  };
}

export function createUser({ email, name, passwordHash, primarySessionId }) {
  const id = uid('usr');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO users (id, email, name, password_hash, primary_session_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, email, name, passwordHash, primarySessionId, now);
  return { id, email, name, createdAt: now };
}

export function exportSessionData(sessionId) {
  const state = getAppState(sessionId);
  const dailyLogs = db
    .prepare(`SELECT date, minutes_studied, lessons_completed, quizzes_taken FROM daily_logs WHERE session_id = ? ORDER BY date DESC`)
    .all(sessionId);
  return {
    exportedAt: new Date().toISOString(),
    app: 'SkillSaathi',
    user: state.user,
    stats: state.stats,
    achievements: state.achievements,
    courses: state.courses,
    lessonContents: state.lessonContents,
    lessonProgress: state.lessonProgress,
    quizAttempts: state.quizAttempts,
    tutorByCourse: state.tutorByCourse,
    flashcards: state.flashcards,
    codingSubmissions: state.codingSubmissions,
    mockInterviews: state.mockInterviews,
    dailyLogs,
  };
}

export function deleteAccountAndData(sessionId) {
  const tables = [
    'courses',
    'lesson_contents',
    'lesson_progress',
    'quiz_attempts',
    'tutor_messages',
    'daily_logs',
    'visualization_cache',
    'flashcards',
    'coding_submissions',
    'mock_interviews',
  ];
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const table of tables) {
      db.prepare(`DELETE FROM ${table} WHERE session_id = ?`).run(sessionId);
    }
    db.prepare(`DELETE FROM users WHERE primary_session_id = ?`).run(sessionId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
