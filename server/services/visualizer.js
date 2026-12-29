import crypto from 'node:crypto';
import {
  config,
  getLanguageMeta,
  isSarvamConfigured,
  isSupportedLanguage,
  SUPPORTED_LANGUAGES,
} from '../config.js';
import { extractJson, generateChatCompletion, SarvamApiError, SarvamConfigError } from './sarvam.js';
import { tryComputeCodeTrace } from './codeTracer.js';

export const ALLOWED_TYPES = new Set(['array', 'stack', 'linked_list']);
export const ALLOWED_OPERATIONS = new Set(['traversal', 'insert', 'delete', 'search', 'push', 'pop']);
export const ALLOWED_ACTIONS = new Set([
  'init',
  'visit',
  'compare',
  'highlight',
  'insert',
  'delete',
  'push',
  'pop',
  'found',
  'done',
]);

export const SECTION_ORDER = [
  { key: 'hook', defaultTitle: 'Why It Matters', defaultSceneCount: 2 },
  { key: 'core_idea', defaultTitle: 'Core Idea', defaultSceneCount: 3 },
  { key: 'worked_example', defaultTitle: 'Worked Example', defaultSceneCount: 3 },
  { key: 'common_mistake', defaultTitle: 'Common Mistake', defaultSceneCount: 2 },
  { key: 'recap', defaultTitle: 'Quick Recap', defaultSceneCount: 2 },
];

export const ALLOWED_VISUAL_STYLES = new Set([
  'flow',
  'timeline',
  'comparison',
  'tree_concept_map',
  'code_trace',
  'data_structures',
  'equations_graphs',
  'language_breakdown',
  'animated_diagram',
]);

export const ALLOWED_ELEMENT_TYPES = new Set([
  'text',
  'box',
  'arrow',
  'code_block',
  'array',
  'table',
  'tree_graph',
  'variable_panel',
]);

export const ALLOWED_ACTION_TYPES = new Set([
  'appear',
  'move',
  'connect',
  'highlight',
  'change_value',
  'remove',
]);

export const ALLOWED_ZONES = new Set(['top', 'left', 'center', 'right', 'bottom']);
const MAX_NARRATION_CHARS = 420;
const EXTRA_LANGUAGE_NAMES = {
  fr: 'French',
  'fr-fr': 'French',
  es: 'Spanish',
  'es-es': 'Spanish',
  de: 'German',
  'de-de': 'German',
  ja: 'Japanese',
  'ja-jp': 'Japanese',
  zh: 'Mandarin Chinese',
  ko: 'Korean',
  ar: 'Arabic',
  sa: 'Sanskrit',
  ur: 'Urdu',
};

function validationError(message) {
  const err = new Error(message);
  err.status = 400;
  err.name = 'ValidationError';
  return err;
}

export function resolveSupportedLanguageCode(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower === 'auto' || lower === 'same' || lower === 'none') return null;

  const exact = SUPPORTED_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === lower ||
      l.name.toLowerCase() === lower ||
      l.nativeName.toLowerCase() === lower
  );
  if (exact) return exact.code;

  // Match short ISO tags like "en", "hi", "mr", "ta"
  const shortMatch = SUPPORTED_LANGUAGES.find(
    (l) => l.code.split('-')[0].toLowerCase() === lower
  );
  if (shortMatch) return shortMatch.code;

  return raw;
}

export function describeLanguage(codeOrName, fallbackMeta) {
  const resolved = resolveSupportedLanguageCode(codeOrName);
  if (!resolved) {
    return {
      code: fallbackMeta.code,
      name: fallbackMeta.name,
      nativeName: fallbackMeta.nativeName,
      ttsSupported: true,
    };
  }
  if (isSupportedLanguage(resolved)) {
    const meta = getLanguageMeta(resolved);
    return {
      code: meta.code,
      name: meta.name,
      nativeName: meta.nativeName,
      ttsSupported: true,
    };
  }
  const friendlyName = EXTRA_LANGUAGE_NAMES[resolved.toLowerCase()] || resolved;
  return {
    code: resolved,
    name: friendlyName,
    nativeName: friendlyName,
    ttsSupported: false,
  };
}

export function computeVisualizationCacheKey({
  sourceType = 'lesson',
  sourceId = '',
  title = '',
  content = '',
  level = 'Beginner',
  learnerLanguage = 'en-IN',
  targetLanguage = 'auto',
}) {
  const hashInput = JSON.stringify({
    v: 6,
    sourceType: String(sourceType).slice(0, 40),
    sourceId: String(sourceId).slice(0, 100),
    title: String(title).trim().slice(0, 200),
    contentHash: crypto
      .createHash('sha256')
      .update(String(content || '').trim().slice(0, 4000))
      .digest('hex')
      .slice(0, 24),
    level: String(level || 'Beginner'),
    learnerLanguage: String(learnerLanguage || 'en-IN'),
    targetLanguage: String(targetLanguage || 'auto'),
  });
  return crypto.createHash('sha256').update(hashInput).digest('hex').slice(0, 32);
}

function clampNarrationText(rawText) {
  const clean = String(rawText || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  if (clean.length <= MAX_NARRATION_CHARS) return clean;
  const slice = clean.slice(0, MAX_NARRATION_CHARS);
  const lastStop = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('। '), slice.lastIndexOf('? '));
  return lastStop > 120 ? slice.slice(0, lastStop + 1) : `${slice.slice(0, MAX_NARRATION_CHARS - 3).trim()}...`;
}

