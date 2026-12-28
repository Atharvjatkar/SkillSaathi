import { config, getLanguageMeta, isSarvamConfigured } from '../config.js';
import { extractJson, generateChatCompletion } from './sarvam.js';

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

const DEFAULT_DATA = [14, 27, 42, 58, 73];
const DEFAULT_STRING_PAD = ['Alpha', 'Beta', 'Gamma'];
const MAX_STEPS = 14;
const MIN_DATA_LEN = 3;
const MAX_DATA_LEN = 8;

function validationError(message) {
  const err = new Error(message);
  err.status = 400;
  err.name = 'ValidationError';
  return err;
}

function sanitizeData(rawData) {
  if (!Array.isArray(rawData)) {
    return [...DEFAULT_DATA];
  }

  const cleaned = [];
  for (const item of rawData) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      cleaned.push(Math.trunc(item));
    } else if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, 16);
      if (trimmed.length > 0) {
        cleaned.push(trimmed);
      }
    }
    if (cleaned.length >= MAX_DATA_LEN) break;
  }

  if (cleaned.length === 0) {
    return [...DEFAULT_DATA];
  }

  if (cleaned.length < MIN_DATA_LEN) {
    const allStrings = cleaned.every((v) => typeof v === 'string');
    const padPool = allStrings ? DEFAULT_STRING_PAD : DEFAULT_DATA;
    for (const candidate of padPool) {
      if (cleaned.length >= MIN_DATA_LEN) break;
      if (!cleaned.includes(candidate)) {
        cleaned.push(candidate);
      }
    }
    while (cleaned.length < MIN_DATA_LEN) {
      cleaned.push(DEFAULT_DATA[cleaned.length] ?? 99);
    }
  }

  return cleaned.slice(0, MAX_DATA_LEN);
}

