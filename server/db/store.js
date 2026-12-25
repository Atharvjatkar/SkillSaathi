import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

fs.mkdirSync(config.dataDir, { recursive: true });
const dbPath = path.join(config.dataDir, 'skillsaathi.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS courses (
    id TEXT PRIMARY KEY,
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

  CREATE TABLE IF NOT EXISTS lesson_contents (
    lesson_id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL,
    content_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS lesson_progress (
    lesson_id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    exercise_submission TEXT,
    exercise_feedback TEXT,
    knowledge_score INTEGER
  );

  CREATE TABLE IF NOT EXISTS quiz_attempts (
    id TEXT PRIMARY KEY,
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

  CREATE TABLE IF NOT EXISTS tutor_messages (
    id TEXT PRIMARY KEY,
    course_id TEXT NOT NULL,
    lesson_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    language TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_logs (
    date TEXT PRIMARY KEY,
    minutes_studied INTEGER NOT NULL DEFAULT 0,
    lessons_completed INTEGER NOT NULL DEFAULT 0,
    quizzes_taken INTEGER NOT NULL DEFAULT 0
  );
`);

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

export function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export function normalizeModules(courseId, rawModules) {
  return (rawModules || []).map((mod, mIdx) => {
    const modId = mod.id || `${courseId}_m${mIdx + 1}`;
    const lessons = (mod.lessons || []).map((lesson, lIdx) => ({
      id: lesson.id || `${modId}_l${lIdx + 1}`,
      title: lesson.title || `Lesson ${lIdx + 1}`,
      summary: lesson.summary || '',
      durationMinutes: Number(lesson.durationMinutes) || 15,
    }));
    return {
      id: modId,
      title: mod.title || `Module ${mIdx + 1}`,
      milestone: mod.milestone || '',
      lessons,
    };
  });
}

export function createCourse({ skill, title, subtitle, level, goal, dailyMinutes, language, estimatedWeeks, modules, isDemo }) {
  const id = uid('course');
  const normalizedModules = normalizeModules(id, modules);
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO courses (id, skill, title, subtitle, level, goal, daily_minutes, language, estimated_weeks, modules_json, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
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

  return getCourseById(id);
}

export function getCourseById(courseId) {
  const row = db.prepare(`SELECT * FROM courses WHERE id = ?`).get(courseId);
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

export function deleteCourse(courseId) {
  db.prepare(`DELETE FROM lesson_contents WHERE course_id = ?`).run(courseId);
  db.prepare(`DELETE FROM lesson_progress WHERE course_id = ?`).run(courseId);
  db.prepare(`DELETE FROM quiz_attempts WHERE course_id = ?`).run(courseId);
  db.prepare(`DELETE FROM tutor_messages WHERE course_id = ?`).run(courseId);
  db.prepare(`DELETE FROM courses WHERE id = ?`).run(courseId);
}

export function findLessonInCourse(course, lessonId) {
  for (const mod of course.modules) {
    const found = mod.lessons.find((l) => l.id === lessonId);
    if (found) return { module: mod, lesson: found };
  }
  return null;
}

export function getLessonContent(lessonId) {
  const row = db.prepare(`SELECT * FROM lesson_contents WHERE lesson_id = ?`).get(lessonId);
  return row ? JSON.parse(row.content_json) : null;
}

export function saveLessonContent(courseId, lessonId, content) {
  db.prepare(
    `INSERT INTO lesson_contents (lesson_id, course_id, content_json, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET content_json = excluded.content_json, updated_at = excluded.updated_at`
  ).run(lessonId, courseId, JSON.stringify(content), new Date().toISOString());
}

export function recordDailyActivity({ minutes = 0, lessonsCompleted = 0, quizzesTaken = 0 }) {
  const today = todayIsoDate();
  db.prepare(
    `INSERT INTO daily_logs (date, minutes_studied, lessons_completed, quizzes_taken)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(date) DO UPDATE SET
       minutes_studied = daily_logs.minutes_studied + excluded.minutes_studied,
       lessons_completed = daily_logs.lessons_completed + excluded.lessons_completed,
       quizzes_taken = daily_logs.quizzes_taken + excluded.quizzes_taken`
  ).run(today, minutes, lessonsCompleted, quizzesTaken);
}

export function markLessonComplete(courseId, lessonId, durationMinutes = 15, knowledgeScore = null) {
  const existing = db.prepare(`SELECT completed FROM lesson_progress WHERE lesson_id = ?`).get(lessonId);
  const alreadyDone = Boolean(existing?.completed);

  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, course_id, completed, completed_at, knowledge_score)
     VALUES (?, ?, 1, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       completed = 1,
       completed_at = COALESCE(lesson_progress.completed_at, excluded.completed_at),
       knowledge_score = COALESCE(excluded.knowledge_score, lesson_progress.knowledge_score)`
  ).run(lessonId, courseId, new Date().toISOString(), knowledgeScore);

  if (!alreadyDone) {
    recordDailyActivity({ minutes: durationMinutes, lessonsCompleted: 1 });
  }
}

export function saveExerciseFeedback(courseId, lessonId, submission, feedback) {
  db.prepare(
    `INSERT INTO lesson_progress (lesson_id, course_id, completed, exercise_submission, exercise_feedback)
     VALUES (?, ?, 0, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET
       exercise_submission = excluded.exercise_submission,
       exercise_feedback = excluded.exercise_feedback`
  ).run(lessonId, courseId, submission, feedback);
}

export function saveQuizAttempt({ courseId, title, questions, answers, score, total, percentage, language }) {
  const id = uid('quiz');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO quiz_attempts (id, course_id, title, questions_json, answers_json, score, total, percentage, language, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, courseId, title, JSON.stringify(questions), JSON.stringify(answers), score, total, percentage, language, createdAt);

  recordDailyActivity({ minutes: 5, quizzesTaken: 1 });
  return { id, courseId, title, questions, answers, score, total, percentage, language, createdAt };
}

export function addTutorMessage({ courseId, lessonId = null, role, content, language, isDemo = false }) {
  const id = uid('msg');
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO tutor_messages (id, course_id, lesson_id, role, content, language, is_demo, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, courseId, lessonId, role, content, language, isDemo ? 1 : 0, createdAt);
  return { id, courseId, lessonId, role, content, language, isDemo: Boolean(isDemo), createdAt };
}

export function getTutorMessages(courseId, limit = 30) {
  return db
    .prepare(`SELECT * FROM tutor_messages WHERE course_id = ? ORDER BY created_at ASC LIMIT ?`)
    .all(courseId, limit)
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
    dailyLogs.filter((d) => d.minutes_studied > 0 || d.lessons_completed > 0 || d.quizzes_taken > 0).map((d) => d.date)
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

export function getAppState() {
  const courses = db
    .prepare(`SELECT * FROM courses ORDER BY created_at DESC`)
    .all()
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

  const progressRows = db.prepare(`SELECT * FROM lesson_progress`).all();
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

  const contentRows = db.prepare(`SELECT lesson_id, content_json FROM lesson_contents`).all();
  const lessonContents = {};
  for (const row of contentRows) {
    lessonContents[row.lesson_id] = JSON.parse(row.content_json);
  }

  const quizAttempts = db
    .prepare(`SELECT * FROM quiz_attempts ORDER BY created_at DESC LIMIT 30`)
    .all()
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

  const tutorRows = db.prepare(`SELECT * FROM tutor_messages ORDER BY created_at ASC`).all();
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

  const dailyLogs = db.prepare(`SELECT * FROM daily_logs ORDER BY date DESC LIMIT 30`).all();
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
  };
}