function sanitizeZone(rawZone, type) {
  const lower = String(rawZone || '').trim().toLowerCase();
  if (ALLOWED_ZONES.has(lower)) return lower;
  if (type === 'text') return 'top';
  if (type === 'variable_panel') return 'right';
  if (type === 'code_block' || type === 'table' || type === 'tree_graph') return 'left';
  return 'center';
}

function sanitizeElementProps(type, rawProps) {
  const p = rawProps && typeof rawProps === 'object' ? { ...rawProps } : {};
  // Strip any accidental pixel coordinate hints from model output
  delete p.x;
  delete p.y;
  delete p.width;
  delete p.height;
  delete p.left;
  delete p.top;

  switch (type) {
    case 'text':
      return {
        text: String(p.text || p.title || '').trim().slice(0, 220),
        subtext: String(p.subtext || p.subtitle || '').trim().slice(0, 180),
        variant: ['heading', 'callout', 'note', 'badge'].includes(p.variant)
          ? p.variant
          : 'callout',
      };

    case 'box':
      return {
        title: String(p.title || p.label || '').trim().slice(0, 90),
        body: String(p.body || p.text || p.description || '').trim().slice(0, 140),
        subtext: String(p.subtext || p.note || '').trim().slice(0, 90),
        icon: p.icon ? String(p.icon).trim().toLowerCase().slice(0, 24) : '',
        speaker: p.speaker ? String(p.speaker).trim().slice(0, 50) : '',
        pronunciation: p.pronunciation ? String(p.pronunciation).trim().slice(0, 100) : '',
        tone: ['neutral', 'primary', 'accent', 'success', 'warning'].includes(p.tone)
          ? p.tone
          : 'neutral',
        tokens: Array.isArray(p.tokens)
          ? p.tokens.slice(0, 8).map((t) => ({
              word: String(t?.word || t?.text || '').slice(0, 48),
              gloss: String(t?.gloss || t?.meaning || '').slice(0, 64),
              role: String(t?.role || '').slice(0, 32),
            }))
          : [],
        fraction:
          p.fraction && typeof p.fraction === 'object'
            ? {
                numerator: Math.max(0, Math.min(24, Number(p.fraction.numerator) || 0)),
                denominator: Math.max(1, Math.min(24, Number(p.fraction.denominator) || 1)),
                label: String(p.fraction.label || '').slice(0, 60),
              }
            : null,
      };

    case 'arrow':
      return {
        fromId: String(p.fromId || p.from || '').trim().slice(0, 60),
        toId: String(p.toId || p.to || '').trim().slice(0, 60),
        label: String(p.label || '').trim().slice(0, 60),
        style: p.style === 'dashed' ? 'dashed' : 'solid',
      };

    case 'code_block':
      return {
        language: String(p.language || 'python').trim().slice(0, 30),
        lines: Array.isArray(p.lines)
          ? p.lines.slice(0, 16).map((line) => String(line ?? '').slice(0, 120))
          : String(p.code || '')
              .split('\n')
              .slice(0, 16)
              .map((line) => line.slice(0, 120)),
        highlightLines: Array.isArray(p.highlightLines)
          ? p.highlightLines.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 1)
          : [],
        output: String(p.output || '').trim().slice(0, 260),
      };

    case 'array': {
      const rawItems = Array.isArray(p.items)
        ? p.items
        : Array.isArray(p.values)
          ? p.values
          : [];
      return {
        title: String(p.title || '').trim().slice(0, 80),
        items: rawItems.slice(0, 10).map((it, idx) =>
          it && typeof it === 'object'
            ? {
                value: String(it.value ?? it.label ?? idx).slice(0, 24),
                label: String(it.label ?? idx).slice(0, 24),
                highlight: Boolean(it.highlight),
              }
            : { value: String(it).slice(0, 24), label: String(idx), highlight: false }
        ),
        pointers: Array.isArray(p.pointers)
          ? p.pointers.slice(0, 4).map((ptr) => ({
              index: Math.max(0, Math.trunc(Number(ptr?.index) || 0)),
              name: String(ptr?.name || 'ptr').slice(0, 24),
            }))
          : [],
      };
    }

    case 'table':
      return {
        title: String(p.title || '').trim().slice(0, 80),
        headers: Array.isArray(p.headers)
          ? p.headers.slice(0, 6).map((h) => String(h ?? '').slice(0, 40))
          : [],
        rows: Array.isArray(p.rows)
          ? p.rows.slice(0, 8).map((row) =>
              Array.isArray(row) ? row.slice(0, 6).map((cell) => String(cell ?? '').slice(0, 60)) : []
            )
          : [],
        highlightRow: Number.isInteger(p.highlightRow) ? p.highlightRow : null,
        highlightCol: Number.isInteger(p.highlightCol) ? p.highlightCol : null,
      };

    case 'tree_graph':
      return {
        title: String(p.title || '').trim().slice(0, 80),
        layout: ['tree', 'cycle', 'graph'].includes(p.layout) ? p.layout : 'tree',
        nodes: Array.isArray(p.nodes)
          ? p.nodes.slice(0, 8).map((n, i) => ({
              id: String(n?.id || `n${i + 1}`).slice(0, 40),
              label: String(n?.label || n?.id || '').slice(0, 50),
              sublabel: String(n?.sublabel || '').slice(0, 50),
              icon: n?.icon ? String(n.icon).trim().toLowerCase().slice(0, 24) : '',
              highlight: Boolean(n?.highlight),
            }))
          : [],
        edges: Array.isArray(p.edges)
          ? p.edges.slice(0, 10).map((e) => ({
              from: String(e?.from || '').slice(0, 40),
              to: String(e?.to || '').slice(0, 40),
              label: String(e?.label || '').slice(0, 32),
            }))
          : [],
      };

    case 'variable_panel':
      return {
        title: String(p.title || 'Variables').trim().slice(0, 60),
        variables: Array.isArray(p.variables)
          ? p.variables.slice(0, 8).map((v) => ({
              name: String(v?.name || '').slice(0, 36),
              value: String(v?.value ?? '').slice(0, 64),
              changed: Boolean(v?.changed),
            }))
          : [],
      };

    default:
      return p;
  }
}