function sanitizeTarget(rawTarget, operation, data) {
  const numericData = data.every((item) => typeof item === 'number');

  if (rawTarget !== undefined && rawTarget !== null && rawTarget !== '') {
    if (typeof rawTarget === 'number' && Number.isFinite(rawTarget)) {
      return Math.trunc(rawTarget);
    }
    if (typeof rawTarget === 'string') {
      const trimmed = rawTarget.trim().slice(0, 16);
      if (trimmed.length > 0) {
        if (numericData && /^-?\d+$/.test(trimmed)) {
          return Number(trimmed);
        }
        return trimmed;
      }
    }
  }

  if (operation === 'search') {
    return data[Math.floor(data.length / 2)];
  }
  if (operation === 'insert' || operation === 'push') {
    return numericData ? 99 : 'NEW';
  }
  return null;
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

function generateArraySteps(operation, arr, target) {
  const steps = [];

  switch (operation) {
    case 'traversal': {
      steps.push(makeStep('init', 0, arr[0], arr, `Initialize array with ${arr.length} elements starting at index 0.`));
      for (let i = 0; i < arr.length; i += 1) {
        steps.push(makeStep('visit', i, arr[i], arr, `Visit array index ${i} with value ${arr[i]}.`));
      }
      steps.push(makeStep('done', null, null, arr, `Completed array traversal across ${arr.length} elements.`));
      break;
    }

    case 'search': {
      steps.push(makeStep('init', 0, target, arr, `Start linear search in array for target ${target}.`));
      let foundIdx = null;
      for (let i = 0; i < arr.length; i += 1) {
        steps.push(
          makeStep('compare', i, arr[i], arr, `Compare element ${arr[i]} at index ${i} with target ${target}.`)
        );
        if (arr[i] === target) {
          foundIdx = i;
          steps.push(makeStep('found', i, arr[i], arr, `Found target ${target} at index ${i}.`));
          break;
        }
      }
      steps.push(
        makeStep(
          'done',
          foundIdx,
          foundIdx !== null ? arr[foundIdx] : null,
          arr,
          foundIdx !== null
            ? `Search finished: located ${target} at index ${foundIdx}.`
            : `Search finished: ${target} was not found in the array.`
        )
      );
      break;
    }

    case 'insert': {
      const insertIdx = Math.floor(arr.length / 2);
      steps.push(
        makeStep('init', 0, target, arr, `Prepare to insert ${target} into the array at index ${insertIdx}.`)
      );
      steps.push(
        makeStep(
          'highlight',
          insertIdx,
          arr[insertIdx] ?? null,
          arr,
          `Select slot ${insertIdx} and shift trailing elements to the right.`
        )
      );
      arr.splice(insertIdx, 0, target);
      steps.push(makeStep('insert', insertIdx, target, arr, `Insert ${target} at index ${insertIdx}.`));
      steps.push(
        makeStep('done', insertIdx, target, arr, `Array insertion complete; total length is now ${arr.length}.`)
      );
      break;
    }

    case 'delete': {
      const matchIdx = target !== null ? arr.indexOf(target) : -1;
      const delIdx = matchIdx !== -1 ? matchIdx : Math.floor(arr.length / 2);
      const removed = arr[delIdx];
      steps.push(
        makeStep('init', 0, removed, arr, `Prepare to delete element ${removed} at index ${delIdx} from the array.`)
      );
      steps.push(makeStep('highlight', delIdx, removed, arr, `Select ${removed} at index ${delIdx} for removal.`));
      arr.splice(delIdx, 1);
      steps.push(
        makeStep('delete', delIdx, removed, arr, `Remove ${removed} and shift remaining elements left.`)
      );
      steps.push(
        makeStep('done', null, removed, arr, `Array deletion complete; total length is now ${arr.length}.`)
      );
      break;
    }

    case 'push': {
      steps.push(
        makeStep('init', arr.length - 1, target, arr, `Prepare to append ${target} at the end of the array.`)
      );
      steps.push(
        makeStep(
          'highlight',
          arr.length - 1,
          arr[arr.length - 1],
          arr,
          `Point to the current last index ${arr.length - 1}.`
        )
      );
      arr.push(target);
      steps.push(makeStep('push', arr.length - 1, target, arr, `Append ${target} at index ${arr.length - 1}.`));
      steps.push(
        makeStep('done', arr.length - 1, target, arr, `Array push complete; total length is now ${arr.length}.`)
      );
      break;
    }

    case 'pop': {
      const popIdx = arr.length - 1;
      const popped = arr[popIdx];
      steps.push(makeStep('init', popIdx, popped, arr, `Prepare to pop the last array element ${popped}.`));
      steps.push(makeStep('highlight', popIdx, popped, arr, `Target last element ${popped} at index ${popIdx}.`));
      arr.pop();
      steps.push(makeStep('pop', popIdx, popped, arr, `Remove ${popped} from the end of the array.`));
      steps.push(
        makeStep('done', null, popped, arr, `Array pop complete; ${arr.length} elements remain.`)
      );
      break;
    }
  }

  return steps;
}

function generateStackSteps(operation, arr, target) {
  const steps = [];

  switch (operation) {
    case 'push':
    case 'insert': {
      const actionName = operation === 'insert' ? 'insert' : 'push';
      const topIdx = arr.length - 1;
      steps.push(
        makeStep('init', topIdx, target, arr, `Initialize stack with ${arr.length} items; top is at index ${topIdx}.`)
      );
      steps.push(
        makeStep('highlight', topIdx, arr[topIdx], arr, `Inspect current stack top (${arr[topIdx]}).`)
      );
      arr.push(target);
      steps.push(
        makeStep(actionName, arr.length - 1, target, arr, `Place ${target} onto the top of the stack.`)
      );
      steps.push(
        makeStep('done', arr.length - 1, target, arr, `Stack update complete; new top element is ${target}.`)
      );
      break;
    }

    case 'pop':
    case 'delete': {
      const actionName = operation === 'delete' ? 'delete' : 'pop';
      const topIdx = arr.length - 1;
      const topVal = arr[topIdx];
      steps.push(
        makeStep('init', topIdx, topVal, arr, `Initialize stack with ${arr.length} items; top element is ${topVal}.`)
      );
      steps.push(
        makeStep('highlight', topIdx, topVal, arr, `Select top item ${topVal} at index ${topIdx} for LIFO removal.`)
      );
      arr.pop();
      steps.push(
        makeStep(actionName, topIdx, topVal, arr, `Remove ${topVal} from the top of the stack.`)
      );
      const newTop = arr.length > 0 ? arr.length - 1 : null;
      steps.push(
        makeStep(
          'done',
          newTop,
          newTop !== null ? arr[newTop] : null,
          arr,
          `Stack removal complete; ${arr.length} items remain.`
        )
      );
      break;
    }

    case 'traversal': {
      const topIdx = arr.length - 1;
      steps.push(
        makeStep('init', topIdx, arr[topIdx], arr, `Start LIFO stack traversal from top index ${topIdx} to bottom.`)
      );
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        steps.push(makeStep('visit', i, arr[i], arr, `Inspect stack element ${arr[i]} at position ${i}.`));
      }
      steps.push(makeStep('done', null, null, arr, `Completed stack traversal across ${arr.length} items.`));
      break;
    }

    case 'search': {
      const topIdx = arr.length - 1;
      steps.push(
        makeStep('init', topIdx, target, arr, `Search stack from top to bottom for target ${target}.`)
      );
      let foundIdx = null;
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        steps.push(
          makeStep('compare', i, arr[i], arr, `Compare stack item ${arr[i]} at index ${i} with ${target}.`)
        );
        if (arr[i] === target) {
          foundIdx = i;
          steps.push(makeStep('found', i, arr[i], arr, `Found ${target} at stack index ${i}.`));
          break;
        }
      }
      steps.push(
        makeStep(
          'done',
          foundIdx,
          foundIdx !== null ? arr[foundIdx] : null,
          arr,
          foundIdx !== null
            ? `Stack search finished: located ${target} at index ${foundIdx}.`
            : `Stack search finished: ${target} is not in the stack.`
        )
      );
      break;
    }
  }

  return steps;
}

