/**
 * General, sandboxed expression & mini-Python/JS trace evaluator.
 * Never executes arbitrary eval/vm code and never hardcodes specific lesson topics.
 * Returns { computable: false } whenever syntax or complexity exceeds safe evaluation.
 */

const MAX_TRACE_STEPS = 60;
const MAX_LOOP_ITERATIONS = 30;
const MAX_CALL_DEPTH = 8;

function tokenizeExpression(expr) {
  const tokens = [];
  let i = 0;
  const s = String(expr || '');

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    const two = s.slice(i, i + 2);
    if (['//', '==', '!=', '<=', '>=', '&&', '||'].includes(two)) {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if ('+-*/%<>()[],:='.includes(ch)) {
      tokens.push({ type: 'punct', value: ch });
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      let val = '';
      while (i < s.length && s[i] !== quote) {
        if (s[i] === '\\' && i + 1 < s.length) {
          i += 1;
        }
        val += s[i];
        i += 1;
      }
      if (i >= s.length) throw new Error('Unterminated string');
      i += 1;
      tokens.push({ type: 'str', value: val });
      continue;
    }

    if (/\d/.test(ch)) {
      let numStr = '';
      while (i < s.length && /[\d.]/.test(s[i])) {
        numStr += s[i];
        i += 1;
      }
      const num = Number(numStr);
      if (!Number.isFinite(num)) throw new Error('Invalid number');
      tokens.push({ type: 'num', value: num });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        ident += s[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }

    throw new Error(`Unsupported character: ${ch}`);
  }

  return tokens;
}

function createExprEvaluator(env, callFn, stateCounter) {
  return function evalExpr(exprStr) {
    const tokens = tokenizeExpression(exprStr);
    let pos = 0;
    const peek = () => tokens[pos] || null;
    const consume = () => tokens[pos++];

    function parseOr() {
      let left = parseAnd();
      while (
        peek() &&
        ((peek().type === 'ident' && peek().value === 'or') ||
          (peek().type === 'op' && peek().value === '||'))
      ) {
        consume();
        const right = parseAnd();
        left = Boolean(left) || Boolean(right);
      }
      return left;
    }

    function parseAnd() {
      let left = parseNot();
      while (
        peek() &&
        ((peek().type === 'ident' && peek().value === 'and') ||
          (peek().type === 'op' && peek().value === '&&'))
      ) {
        consume();
        const right = parseNot();
        left = Boolean(left) && Boolean(right);
      }
      return left;
    }

    function parseNot() {
      if (peek() && peek().type === 'ident' && peek().value === 'not') {
        consume();
        return !parseNot();
      }
      return parseCompare();
    }

    function parseCompare() {
      let left = parseAdd();
      const ops = new Set(['==', '!=', '<=', '>=', '<', '>']);
      while (peek() && ops.has(peek().value)) {
        const op = consume().value;
        const right = parseAdd();
        if (op === '==') left = left === right;
        else if (op === '!=') left = left !== right;
        else if (op === '<') left = left < right;
        else if (op === '<=') left = left <= right;
        else if (op === '>') left = left > right;
        else if (op === '>=') left = left >= right;
      }
      return left;
    }

    function parseAdd() {
      let left = parseMul();
      while (peek() && peek().type === 'punct' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseMul();
        if (op === '+') {
          if (Array.isArray(left) && Array.isArray(right)) left = [...left, ...right];
          else left = left + right;
        } else {
          left = left - right;
        }
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (
        peek() &&
        (peek().value === '*' || peek().value === '/' || peek().value === '//' || peek().value === '%')
      ) {
        const op = consume().value;
        const right = parseUnary();
        if (op === '*') left = left * right;
        else if (op === '/') {
          if (right === 0) throw new Error('Division by zero');
          left = left / right;
        } else if (op === '//') {
          if (right === 0) throw new Error('Division by zero');
          left = Math.floor(left / right);
        } else {
          if (right === 0) throw new Error('Modulo by zero');
          left = left % right;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'punct' && peek().value === '-') {
        consume();
        return -parseUnary();
      }
      if (peek() && peek().type === 'punct' && peek().value === '+') {
        consume();
        return +parseUnary();
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek()) {
        if (peek().type === 'punct' && peek().value === '[') {
          consume();
          const idx = parseOr();
          if (!peek() || peek().value !== ']') throw new Error('Expected ]');
          consume();
          if (!Array.isArray(val) && typeof val !== 'string') throw new Error('Not indexable');
          const normIdx = idx < 0 ? val.length + idx : idx;
          if (normIdx < 0 || normIdx >= val.length) throw new Error('Index out of bounds');
          val = val[normIdx];
        } else if (peek().type === 'punct' && peek().value === '(' && val?.__fnName) {
          consume();
          const args = [];
          if (!(peek()?.type === 'punct' && peek().value === ')')) {
            while (true) {
              args.push(parseOr());
              if (peek()?.value === ',') consume();
              else break;
            }
          }
          if (!peek() || peek().value !== ')') throw new Error('Expected )');
          consume();
          val = callFn(val.__fnName, args, stateCounter);
        } else {
          break;
        }
      }
      return val;
    }

    function parsePrimary() {
      const tok = consume();
      if (!tok) throw new Error('Unexpected end of expression');
      if (tok.type === 'num' || tok.type === 'str') return tok.value;

      if (tok.type === 'ident') {
        if (tok.value === 'True' || tok.value === 'true') return true;
        if (tok.value === 'False' || tok.value === 'false') return false;
        if (tok.value === 'None' || tok.value === 'null') return null;

        if (peek()?.value === '(') {
          return { __fnName: tok.value };
        }
        if (Object.prototype.hasOwnProperty.call(env, tok.value)) {
          return env[tok.value];
        }
        throw new Error(`Undefined variable: ${tok.value}`);
      }

      if (tok.type === 'punct' && tok.value === '(') {
        const inner = parseOr();
        if (!peek() || peek().value !== ')') throw new Error('Expected )');
        consume();
        return inner;
      }

      if (tok.type === 'punct' && tok.value === '[') {
        const items = [];
        if (!(peek()?.type === 'punct' && peek().value === ']')) {
          while (true) {
            items.push(parseOr());
            if (peek()?.value === ',') consume();
            else break;
          }
        }
        if (!peek() || peek().value !== ']') throw new Error('Expected ]');
        consume();
        return items;
      }

      throw new Error(`Unexpected token: ${tok.value}`);
    }

    const result = parseOr();
    if (pos < tokens.length) {
      throw new Error(`Trailing expression token: ${tokens[pos].value}`);
    }
    return result;
  };
}

function splitTopLevelCommas(str) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if ('([{'.includes(ch)) depth += 1;
    else if (')]}'.includes(ch)) depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = str.slice(start).trim();
  if (last) parts.push(last);
  return parts;
}

function buildPythonBlockTree(lines) {
  const parsed = [];
  for (let idx = 0; idx < lines.length; idx += 1) {
    const raw = String(lines[idx] || '');
    const stripped = raw.replace(/#.*$/, '').trimEnd();
    if (!stripped.trim()) continue;
    const indent = stripped.match(/^\s*/)[0].length;
    parsed.push({ lineIndex: idx, indent, text: stripped.trim() });
  }

  function collect(startIdx, minIndent) {
    const nodes = [];
    let i = startIdx;
    while (i < parsed.length) {
      const line = parsed[i];
      if (line.indent < minIndent) break;
      const node = { lineIndex: line.lineIndex, text: line.text, indent: line.indent, body: [] };
      i += 1;
      if (line.text.endsWith(':')) {
        const subIndent = parsed[i]?.indent;
        if (subIndent !== undefined && subIndent > line.indent) {
          const child = collect(i, subIndent);
          node.body = child.nodes;
          i = child.nextIdx;
        }
      }
      nodes.push(node);
    }
    return { nodes, nextIdx: i };
  }

  return collect(0, parsed[0]?.indent ?? 0).nodes;
}

function cloneEnvSnapshot(env) {
  const out = {};
  for (const [k, v] of Object.entries(env)) {
    if (Array.isArray(v)) out[k] = [...v];
    else out[k] = v;
  }
  return out;
}

function formatPrintable(val) {
  if (Array.isArray(val)) return `[${val.map((x) => formatPrintable(x)).join(', ')}]`;
  if (val === null) return 'None';
  if (typeof val === 'boolean') return val ? 'True' : 'False';
  return String(val);
}

/**
 * Safely trace simple Python-style imperative or recursive code snippets line by line.
 */
export function tryComputeCodeTrace(lines) {
  if (!Array.isArray(lines) || lines.length === 0 || lines.length > 30) {
    return { computable: false, reason: 'Snippet empty or too long' };
  }

  // Reject JS braces / imports / f-strings / object methods that our pure interpreter does not cover
  const joined = lines.join('\n');
  if (
    /\b(import|from|class|try|except|async|await|lambda)\b/.test(joined) ||
    /f["']/.test(joined) ||
    /\.\w+\(/.test(joined)
  ) {
    return { computable: false, reason: 'Unsupported construct' };
  }

  try {
    const ast = buildPythonBlockTree(lines);
    if (!ast.length) return { computable: false, reason: 'No executable statements' };

    const functions = {};
    const topLevelNodes = [];
    for (const node of ast) {
      const defMatch = node.text.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\(([^)]*)\)\s*:$/);
      if (defMatch) {
        const params = defMatch[2]
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);
        functions[defMatch[1]] = { params, body: node.body };
      } else {
        topLevelNodes.push(node);
      }
    }

    const traceSteps = [];
    const stdout = [];
    const counter = { steps: 0, depth: 0 };

    function builtinOrUserCall(fnName, args, env) {
      if (fnName === 'len') {
        if (!Array.isArray(args[0]) && typeof args[0] !== 'string') throw new Error('len() invalid arg');
        return args[0].length;
      }
      if (fnName === 'range') {
        let start = 0;
        let stop = 0;
        let step = 1;
        if (args.length === 1) stop = Number(args[0]);
        else if (args.length === 2) {
          start = Number(args[0]);
          stop = Number(args[1]);
        } else if (args.length === 3) {
          start = Number(args[0]);
          stop = Number(args[1]);
          step = Number(args[2]);
        } else throw new Error('Invalid range() args');
        if (!Number.isFinite(start) || !Number.isFinite(stop) || !Number.isFinite(step) || step === 0) {
          throw new Error('Invalid range values');
        }
        const out = [];
        for (let x = start; step > 0 ? x < stop : x > stop; x += step) {
          out.push(x);
          if (out.length > MAX_LOOP_ITERATIONS) throw new Error('Range too large');
        }
        return out;
      }
      if (fnName === 'min') return Math.min(...args);
      if (fnName === 'max') return Math.max(...args);
      if (fnName === 'abs') return Math.abs(args[0]);
      if (fnName === 'int') return Math.trunc(Number(args[0]));
      if (fnName === 'str') return formatPrintable(args[0]);
      if (fnName === 'print') {
        const line = args.map(formatPrintable).join(' ');
        stdout.push(line);
        return null;
      }

      const userFn = functions[fnName];
      if (!userFn) throw new Error(`Unknown function: ${fnName}`);
      if (counter.depth >= MAX_CALL_DEPTH) throw new Error('Max recursion depth exceeded');
      counter.depth += 1;
      try {
        const localEnv = {};
        userFn.params.forEach((p, idx) => {
          localEnv[p] = args[idx];
        });
        const res = execBlock(userFn.body, localEnv);
        return res.returned ? res.value : null;
      } finally {
        counter.depth -= 1;
      }
    }

    function recordStep(node, env, changedVars) {
      counter.steps += 1;
      if (counter.steps > MAX_TRACE_STEPS) throw new Error('Trace step budget exceeded');
      traceSteps.push({
        stepNum: counter.steps,
        lineIndex: node.lineIndex,
        lineText: node.text,
        env: cloneEnvSnapshot(env),
        changedVars,
        stdout: [...stdout],
      });
    }

    function execBlock(nodes, env) {
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const evaluate = createExprEvaluator(
          env,
          (fn, args) => builtinOrUserCall(fn, args, env),
          counter
        );
        const txt = node.text;

        const retMatch = txt.match(/^return\s*(.*)$/);
        if (retMatch) {
          const val = retMatch[1] ? evaluate(retMatch[1]) : null;
          recordStep(node, env, []);
          return { returned: true, value: val };
        }

        const printMatch = txt.match(/^print\((.*)\)$/);
        if (printMatch) {
          const argExprs = splitTopLevelCommas(printMatch[1]);
          const vals = argExprs.map((e) => evaluate(e));
          builtinOrUserCall('print', vals, env);
          recordStep(node, env, []);
          continue;
        }

        const forMatch = txt.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+(.+):$/);
        if (forMatch) {
          const varName = forMatch[1];
          const iterable = evaluate(forMatch[2]);
          if (!Array.isArray(iterable)) throw new Error('Expected iterable in for loop');
          let iterCount = 0;
          for (const item of iterable) {
            iterCount += 1;
            if (iterCount > MAX_LOOP_ITERATIONS) throw new Error('Loop limit exceeded');
            env[varName] = item;
            recordStep(node, env, [varName]);
            const sub = execBlock(node.body, env);
            if (sub.returned) return sub;
          }
          continue;
        }

        const whileMatch = txt.match(/^while\s+(.+):$/);
        if (whileMatch) {
          let iterCount = 0;
          while (Boolean(evaluate(whileMatch[1]))) {
            iterCount += 1;
            if (iterCount > MAX_LOOP_ITERATIONS) throw new Error('While loop limit exceeded');
            recordStep(node, env, []);
            const sub = execBlock(node.body, env);
            if (sub.returned) return sub;
          }
          continue;
        }

        const ifMatch = txt.match(/^if\s+(.+):$/);
        if (ifMatch) {
          let matched = Boolean(evaluate(ifMatch[1]));
          recordStep(node, env, []);
          if (matched) {
            const sub = execBlock(node.body, env);
            if (sub.returned) return sub;
          }
          while (i + 1 < nodes.length) {
            const next = nodes[i + 1];
            const elifMatch = next.text.match(/^elif\s+(.+):$/);
            const isElse = next.text === 'else:';
            if (!elifMatch && !isElse) break;
            i += 1;
            if (!matched) {
              if (elifMatch) {
                matched = Boolean(evaluate(elifMatch[1]));
                recordStep(next, env, []);
                if (matched) {
                  const sub = execBlock(next.body, env);
                  if (sub.returned) return sub;
                }
              } else {
                matched = true;
                recordStep(next, env, []);
                const sub = execBlock(next.body, env);
                if (sub.returned) return sub;
              }
            }
          }
          continue;
        }

        const augMatch = txt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*(\+=|-=|\*=)\s*(.+)$/);
        if (augMatch) {
          const [, name, op, rhs] = augMatch;
          const rhsVal = evaluate(rhs);
          if (!Object.prototype.hasOwnProperty.call(env, name)) throw new Error(`Undefined ${name}`);
          if (op === '+=') env[name] += rhsVal;
          else if (op === '-=') env[name] -= rhsVal;
          else env[name] *= rhsVal;
          recordStep(node, env, [name]);
          continue;
        }

        // Support single or comma-tuple assignment (e.g. low, high = 0, len(arr) - 1)
        const assignMatch = txt.match(/^([a-zA-Z0-9_,\s]+)\s*=\s*(.+)$/);
        if (assignMatch && !assignMatch[1].includes('==')) {
          const lhsNames = assignMatch[1].split(',').map((s) => s.trim()).filter(Boolean);
          const rhsExprs = splitTopLevelCommas(assignMatch[2]);
          if (
            lhsNames.every((n) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(n)) &&
            lhsNames.length === rhsExprs.length
          ) {
            const evaluated = rhsExprs.map((e) => evaluate(e));
            lhsNames.forEach((n, idx) => {
              env[n] = evaluated[idx];
            });
            recordStep(node, env, lhsNames);
            continue;
          }
        }

        // Bare function call (e.g. factorial(4))
        const bareExpr = evaluate(txt);
        if (bareExpr !== undefined) {
          recordStep(node, env, []);
        }
      }
      return { returned: false, value: null };
    }

    const globalEnv = {};
    execBlock(topLevelNodes, globalEnv);

    return {
      computable: true,
      steps: traceSteps,
      finalEnv: cloneEnvSnapshot(globalEnv),
      stdout,
    };
  } catch (err) {
    return { computable: false, reason: err?.message || 'Trace not computable' };
  }
}