const LANGUAGE_DETECT_POOL = [
  ...SUPPORTED_LANGUAGES.map((l) => ({
    code: l.code,
    name: l.name,
    nativeName: l.nativeName,
    patterns: [l.name.toLowerCase(), l.nativeName.toLowerCase()],
  })),
  { code: 'fr', name: 'French', nativeName: 'French', patterns: ['french', 'français'] },
  { code: 'es', name: 'Spanish', nativeName: 'Spanish', patterns: ['spanish', 'español'] },
  { code: 'de', name: 'German', nativeName: 'German', patterns: ['german', 'deutsch'] },
  { code: 'ja', name: 'Japanese', nativeName: 'Japanese', patterns: ['japanese', 'nihongo'] },
];

function inferTargetLanguageFromText({ skill = '', title = '', content = '', learnerMeta }) {
  // Check course skill & lesson title first (strongest signal for language-learning subjects)
  const primaryText = `${skill} ${title}`.toLowerCase();
  const secondaryText = String(content || '').slice(0, 500).toLowerCase();
  for (const text of [primaryText, secondaryText]) {
    for (const lang of LANGUAGE_DETECT_POOL) {
      if (lang.code === learnerMeta.code) continue;
      for (const pat of lang.patterns) {
        if (pat.length >= 4 && new RegExp(`\\b${pat}\\b`, 'i').test(text)) {
          return describeLanguage(lang.code, learnerMeta);
        }
      }
    }
  }
  return null;
}

function validateAndNormalizeOutline(rawOutline, { title, skill = '', content = '', learnerMeta, explicitTargetInfo }) {
  if (!rawOutline || typeof rawOutline !== 'object') return null;
  if (!Array.isArray(rawOutline.sections) || rawOutline.sections.length < 3) return null;

  const rawByKey = new Map();
  for (const s of rawOutline.sections) {
    if (!s || typeof s !== 'object') continue;
    const k = String(s.key || '').trim().toLowerCase();
    if (k) rawByKey.set(k, s);
  }

  // Canonical 5-section outline targeting 8-15 total scenes (default 11)
  const sections = SECTION_ORDER.map((def, idx) => {
    const picked = rawByKey.get(def.key) || rawOutline.sections[idx] || {};
    const rawCount = Number(picked.sceneCount);
    const sceneCount = Number.isInteger(rawCount)
      ? Math.min(3, Math.max(2, rawCount))
      : def.defaultSceneCount;
    const rawStyle = String(picked.style || '').trim().toLowerCase();
    const style = ALLOWED_VISUAL_STYLES.has(rawStyle) ? rawStyle : 'animated_diagram';
    return {
      key: def.key,
      title: String(picked.title || def.defaultTitle).trim().slice(0, 80),
      goal: String(picked.goal || def.defaultTitle).trim().slice(0, 220),
      sceneCount,
      style,
    };
  });

  // Ensure total scenes stays strictly between 8 and 15
  let totalTargetScenes = sections.reduce((sum, s) => sum + s.sceneCount, 0);
  if (totalTargetScenes > 15) {
    for (let i = sections.length - 1; i >= 0 && totalTargetScenes > 15; i -= 1) {
      if (sections[i].sceneCount > 2) {
        sections[i].sceneCount -= 1;
        totalTargetScenes -= 1;
      }
    }
  } else if (totalTargetScenes < 8) {
    for (let i = 0; i < sections.length && totalTargetScenes < 8; i += 1) {
      if (sections[i].sceneCount < 3) {
        sections[i].sceneCount += 1;
        totalTargetScenes += 1;
      }
    }
  }

  const rawStyles = Array.isArray(rawOutline.visualStyles) ? rawOutline.visualStyles : [];
  const visualStyles = rawStyles
    .map((st) => String(st || '').trim().toLowerCase())
    .filter((st) => ALLOWED_VISUAL_STYLES.has(st))
    .slice(0, 3);
  if (visualStyles.length === 0) {
    visualStyles.push(sections[1]?.style || 'animated_diagram');
  }

  // Target language: explicit user choice takes precedence over model inference
  let targetInfo = explicitTargetInfo;
  if (!targetInfo) {
    const modelTargetCode = String(rawOutline.targetLanguage?.code || '').trim();
    const modelTargetName = String(rawOutline.targetLanguage?.name || '').trim();
    if (
      modelTargetCode &&
      modelTargetCode.toLowerCase() !== 'same' &&
      modelTargetCode.toLowerCase() !== 'none'
    ) {
      targetInfo = describeLanguage(modelTargetCode || modelTargetName, learnerMeta);
      if (!targetInfo.ttsSupported && modelTargetName) {
        targetInfo.name = modelTargetName;
        targetInfo.nativeName = modelTargetName;
      }
    }
    if (!targetInfo || targetInfo.code === learnerMeta.code) {
      const inferred = inferTargetLanguageFromText({ skill, title, content, learnerMeta });
      targetInfo = inferred || {
        code: learnerMeta.code,
        name: learnerMeta.name,
        nativeName: learnerMeta.nativeName,
        ttsSupported: true,
      };
    }
  }

  return {
    title: String(rawOutline.title || title || 'Visual Explainer').trim().slice(0, 120),
    subjectDomain: String(rawOutline.subjectDomain || 'general').trim().slice(0, 40),
    visualStyles,
    learnerLanguage: {
      code: learnerMeta.code,
      name: learnerMeta.name,
      nativeName: learnerMeta.nativeName,
      ttsSupported: isSupportedLanguage(learnerMeta.code),
    },
    targetLanguage: targetInfo,
    sections,
    totalTargetScenes,
  };
}