function generateLinkedListSteps(operation, arr, target) {
  const steps = [];

  switch (operation) {
    case 'traversal': {
      steps.push(makeStep('init', 0, arr[0], arr, `Start linked list traversal at head node ${arr[0]}.`));
      for (let i = 0; i < arr.length; i += 1) {
        steps.push(
          makeStep('visit', i, arr[i], arr, `Visit node ${i} (${arr[i]}) and follow its next pointer.`)
        );
      }
      steps.push(
        makeStep('done', null, null, arr, `Reached null tail pointer after visiting ${arr.length} nodes.`)
      );
      break;
    }

    case 'search': {
      steps.push(makeStep('init', 0, target, arr, `Start linked list search from head for ${target}.`));
      let foundIdx = null;
      for (let i = 0; i < arr.length; i += 1) {
        steps.push(
          makeStep('compare', i, arr[i], arr, `Compare node ${i} value ${arr[i]} against ${target}.`)
        );
        if (arr[i] === target) {
          foundIdx = i;
          steps.push(makeStep('found', i, arr[i], arr, `Found target ${target} at node ${i}.`));
          break;
        }
      }
      steps.push(
        makeStep(
          'done',
          foundIdx,
          foundIdx !== null ? arr[foundIdx] : null,
          arr,
          foundIdx !== null
            ? `Linked list search finished: found ${target} at node ${foundIdx}.`
            : `Linked list search finished: reached null without finding ${target}.`
        )
      );
      break;
    }

    case 'insert': {
      const insertIdx = Math.max(1, Math.floor(arr.length / 2));
      steps.push(
        makeStep('init', 0, target, arr, `Start at head to insert node ${target} at position ${insertIdx}.`)
      );
      for (let i = 0; i < insertIdx; i += 1) {
        steps.push(
          makeStep('visit', i, arr[i], arr, `Traverse node ${i} (${arr[i]}) toward insertion point.`)
        );
      }
      steps.push(
        makeStep(
          'highlight',
          insertIdx - 1,
          arr[insertIdx - 1],
          arr,
          `Hold predecessor node ${arr[insertIdx - 1]} to rewire its next pointer.`
        )
      );
      arr.splice(insertIdx, 0, target);
      steps.push(makeStep('insert', insertIdx, target, arr, `Link new node ${target} at position ${insertIdx}.`));
      steps.push(
        makeStep('done', insertIdx, target, arr, `Linked list insertion complete; ${arr.length} nodes linked.`)
      );
      break;
    }

    case 'delete': {
      const matchIdx = target !== null ? arr.indexOf(target) : -1;
      const delIdx = matchIdx !== -1 ? matchIdx : Math.floor(arr.length / 2);
      const removed = arr[delIdx];
      steps.push(
        makeStep('init', 0, removed, arr, `Start at head to unlink node ${removed} at position ${delIdx}.`)
      );
      for (let i = 0; i < delIdx; i += 1) {
        steps.push(
          makeStep('visit', i, arr[i], arr, `Follow next pointer through node ${i} (${arr[i]}).`)
        );
      }
      steps.push(
        makeStep('highlight', delIdx, removed, arr, `Target node ${removed} at position ${delIdx} to bypass it.`)
      );
      arr.splice(delIdx, 1);
      steps.push(
        makeStep('delete', delIdx, removed, arr, `Unlink node ${removed} and reconnect surrounding pointers.`)
      );
      steps.push(
        makeStep('done', null, removed, arr, `Linked list deletion complete; ${arr.length} nodes remain.`)
      );
      break;
    }

    case 'push': {
      steps.push(
        makeStep('init', 0, target, arr, `Prepare to prepend new head node ${target} to the linked list.`)
      );
      steps.push(
        makeStep('highlight', 0, arr[0], arr, `Point ${target}'s next pointer to current head ${arr[0]}.`)
      );
      arr.unshift(target);
      steps.push(makeStep('push', 0, target, arr, `Update head pointer to new node ${target}.`));
      steps.push(
        makeStep('done', 0, target, arr, `Linked list head push complete; ${arr.length} nodes in list.`)
      );
      break;
    }

    case 'pop': {
      const headVal = arr[0];
      steps.push(
        makeStep('init', 0, headVal, arr, `Prepare to remove current head node ${headVal}.`)
      );
      steps.push(
        makeStep(
          'highlight',
          0,
          headVal,
          arr,
          `Mark head node ${headVal} and prepare to move head to ${arr[1] ?? 'null'}.`
        )
      );
      arr.shift();
      steps.push(makeStep('pop', 0, headVal, arr, `Advance head pointer past ${headVal}.`));
      steps.push(
        makeStep(
          'done',
          arr.length > 0 ? 0 : null,
          arr[0] ?? null,
          arr,
          `Linked list head pop complete; ${arr.length} nodes remain.`
        )
      );
      break;
    }
  }

  return steps;
}

