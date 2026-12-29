import { config, getLanguageMeta } from '../config.js';
import {
  extractJson,
  extractTextWithVision,
  generateChatCompletion,
  SarvamApiError,
} from './sarvam.js';

const MAX_NOTES_CHARS = 16_000;
const MIN_NOTES_CHARS = 30;
const MIN_PDF_READABLE_CHARS = 40;

const DEMO_PDF_ERROR_MESSAGE =
  'Reading scanned or compressed PDFs requires SARVAM_API_KEY (Sarvam Document AI). Paste your text notes instead in Demo Mode.';

function createHttpError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  if (status === 400) err.name = 'ValidationError';
  return err;
}

function cleanNotesText(raw) {
  return String(raw ?? '')
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function unescapePdfLiteral(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    i += 1;
    if (i >= raw.length) break;
    const esc = raw[i];
    if (esc === 'n') out += '\n';
    else if (esc === 'r') out += '\r';
    else if (esc === 't') out += '\t';
    else if (esc === 'b' || esc === 'f') out += ' ';
    else if (esc === '\r' || esc === '\n') {
      if (esc === '\r' && raw[i + 1] === '\n') i += 1;
    } else if (esc >= '0' && esc <= '7') {
      const octMatch = raw.slice(i, i + 3).match(/^[0-7]{1,3}/);
      if (octMatch) {
        const code = parseInt(octMatch[0], 8);
        if (code >= 32 && code <= 126) out += String.fromCharCode(code);
        i += octMatch[0].length - 1;
      }
    } else {
      out += esc;
    }
  }
  return out;
}