/**
 * Step 1: Plan a 5-section visual outline and pick best visual styles for ANY topic.
 */
export async function planVisualizationOutline({
  sourceType = 'lesson',
  title = '',
  content = '',
  skill = '',
  level = 'Beginner',
  learnerLanguage = 'en-IN',
  targetLanguage = 'auto',
}) {
  if (!isSarvamConfigured()) {
    throw new SarvamConfigError(
      'Needs Sarvam API: add SARVAM_API_KEY in .env to generate multi-scene narrated explainers.'
    );
  }

  const startedAt = Date.now();
  const learnerMeta = getLanguageMeta(learnerLanguage);
  const explicitTargetInfo =
    targetLanguage && targetLanguage !== 'auto'
      ? describeLanguage(targetLanguage, learnerMeta)
      : null;

  const stylesList = [...ALLOWED_VISUAL_STYLES].join(', ');
  const targetInstruction = explicitTargetInfo
    ? `Target language being taught is fixed to ${explicitTargetInfo.name} (${explicitTargetInfo.code}).`
    : `Determine if this content teaches a spoken/written language (for example, teaching English tenses or Marathi phrases). If yes, set targetLanguage.code to its BCP-47 code (e.g., en-IN, hi-IN, mr-IN, ta-IN, te-IN, bn-IN, kn-IN, gu-IN, pa-IN, ml-IN, od-IN, fr, es, ja); otherwise set targetLanguage.code to "same".`;

  const systemPrompt = `You are SkillSaathi's visual explainer director.
Given any learning content (coding, spoken languages, maths, science, history, business, or general topics), design a clear 5-section visual explainer outline totaling 10-12 scenes (strictly 8-15).
Never say a topic cannot be visualized. Pick the best mix from these reusable visual styles: ${stylesList}.
${targetInstruction}

Return ONLY valid JSON matching this schema:
{
  "title": "Short engaging title written in ${learnerMeta.name}",
  "subjectDomain": "coding | language | math | science | history | business | general",
  "visualStyles": ["style1", "style2"],
  "targetLanguage": { "code": "same or BCP-47", "name": "English language name" },
  "sections": [
    { "key": "hook", "title": "...", "goal": "...", "sceneCount": 2, "style": "flow" },
    { "key": "core_idea", "title": "...", "goal": "...", "sceneCount": 2, "style": "tree_concept_map" },
    { "key": "worked_example", "title": "...", "goal": "...", "sceneCount": 3, "style": "code_trace" },
    { "key": "common_mistake", "title": "...", "goal": "...", "sceneCount": 2, "style": "comparison" },
    { "key": "recap", "title": "...", "goal": "...", "sceneCount": 2, "style": "flow" }
  ]
}`;

  const userPrompt = `Source type: ${sourceType}
Skill: ${skill || 'General'}
Learner level: ${level}
Explanation language: ${learnerMeta.name} (${learnerMeta.code})
Title: ${title}
Content excerpt:
${String(content || '').slice(0, 2600)}`;

  let outline = null;
  let lastErr = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        reasoningEffort: null,
        temperature: attempt === 1 ? 0.35 : 0.2,
        maxTokens: 1100,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const parsed = extractJson(completion.content);
      const validated = validateAndNormalizeOutline(parsed, {
        title,
        skill,
        content,
        learnerMeta,
        explicitTargetInfo,
      });
      if (validated) {
        outline = validated;
        break;
      }
      lastErr = new SarvamApiError('Visualizer outline returned invalid JSON schema', 502);
    } catch (err) {
      lastErr = err;
    }
  }

  const generationTimeMs = Date.now() - startedAt;
  if (!outline) {
    console.error(
      '[Visualize]',
      JSON.stringify({
        event: 'outline_failed',
        sceneCount: 0,
        failedSections: ['outline'],
        generationTimeMs,
      })
    );
    throw lastErr || new SarvamApiError('Failed to generate explainer outline', 502);
  }

  console.log(
    '[Visualize]',
    JSON.stringify({
      event: 'outline_planned',
      sceneCount: outline.totalTargetScenes,
      failedSections: [],
      generationTimeMs,
      visualStyles: outline.visualStyles,
    })
  );

  return {
    outline,
    generationTimeMs,
    model: config.models.curriculum,
  };
}