function generateDeterministicSteps({ type, operation, data, target }) {
  const working = [...data];
  let steps;

  if (type === 'array') {
    steps = generateArraySteps(operation, working, target);
  } else if (type === 'stack') {
    steps = generateStackSteps(operation, working, target);
  } else {
    steps = generateLinkedListSteps(operation, working, target);
  }

  if (steps.length > MAX_STEPS) {
    const head = steps[0];
    const tail = steps.slice(-2);
    const middle = steps.slice(1, MAX_STEPS - 2);
    steps = [head, ...middle, ...tail];
  }

  return steps;
}

function validateSteps(type, steps) {
  if (!ALLOWED_TYPES.has(type)) return false;
  if (!Array.isArray(steps) || steps.length === 0 || steps.length > MAX_STEPS) return false;

  for (const step of steps) {
    if (!step || typeof step !== 'object') return false;
    if (!ALLOWED_ACTIONS.has(step.action)) return false;
    if (step.index !== null && (!Number.isInteger(step.index) || step.index < 0)) return false;
    if (!Array.isArray(step.dataSnapshot)) return false;
    if (typeof step.narration !== 'string' || !step.narration.trim()) return false;
  }

  return true;
}

async function localizeNarrationsWithSarvam({ type, operation, steps, langMeta }) {
  const stepBrief = steps.map((s, idx) => ({
    step: idx + 1,
    action: s.action,
    index: s.index,
    value: s.value,
    baseNarration: s.narration,
  }));

  const systemPrompt = `You are SkillSaathi, a friendly computer science tutor.
Rewrite each step's narration into 1 short, clear, friendly sentence in ${langMeta.name} (${langMeta.nativeName}), keeping technical values and indices exact.
Return ONLY valid JSON matching this schema:
{
  "narrations": ["sentence 1", "sentence 2"]
}
The "narrations" array MUST have exactly ${steps.length} non-empty strings, in the same order.`;

  const completion = await generateChatCompletion({
    model: config.models.curriculum,
    reasoningEffort: null,
    temperature: 0.3,
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      {
        role: 'user',
        content: `Data structure: ${type}\nOperation: ${operation}\nSteps:\n${JSON.stringify(stepBrief)}`,
      },
    ],
  });

  const parsed = extractJson(completion.content);
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.narrations)) {
    return null;
  }
  if (parsed.narrations.length !== steps.length) {
    return null;
  }

  const cleaned = [];
  for (const item of parsed.narrations) {
    if (typeof item !== 'string') return null;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 240) return null;
    cleaned.push(trimmed);
  }

  return cleaned;
}