function stripNonPrintable(text) {
  return String(text ?? '')
    .replace(/[^\x20-\x7E\n\r\t\u00A0-\uFFFF]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractLiteralsFromSegment(segment) {
  const parts = [];
  const literalRe = /\((?:\\[\s\S]|[^\\()])*\)/g;
  let match;
  while ((match = literalRe.exec(segment)) !== null) {
    const inner = match[0].slice(1, -1);
    const decoded = unescapePdfLiteral(inner);
    if (decoded) parts.push(decoded);
  }
  return parts;
}

function extractBasicPdfText(buffer) {
  const raw = buffer.toString('latin1');
  const btEtRe = /BT\b([\s\S]*?)ET\b/g;
  const chunks = [];

  let blockMatch;
  while ((blockMatch = btEtRe.exec(raw)) !== null) {
    const block = blockMatch[1];
    // Handle TJ arrays like [(Hello) -20 ( World)] TJ and single Tj/'/" operators
    const opRe = /\[([\s\S]*?)\]\s*TJ|\((?:\\[\s\S]|[^\\()])*\)\s*(?:Tj|'|")/g;
    let opMatch;
    let foundOperator = false;

    while ((opMatch = opRe.exec(block)) !== null) {
      foundOperator = true;
      if (opMatch[1] !== undefined) {
        const joined = extractLiteralsFromSegment(opMatch[1]).join('');
        if (joined.trim()) chunks.push(joined);
      } else {
        const single = extractLiteralsFromSegment(opMatch[0]).join('');
        if (single.trim()) chunks.push(single);
      }
    }

    if (!foundOperator) {
      const fallbackParts = extractLiteralsFromSegment(block);
      if (fallbackParts.length) {
        chunks.push(fallbackParts.join(' '));
      }
    }
  }

  return stripNonPrintable(chunks.join('\n'));
}

/**
 * Extract plain text from an uploaded notes file (.txt, .md, or .pdf).
 */
export async function extractTextFromUpload({ file, languageCode = 'en-IN', sarvamConfigured = false }) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw createHttpError('Please upload a non-empty .txt, .md, or .pdf file.', 400);
  }

  const mimetype = String(file.mimetype || '').toLowerCase().trim();
  const originalname = String(file.originalname || '').trim();
  const lowerName = originalname.toLowerCase();

  const isPlainText =
    mimetype === 'text/plain' ||
    mimetype === 'text/markdown' ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md');

  if (isPlainText) {
    const text = cleanNotesText(file.buffer.toString('utf8'));
    return {
      text,
      extractor: 'utf8',
    };
  }

  const isPdf = mimetype === 'application/pdf' || lowerName.endsWith('.pdf');
  if (isPdf) {
    if (sarvamConfigured) {
      const res = await extractTextWithVision({
        buffer: file.buffer,
        mimetype: 'application/pdf',
        filename: originalname || 'notes.pdf',
        languageCode,
      });
      return {
        text: cleanNotesText(res?.text || ''),
        extractor: 'sarvam-vision-v1',
      };
    }

    const extracted = extractBasicPdfText(file.buffer);
    const readableCount = extracted.replace(/\s+/g, ' ').trim().length;
    if (readableCount < MIN_PDF_READABLE_CHARS) {
      throw new SarvamApiError(DEMO_PDF_ERROR_MESSAGE, 503);
    }

    return {
      text: extracted,
      extractor: 'basic-pdf',
    };
  }

  throw createHttpError(
    'Unsupported file type. Please upload a .txt, .md, or .pdf file.',
    400
  );
}

function clampString(value, maxLen) {
  const s = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(0, maxLen - 3)).trimEnd()}...`;
}

function inferSkillFromNotes(notesText, explicitTitle) {
  const fromTitle = clampString(explicitTitle, 60);
  if (fromTitle) return fromTitle;

  const firstLine = notesText
    .split('\n')
    .map((line) => line.replace(/^#+\s*/, '').replace(/^[-*•\d.)\s]+/, '').trim())
    .find((line) => line.length >= 3);

  return clampString(firstLine || 'Uploaded Study Notes', 60);
}

function extractNoteTopics(notesText) {
  const lines = notesText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const headings = [];
  const bodies = [];

  for (const line of lines) {
    const cleanLine = line
      .replace(/^#+\s*/, '')
      .replace(/^[-*•]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .trim();

    if (!cleanLine) continue;
    const looksLikeHeading =
      /^#+\s/.test(line) ||
      (/^[A-Za-z0-9\u0900-\u0DFF][^.!?]{2,65}:?$/.test(cleanLine) &&
        cleanLine.split(/\s+/).length <= 8);

    if (looksLikeHeading) {
      headings.push(cleanLine.replace(/:$/, ''));
    } else {
      bodies.push(cleanLine);
    }
  }

  const sentences = notesText
    .replace(/\n+/g, ' ')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 15);

  return { headings, bodies, sentences };
}

function buildDemoCourseFromNotes({ notesText, title, level, dailyMinutes, langMeta }) {
  const skill = inferSkillFromNotes(notesText, title);
  const courseTitle = clampString(title, 100) || `${skill}: Notes Roadmap`;
  const { headings, bodies, sentences } = extractNoteTopics(notesText);

  const topicPool = [];
  for (const h of headings) {
    if (!topicPool.includes(h)) topicPool.push(h);
  }
  for (const s of sentences) {
    const shortTopic = clampString(s.split(/[:;,-]/)[0] || s, 56);
    if (shortTopic.length >= 6 && !topicPool.includes(shortTopic)) {
      topicPool.push(shortTopic);
    }
    if (topicPool.length >= 8) break;
  }

  const fallbackTopics = [
    `${skill} Foundations`,
    'Core Concepts & Terminology',
    'Key Mechanisms & Examples',
    'Applied Problem Solving',
    'Edge Cases & Review',
    'Synthesis & Mastery Check',
  ];
  while (topicPool.length < 6) {
    topicPool.push(fallbackTopics[topicPool.length % fallbackTopics.length]);
  }

  const snippetPool = [...bodies, ...sentences];
  const lessonDuration = Math.min(45, Math.max(10, Math.round(Number(dailyMinutes) || 20)));
  const moduleCount = topicPool.length >= 6 && notesText.length > 260 ? 3 : 2;
  const modules = [];

  for (let m = 0; m < moduleCount; m += 1) {
    const t1 = topicPool[m * 2] || fallbackTopics[m * 2];
    const t2 = topicPool[m * 2 + 1] || fallbackTopics[m * 2 + 1];
    const s1 = clampString(
      snippetPool[m * 2] || `Break down "${t1}" directly from your notes and summarize the core ideas.`,
      180
    );
    const s2 = clampString(
      snippetPool[m * 2 + 1] || `Practice applying "${t2}" with concrete examples drawn from your study notes.`,
      180
    );

    modules.push({
      title: `Module ${m + 1}: ${clampString(t1, 52)}`,
      milestone: `Explain and apply ${clampString(t1, 40)} & ${clampString(t2, 40)} without checking notes.`,
      lessons: [
        {
          title: clampString(t1, 70),
          summary: s1,
          durationMinutes: lessonDuration,
        },
        {
          title: clampString(t2, 70),
          summary: s2,
          durationMinutes: lessonDuration,
        },
      ],
    });
  }

  const normalizedLevel = clampString(level, 24) || 'beginner';
  return {
    skill,
    title: courseTitle,
    subtitle: `Demo roadmap (${normalizedLevel}, ${lessonDuration} min/day, ${langMeta.name}) structured from your uploaded notes.`,
    estimatedWeeks: 2,
    modules,
    isDemo: true,
  };
}

function validateAndNormalizeCourse(raw, { fallbackSkill, fallbackTitle, dailyMinutes }) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.modules) || raw.modules.length === 0) {
    throw new SarvamApiError('Sarvam LLM returned an invalid course structure (missing modules).', 502);
  }

  const defaultDuration = Math.min(60, Math.max(10, Math.round(Number(dailyMinutes) || 20)));
  const modules = raw.modules
    .map((mod, idx) => {
      if (!mod || typeof mod !== 'object' || !Array.isArray(mod.lessons)) return null;
      const lessons = mod.lessons
        .map((lesson, lIdx) => {
          if (!lesson || typeof lesson !== 'object') return null;
          const lTitle = clampString(lesson.title, 100) || `Lesson ${lIdx + 1}`;
          const summary = clampString(lesson.summary || lesson.description, 320);
          if (!summary) return null;
          const mins = Number(lesson.durationMinutes);
          return {
            title: lTitle,
            summary,
            durationMinutes: Number.isFinite(mins) && mins >= 5 && mins <= 180 ? Math.round(mins) : defaultDuration,
          };
        })
        .filter(Boolean);

      if (lessons.length === 0) return null;
      return {
        title: clampString(mod.title, 100) || `Module ${idx + 1}`,
        milestone:
          clampString(mod.milestone, 200) ||
          `Master the concepts covered in Module ${idx + 1}.`,
        lessons,
      };
    })
    .filter(Boolean);

  if (modules.length === 0) {
    throw new SarvamApiError('Sarvam LLM returned modules without valid lessons.', 502);
  }

  const weeks = Number(raw.estimatedWeeks);
  return {
    skill: clampString(raw.skill, 60) || fallbackSkill,
    title: clampString(raw.title, 120) || fallbackTitle || `${fallbackSkill} Roadmap`,
    subtitle:
      clampString(raw.subtitle, 220) ||
      'Structured learning roadmap generated directly from your notes.',
    estimatedWeeks: Number.isFinite(weeks) && weeks >= 1 && weeks <= 24 ? Math.round(weeks) : 3,
    modules,
  };
}

/**
 * Generate a structured learning roadmap from pasted or extracted study notes.
 */
export async function generateCourseFromNotes({
  notesText,
  title = '',
  level = 'beginner',
  dailyMinutes = 20,
  language = 'en-IN',
  sarvamConfigured = false,
}) {
  const cleaned = cleanNotesText(notesText);
  if (cleaned.length < MIN_NOTES_CHARS) {
    throw createHttpError(
      `Notes must contain at least ${MIN_NOTES_CHARS} characters to build a course roadmap.`,
      400
    );
  }

  const clampedNotes = cleaned.slice(0, MAX_NOTES_CHARS);
  const langMeta = getLanguageMeta(language);
  const clampedMinutes = Math.min(180, Math.max(5, Math.round(Number(dailyMinutes) || 20)));
  const cleanTitle = clampString(title, 120);
  const cleanLevel = clampString(level, 30) || 'beginner';

  if (!sarvamConfigured) {
    return buildDemoCourseFromNotes({
      notesText: clampedNotes,
      title: cleanTitle,
      level: cleanLevel,
      dailyMinutes: clampedMinutes,
      langMeta,
    });
  }

  const systemPrompt = [
    'You are SkillSaathi, an expert curriculum designer.',
    `Analyze the learner's uploaded study notes and convert them into a structured learning roadmap written in ${langMeta.name} (${langMeta.nativeName}).`,
    'Stay strictly grounded in the concepts, terminology, and sequence found in the uploaded notes—do not invent unrelated topics.',
    'Return ONLY valid JSON matching this exact schema (no markdown fences, no extra commentary):',
    '{ "skill": "Short topic name", "title": "...", "subtitle": "...", "estimatedWeeks": 3, "modules": [{ "title": "Module 1: ...", "milestone": "...", "lessons": [{ "title": "...", "summary": "...", "durationMinutes": 20 }] }] }',
    'Include 2 to 4 progressive modules with 2 to 4 focused lessons each.',
  ].join('\n');

  const userPrompt = [
    cleanTitle ? `Preferred Course Title: ${cleanTitle}` : 'Preferred Course Title: (infer from notes)',
    `Learner Level: ${cleanLevel}`,
    `Daily Study Time: ${clampedMinutes} minutes/day`,
    `Output Language: ${langMeta.name} (${langMeta.nativeName})`,
    '',
    '--- LEARNER NOTES START ---',
    clampedNotes,
    '--- LEARNER NOTES END ---',
  ].join('\n');

  const completion = await generateChatCompletion({
    model: config.models.curriculum,
    temperature: 0.4,
    maxTokens: 2200,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
  });

  const parsed = extractJson(completion.content);
  const normalized = validateAndNormalizeCourse(parsed, {
    fallbackSkill: inferSkillFromNotes(clampedNotes, cleanTitle),
    fallbackTitle: cleanTitle,
    dailyMinutes: clampedMinutes,
  });

  return {
    ...normalized,
    isDemo: false,
  };
}