function normalizeAndValidateScenes(rawParsed, { section, outline }) {
  if (!rawParsed || typeof rawParsed !== 'object' || !Array.isArray(rawParsed.scenes)) {
    return null;
  }
  const minScenes = Math.min(2, Math.max(1, section.sceneCount || 2));
  if (rawParsed.scenes.length < minScenes) return null;

  const learnerCode = outline.learnerLanguage.code;
  const targetInfo = outline.targetLanguage;
  const isBilingual = targetInfo && targetInfo.code !== learnerCode;

  const normalizedScenes = [];

  for (let idx = 0; idx < Math.min(4, rawParsed.scenes.length); idx += 1) {
    const rawScene = rawParsed.scenes[idx];
    if (!rawScene || typeof rawScene !== 'object') return null;

    const caption = clampNarrationText(rawScene.caption || rawScene.narration || '');
    if (!caption) return null;

    let rawParts = Array.isArray(rawScene.speechParts) ? rawScene.speechParts : [];
    const speechParts = [];
    for (const part of rawParts.slice(0, 4)) {
      const partText = clampNarrationText(part?.text || '');
      if (!partText) continue;
      const requestedCode = String(part?.languageCode || learnerCode).trim();
      const resolved = resolveSupportedLanguageCode(requestedCode) || requestedCode;
      const supported = isSupportedLanguage(resolved);
      const langDesc = describeLanguage(resolved, outline.learnerLanguage);
      speechParts.push({
        text: partText,
        languageCode: langDesc.code,
        languageName: langDesc.name,
        role: ['explain', 'target', 'repeat'].includes(part?.role) ? part.role : 'explain',
        ttsSupported: supported,
      });
    }

    if (speechParts.length === 0) {
      speechParts.push({
        text: caption,
        languageCode: learnerCode,
        languageName: outline.learnerLanguage.name,
        role: 'explain',
        ttsSupported: isSupportedLanguage(learnerCode),
      });
      if (isBilingual && rawScene.targetPhrase?.text) {
        const tpText = clampNarrationText(rawScene.targetPhrase.text);
        if (tpText) {
          speechParts.push({
            text: tpText,
            languageCode: targetInfo.code,
            languageName: targetInfo.name,
            role: 'target',
            ttsSupported: Boolean(targetInfo.ttsSupported),
          });
        }
      }
    }

    const elements = [];
    if (!Array.isArray(rawScene.elements)) return null;
    const varPanelAliases = new Set();
    const idAliases = new Map();
    const boxIndexByTitle = new Map();
    let mergedVariables = null;
    let varPanelTitle = 'Variables';
    let varPanelZone = 'right';
    let codeBlockCount = rawScene.elements.filter(
      (e) => String(e?.type || '').trim().toLowerCase() === 'code_block'
    ).length;

    for (let eIdx = 0; eIdx < Math.min(12, rawScene.elements.length); eIdx += 1) {
      const el = rawScene.elements[eIdx];
      if (!el || typeof el !== 'object') continue;
      const elType = String(el.type || '').trim().toLowerCase();
      if (!ALLOWED_ELEMENT_TYPES.has(elType)) continue;
      const rawId = String(el.id || `${section.key}_${idx + 1}_el_${eIdx + 1}`)
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 50);
      if (!rawId) continue;

      const props = sanitizeElementProps(elType, el.props || el);
      if (elType === 'variable_panel') {
        varPanelAliases.add(rawId);
        if (props.title) varPanelTitle = props.title;
        if (el.zone) varPanelZone = sanitizeZone(el.zone, elType);
        if (!mergedVariables) mergedVariables = new Map();
        for (const v of props.variables || []) {
          const cleanName = String(v.name || '').trim();
          if (!cleanName) continue;
          mergedVariables.set(cleanName, {
            name: cleanName,
            value: String(v.value ?? ''),
            changed: Boolean(v.changed),
          });
        }
        continue;
      }

      let finalId = rawId;
      if (elType === 'code_block' && codeBlockCount === 1) {
        finalId = 'code_main';
        if (rawId !== 'code_main') idAliases.set(rawId, 'code_main');
      }

      // Deduplicate identical-titled concept boxes within the same scene
      if (elType === 'box' && props.title) {
        const titleKey = props.title.trim().toLowerCase();
        if (boxIndexByTitle.has(titleKey)) {
          const existingIdx = boxIndexByTitle.get(titleKey);
          const prevEl = elements[existingIdx];
          idAliases.set(rawId, prevEl.id);
          elements[existingIdx] = {
            ...prevEl,
            props: { ...prevEl.props, ...props },
          };
          continue;
        }
        boxIndexByTitle.set(titleKey, elements.length);
      }

      elements.push({
        id: finalId,
        type: elType,
        zone: sanitizeZone(el.zone, elType),
        props,
      });
    }

    if (mergedVariables && mergedVariables.size > 0) {
      elements.push({
        id: 'vars_main',
        type: 'variable_panel',
        zone: varPanelZone,
        props: {
          title: varPanelTitle,
          variables: [...mergedVariables.values()].slice(0, 8),
        },
      });
    }

    const remapId = (candidate) => {
      const clean = String(candidate || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 50);
      if (!clean) return '';
      if (varPanelAliases.has(clean)) return 'vars_main';
      return idAliases.get(clean) || clean;
    };

    const actions = [];
    if (Array.isArray(rawScene.actions)) {
      for (const act of rawScene.actions.slice(0, 14)) {
        if (!act || typeof act !== 'object') continue;
        const aType = String(act.type || '').trim().toLowerCase();
        if (!ALLOWED_ACTION_TYPES.has(aType)) continue;
        const targetId = remapId(act.targetId || act.id);
        if (!targetId && aType !== 'connect') continue;

        actions.push({
          type: aType,
          targetId,
          fromId: act.fromId ? remapId(act.fromId) : undefined,
          toId: act.toId ? remapId(act.toId) : undefined,
          label: act.label ? String(act.label).trim().slice(0, 60) : undefined,
          value: act.value !== undefined ? String(act.value).slice(0, 120) : undefined,
          zone: act.zone && ALLOWED_ZONES.has(String(act.zone).toLowerCase())
            ? String(act.zone).toLowerCase()
            : undefined,
        });
      }
    }

    const removedIds = Array.isArray(rawScene.removedIds)
      ? rawScene.removedIds
          .map((id) => remapId(id))
          .filter((id) => id && id !== 'vars_main')
          .slice(0, 8)
      : [];

    if (elements.length === 0 && actions.length === 0) return null;

    // Ensure bilingual lessons actually include target-language audio when target phrases appear on screen
    if (isBilingual && !speechParts.some((p) => p.languageCode === targetInfo.code)) {
      const targetLangShort = targetInfo.code.split('-')[0].toLowerCase();
      let candidatePhrase = '';
      for (const el of elements) {
        if (el.type !== 'box') continue;
        const p = el.props || {};
        if (p.tokens?.length) {
          candidatePhrase = p.tokens.map((t) => t.word).filter(Boolean).join(' ');
        }
        if (!candidatePhrase) {
          const textFields = [p.body, p.subtext, p.title].filter(Boolean);
          for (const tf of textFields) {
            if (targetLangShort === 'en') {
              const m = tf.match(/[A-Za-z][A-Za-z0-9\s,'".!?-]{3,}/);
              if (m && m[0].trim().split(/\s+/).length >= 2) {
                candidatePhrase = m[0].trim();
                break;
              }
            } else if (/[^\u0000-\u007F]/.test(tf)) {
              candidatePhrase = tf.trim();
              break;
            }
          }
        }
        if (candidatePhrase) break;
      }
      if (candidatePhrase) {
        speechParts.push({
          text: clampNarrationText(candidatePhrase),
          languageCode: targetInfo.code,
          languageName: targetInfo.name,
          role: 'target',
          ttsSupported: Boolean(targetInfo.ttsSupported),
        });
      }
    }

    // General code trace verification (never hardcoded by topic)
    let traceStatus = 'none';
    for (const el of elements) {
      if (el.type === 'code_block' && el.props.lines.length > 0) {
        const traced = tryComputeCodeTrace(el.props.lines);
        if (traced.computable) {
          traceStatus = 'computed';
          if (traced.stdout.length > 0 && el.props.output) {
            // Only overwrite if scene output is meant as full program output or empty
            el.props.computedStdout = traced.stdout.join('\n');
          }
          el.props.computedFinalVars = traced.finalEnv;
        } else {
          traceStatus = 'illustrative';
        }
      }
    }

    normalizedScenes.push({
      id: String(rawScene.id || `${section.key}_${idx + 1}`).slice(0, 50),
      sectionKey: section.key,
      sectionTitle: section.title,
      style: section.style,
      title: String(rawScene.title || section.title).trim().slice(0, 100),
      caption,
      speechParts,
      elements,
      actions,
      removedIds,
      traceStatus,
      illustrative: Boolean(rawScene.illustrative) || traceStatus === 'illustrative',
    });
  }

  return normalizedScenes;
}

/**
 * Step 2: Generate 2-3 validated scenes for ONE section via sarvam-105b (with 1 automatic retry).
 */
export async function generateVisualizationSection({
  context,
  outline,
  section,
  priorSummary = '',
  existingElementIds = [],
}) {
  if (!isSarvamConfigured()) {
    throw new SarvamConfigError(
      'Needs Sarvam API: add SARVAM_API_KEY in .env to generate multi-scene narrated explainers.'
    );
  }

  const startedAt = Date.now();
  const learnerMeta = outline.learnerLanguage;
  const targetInfo = outline.targetLanguage;
  const isBilingual = targetInfo && targetInfo.code !== learnerMeta.code;

  const bilingualRule = isBilingual
    ? `This explainer teaches ${targetInfo.name} (${targetInfo.code}) explained in ${learnerMeta.name} (${learnerMeta.code}).
- Write "caption" in ${learnerMeta.name}.
- Put bilingual spoken narration in "speechParts": explanation segments with "languageCode": "${learnerMeta.code}", AND whenever a ${targetInfo.name} example sentence/phrase/greeting appears on screen, you MUST include a dedicated speechPart with "languageCode": "${targetInfo.code}" and "role": "target" containing that ${targetInfo.name} phrase!
- Use word-by-word breakdown ("tokens" inside "box"), dialogue cards ("speaker" inside "box"), pronunciation hints, or tense timelines where helpful.`
    : `Write captions and narration clearly in ${learnerMeta.name} (${learnerMeta.code}) appropriate for ${context.level || 'Beginner'} learners.`;

  const systemPrompt = `You are generating ONE section ("${section.title}" / key: "${section.key}", style: "${section.style}") of a YouTube-style animated visual explainer.
Generate strictly ${section.sceneCount} sequential scenes for this section.

DESIGN RULES (CRITICAL — AVOID SLIDES OF TEXT):
- Show ONE focused visual idea or step per scene (max 2-4 visual elements on screen).
- Keep on-screen text SHORT (3-8 words per card title/body). Put full teaching explanations ONLY in "caption" and "speechParts" voiceover!
- Prefer visual diagrams + icons ("sun", "cloud", "rain", "ocean", "loop", "variable", "math", "chat", "clock", "history", "warning", "check", "lightbulb", "spark"):
  - Science/processes -> "tree_graph" (cycle/flow) or "box" cards with icons + "arrow" connectors!
  - Code/algorithms -> "code_block" + "variable_panel" + "array" (reuse stable IDs and step line highlights).
  - Math/fractions -> "box" with "fraction": {"numerator":..., "denominator":..., "label":"..."} or "table".
  - History -> "tree_graph" or timeline "box" cards with "clock"/"history" icons + "arrow" flow.
  - Languages -> "box" with "speaker"+"pronunciation", "tokens" word-by-word breakdown, or tense timeline.

VISUAL ELEMENTS ALLOWED (choose ONLY these types, NEVER output pixel x/y numbers):
- "text": { "text": "Short 3-7 word headline", "subtext": "3-6 words optional", "variant": "heading|callout|note|badge" }
- "box": { "title": "2-5 words", "body": "3-8 words max", "subtext": "optional short tag", "icon": "sun|cloud|rain|ocean|loop|variable|math|chat|clock|history|warning|check|lightbulb|spark", "tone": "neutral|primary|accent|success|warning", "speaker": "optional", "pronunciation": "optional", "tokens": [{"word":"...","gloss":"...","role":"..."}], "fraction": {"numerator":1,"denominator":2,"label":"1/2"} }
- "arrow": { "fromId": "el_a", "toId": "el_b", "label": "2-3 words", "style": "solid|dashed" }
- "code_block": { "language": "python", "lines": ["..."], "highlightLines": [1], "output": "..." }
- "array": { "title": "...", "items": [{"value":"5","label":"0","highlight":false}], "pointers": [{"index":0,"name":"i"}] }
- "table": { "title": "...", "headers": ["..."], "rows": [["..."]], "highlightRow": 0, "highlightCol": null }
- "tree_graph": { "title": "...", "layout": "tree|cycle|graph", "nodes": [{"id":"n1","label":"...","sublabel":"...","icon":"sun|cloud|rain|ocean|loop|history|math|spark","highlight":true}], "edges": [{"from":"n1","to":"n2","label":"..."}] }
- "variable_panel": { "title": "State", "variables": [{"name":"count","value":"0","changed":true}] }

PERSISTENCE & TIMED ACTIONS:
- Reuse stable element IDs from previous scenes (${existingElementIds.length ? existingElementIds.join(', ') : 'start with clean semantic IDs like el_head, code_main, vars_main'}) so objects stay on screen and transform/move across scenes!
- STRICT NO-DUPLICATE RULE: Every concept/object/variable MUST have ONE stable id across ALL sections (e.g., use "vars_main" for all variables, "code_main" for code, and one stable ID per entity like "el_ocean" or "el_sun"—never create a second "Ocean" card!). Update existing IDs in place instead of spawning duplicates.
- Every scene should have 2-4 progressive "actions" ("appear", "move", "connect", "highlight", "change_value", "remove") in narrative order so the player animates each beat in time with the voiceover!
- Keep each speechPart "text" and "caption" between 1 and 2 crisp spoken sentences (under 280 characters).
- ${bilingualRule}

Return ONLY valid JSON:
{
  "sectionKey": "${section.key}",
  "scenes": [
    {
      "id": "${section.key}_1",
      "title": "...",
      "caption": "...",
      "speechParts": [{ "text": "...", "languageCode": "${learnerMeta.code}", "role": "explain" }],
      "elements": [
        { "id": "el_head", "type": "text", "zone": "top", "props": { "text": "...", "variant": "heading" } }
      ],
      "actions": [{ "type": "appear", "targetId": "el_head" }],
      "removedIds": []
    }
  ]
}`;

  const userPrompt = `Explainer Title: ${outline.title}
Skill: ${context.skill || 'General'} | Level: ${context.level || 'Beginner'}
Section Goal: ${section.goal}
Previous Sections Summary: ${priorSummary || 'Opening section (Hook).'}
Reference Content:
${String(context.content || '').slice(0, 2200)}`;

  let scenes = null;
  let lastErr = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const completion = await generateChatCompletion({
        model: config.models.curriculum,
        reasoningEffort: null,
        temperature: attempt === 1 ? 0.45 : 0.25,
        maxTokens: 2300,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      });
      const parsed = extractJson(completion.content);
      const validated = normalizeAndValidateScenes(parsed, { section, outline });
      if (validated && validated.length >= 1) {
        scenes = validated;
        break;
      }
      lastErr = new SarvamApiError(
        `Section "${section.title}" returned incomplete or invalid scene JSON`,
        502
      );
    } catch (err) {
      lastErr = err;
    }
  }

  const generationTimeMs = Date.now() - startedAt;
  if (!scenes) {
    console.error(
      '[Visualize]',
      JSON.stringify({
        event: 'section_failed',
        sectionKey: section.key,
        sceneCount: 0,
        failedSections: [section.key],
        generationTimeMs,
      })
    );
    throw lastErr || new SarvamApiError(`Failed to generate section "${section.title}"`, 502);
  }

  console.log(
    '[Visualize]',
    JSON.stringify({
      event: 'section_generated',
      sectionKey: section.key,
      sceneCount: scenes.length,
      failedSections: [],
      generationTimeMs,
    })
  );

  return {
    sectionKey: section.key,
    scenes,
    generationTimeMs,
    model: config.models.curriculum,
  };
}