/**
 * Build a validated, deterministic data-structure visualization scene,
 * optionally localizing step narrations via sarvam-105b with safe deterministic fallback.
 */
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
  const resolvedTarget = sanitizeTarget(target, cleanOp, sanitizedData);
  const langMeta = getLanguageMeta(language);
  const useSarvam =
    typeof sarvamConfigured === 'boolean' ? sarvamConfigured : isSarvamConfigured();

  const deterministicSteps = generateDeterministicSteps({
    type: cleanType,
    operation: cleanOp,
    data: sanitizedData,
    target: resolvedTarget,
  });

  if (!validateSteps(cleanType, deterministicSteps)) {
    throw new Error('Generated visualization steps failed internal validation.');
  }

  let finalSteps = deterministicSteps;
  let narrationFallback = false;

  if (useSarvam) {
    try {
      const localized = await localizeNarrationsWithSarvam({
        type: cleanType,
        operation: cleanOp,
        steps: deterministicSteps,
        langMeta,
      });

      if (localized) {
        const candidateSteps = deterministicSteps.map((step, idx) => ({
          ...step,
          narration: localized[idx],
        }));
        if (validateSteps(cleanType, candidateSteps)) {
          finalSteps = candidateSteps;
        } else {
          narrationFallback = true;
        }
      } else {
        narrationFallback = true;
      }
    } catch {
      narrationFallback = true;
    }
  }

  return {
    type: cleanType,
    operation: cleanOp,
    language: langMeta.code,
    initialData: [...sanitizedData],
    finalData: [...finalSteps[finalSteps.length - 1].dataSnapshot],
    target: resolvedTarget,
    steps: finalSteps,
    totalSteps: finalSteps.length,
    isDemo: !useSarvam,
    narrationFallback,
    model: useSarvam && !narrationFallback ? config.models.curriculum : 'deterministic',
  };
}