// ---------- Legacy deterministic helper kept intact for /api/visualize callers ----------

const DEFAULT_DATA = [14, 27, 42, 58, 73];
const DEFAULT_STRING_PAD = ['Alpha', 'Beta', 'Gamma'];
const MAX_STEPS = 14;
const MIN_DATA_LEN = 3;
const MAX_DATA_LEN = 8;

function sanitizeData(rawData) {
  if (!Array.isArray(rawData)) return [...DEFAULT_DATA];
  const cleaned = [];
  for (const item of rawData) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      cleaned.push(Math.trunc(item));
    } else if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, 16);
      if (trimmed.length > 0) cleaned.push(trimmed);
    }
    if (cleaned.length >= MAX_DATA_LEN) break;
  }
  if (cleaned.length === 0) return [...DEFAULT_DATA];
  if (cleaned.length < MIN_DATA_LEN) {
    const allStrings = cleaned.every((v) => typeof v === 'string');
    const padPool = allStrings ? DEFAULT_STRING_PAD : DEFAULT_DATA;
    for (const candidate of padPool) {
      if (cleaned.length >= MIN_DATA_LEN) break;
      if (!cleaned.includes(candidate)) cleaned.push(candidate);
    }
    while (cleaned.length < MIN_DATA_LEN) {
      cleaned.push(DEFAULT_DATA[cleaned.length] ?? 99);
    }
  }
  return cleaned.slice(0, MAX_DATA_LEN);
}

function makeStep(action, index, value, arr, narration) {
  return {
    action,
    index: index === null || index === undefined ? null : Math.max(0, Math.trunc(index)),
    value: value === undefined ? null : value,
    dataSnapshot: [...arr],
    narration: String(narration),
  };
}

export async function buildVisualizationScene({
  type = 'array',
  operation = 'traversal',
  data,
  target,
  language = 'en-IN',
  sarvamConfigured,
} = {}) {
  const cleanType = typeof type === 'string' ? type.trim().toLowerCase() : '';
  const cleanOp = typeof operation === 'string' ? operation.trim().toLowerCase() : '';

  if (!ALLOWED_TYPES.has(cleanType)) {
    throw validationError('Type must be array, stack, or linked_list.');
  }
  if (!ALLOWED_OPERATIONS.has(cleanOp)) {
    throw validationError('Operation must be traversal, insert, delete, search, push, or pop.');
  }

  const sanitizedData = sanitizeData(data);
  const langMeta = getLanguageMeta(language);
  const useSarvam =
    typeof sarvamConfigured === 'boolean' ? sarvamConfigured : isSarvamConfigured();

  const steps = [];
  if (cleanType === 'stack' && cleanOp === 'push') {
    const pushVal = target ?? 99;
    const working = [...sanitizedData];
    steps.push(makeStep('init', working.length - 1, pushVal, working, `Initialize stack with ${working.length} items.`));
    steps.push(makeStep('highlight', working.length - 1, working[working.length - 1], working, `Inspect current stack top (${working[working.length - 1]}).`));
    working.push(pushVal);
    steps.push(makeStep('push', working.length - 1, pushVal, working, `Push ${pushVal} onto the top of the stack.`));
    steps.push(makeStep('done', working.length - 1, pushVal, working, `Stack push complete; new top is ${pushVal}.`));
  } else {
    steps.push(makeStep('init', 0, sanitizedData[0], sanitizedData, `Start ${cleanType} ${cleanOp}.`));
    for (let i = 0; i < sanitizedData.length; i += 1) {
      steps.push(makeStep('visit', i, sanitizedData[i], sanitizedData, `Inspect element ${sanitizedData[i]} at index ${i}.`));
    }
    steps.push(makeStep('done', null, null, sanitizedData, `Completed ${cleanType} ${cleanOp}.`));
  }

  return {
    type: cleanType,
    operation: cleanOp,
    language: langMeta.code,
    initialData: [...sanitizedData],
    finalData: [...steps[steps.length - 1].dataSnapshot],
    target: target ?? null,
    steps,
    totalSteps: steps.length,
    isDemo: !useSarvam,
    narrationFallback: false,
    model: useSarvam ? config.models.curriculum : 'deterministic',
  };
}
