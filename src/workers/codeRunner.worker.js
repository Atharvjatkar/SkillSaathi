// Browser-only Web Worker for sandboxed JavaScript and Python (Pyodide) code execution.

const PYODIDE_BASE_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/';
const PYODIDE_MODULE_URL = `${PYODIDE_BASE_URL}pyodide.mjs`;

let pyodideInstance = null;
let pyRunnerHelper = null;

function deepClone(value) {
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback below
    }
  }
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') {
    return Number.isNaN(a) && Number.isNaN(b);
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }

  const isArrA = Array.isArray(a);
  const isArrB = Array.isArray(b);
  if (isArrA !== isArrB) return false;

  if (isArrA) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  const keysA = Object.keys(a).sort();
  const keysB = Object.keys(b).sort();
  if (keysA.length !== keysB.length) return false;

  for (let i = 0; i < keysA.length; i += 1) {
    const key = keysA[i];
    if (key !== keysB[i]) return false;
    if (!deepEqual(a[key], b[key])) return false;
  }
  return true;
}

function formatLogArg(arg) {
  if (typeof arg === 'string') return arg;
  if (arg === undefined) return 'undefined';
  if (arg === null) return 'null';
  if (typeof arg === 'bigint') return `${arg}n`;
  if (typeof arg === 'function') return `[Function: ${arg.name || 'anonymous'}]`;
  if (typeof arg === 'symbol') return arg.toString();
  if (typeof arg === 'object') {
    try {
      return JSON.stringify(arg);
    } catch {
      return String(arg);
    }
  }
  return String(arg);
}

function sanitizeForPostMessage(value, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  const t = typeof value;
  if (t === 'boolean' || t === 'number' || t === 'string') return value;
  if (t === 'bigint') return value.toString();
  if (t === 'symbol') return value.toString();
  if (t === 'function') return `[Function: ${value.name || 'anonymous'}]`;

  if (seen.has(value)) return '[Circular]';
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForPostMessage(item, seen));
  }
  if (value instanceof Set) {
    return Array.from(value, (item) => sanitizeForPostMessage(item, seen));
  }
  if (value instanceof Map) {
    const obj = {};
    for (const [k, v] of value.entries()) {
      obj[String(k)] = sanitizeForPostMessage(v, seen);
    }
    return obj;
  }
  if (value instanceof Error) {
    return `${value.name}: ${value.message}`;
  }

  const out = {};
  for (const key of Object.keys(value)) {
    out[key] = sanitizeForPostMessage(value[key], seen);
  }
  return out;
}

function formatError(err) {
  if (!err) return 'Unknown error';
  if (typeof err === 'string') return err;
  return err.message ? String(err.message) : String(err);
}

function isValidIdentifier(name) {
  return typeof name === 'string' && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name);
}

async function runJavaScript({ runId, code, fnName, tests }) {
  if (!isValidIdentifier(fnName)) {
    return {
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: tests.length,
      allPassed: false,
      error: `Function "${fnName}" is not defined.`,
      results: [],
    };
  }

  let fn = null;
  const originalLog = console.log;
  const topLevelLogs = [];

  try {
    console.log = (...args) => {
      topLevelLogs.push(args.map(formatLogArg).join(' '));
    };
    const factory = new Function(
      `'use strict';\n${code}\n; return typeof ${fnName} === "function" ? ${fnName} : null;`
    );
    fn = factory();
  } catch (err) {
    return {
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: tests.length,
      allPassed: false,
      error: formatError(err),
      results: [],
    };
  } finally {
    console.log = originalLog;
  }

  if (typeof fn !== 'function') {
    return {
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: tests.length,
      allPassed: false,
      error: `Function "${fnName}" is not defined.`,
      results: [],
    };
  }

  const results = [];
  let passedCount = 0;

  for (let index = 0; index < tests.length; index += 1) {
    const test = tests[index] || {};
    const displayArgs = deepClone(Array.isArray(test.args) ? test.args : []);
    const callArgs = deepClone(displayArgs);
    const expected = deepClone(test.expected);
    const logs = index === 0 && topLevelLogs.length > 0 ? [...topLevelLogs] : [];
    let actual;
    let passed = false;
    let error = null;

    try {
      console.log = (...args) => {
        logs.push(args.map(formatLogArg).join(' '));
      };
      actual = fn(...callArgs);
      if (actual && typeof actual.then === 'function') {
        actual = await actual;
      }
      passed = deepEqual(actual, expected);
      if (passed) passedCount += 1;
    } catch (err) {
      error = formatError(err);
    } finally {
      console.log = originalLog;
    }

    results.push({
      index,
      args: sanitizeForPostMessage(displayArgs),
      expected: sanitizeForPostMessage(expected),
      actual: sanitizeForPostMessage(actual),
      passed,
      logs,
      error,
    });
  }

  return {
    type: 'result',
    runId,
    ok: true,
    passedCount,
    totalCount: tests.length,
    allPassed: tests.length > 0 && passedCount === tests.length,
    results,
  };
}

async function ensurePyodide(runId) {
  if (!pyodideInstance) {
    self.postMessage({ type: 'status', runId, status: 'loading-pyodide' });
    const { loadPyodide } = await import(/* @vite-ignore */ PYODIDE_MODULE_URL);
    pyodideInstance = await loadPyodide({ indexURL: PYODIDE_BASE_URL });
  }

  if (!pyRunnerHelper) {
    const helperNs = pyodideInstance.globals.get('dict')();
    try {
      pyodideInstance.runPython(
        `
import sys, io, json, traceback

def __ss_run_test(fn, args_json):
    buf = io.StringIO()
    old_stdout = sys.stdout
    sys.stdout = buf
    try:
        parsed_args = json.loads(args_json)
        res = fn(*parsed_args)
        try:
            res_json = json.dumps(res, allow_nan=False)
            return json.dumps({
                "ok": True,
                "has_json": True,
                "result_json": res_json,
                "logs": buf.getvalue(),
            })
        except (TypeError, ValueError):
            return json.dumps({
                "ok": True,
                "has_json": False,
                "result_repr": repr(res),
                "logs": buf.getvalue(),
            })
    except Exception:
        return json.dumps({
            "ok": False,
            "error": traceback.format_exc(),
            "logs": buf.getvalue(),
        })
    finally:
        sys.stdout = old_stdout
`,
        { globals: helperNs }
      );
      pyRunnerHelper = helperNs.get('__ss_run_test');
    } finally {
      helperNs.destroy();
    }
  }

  self.postMessage({ type: 'status', runId, status: 'running' });
  return pyodideInstance;
}

function parsePythonLogs(rawLogs) {
  if (!rawLogs) return [];
  const trimmed = rawLogs.endsWith('\n') ? rawLogs.slice(0, -1) : rawLogs;
  return trimmed ? trimmed.split('\n') : [];
}

async function runPython({ runId, code, fnName, tests }) {
  let pyodide;
  try {
    pyodide = await ensurePyodide(runId);
  } catch (err) {
    pyodideInstance = null;
    pyRunnerHelper = null;
    return {
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: tests.length,
      allPassed: false,
      error: `Failed to load Python runtime (Pyodide): ${formatError(err)}`,
      results: [],
    };
  }

  if (!isValidIdentifier(fnName)) {
    return {
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: tests.length,
      allPassed: false,
      error: `Function "${fnName}" is not defined.`,
      results: [],
    };
  }

  const globals = pyodide.globals.get('dict')();
  let fn = null;

  try {
    try {
      await pyodide.runPythonAsync(code, { globals });
    } catch (err) {
      return {
        type: 'result',
        runId,
        ok: false,
        passedCount: 0,
        totalCount: tests.length,
        allPassed: false,
        error: formatError(err),
        results: [],
      };
    }

    fn = globals.get(fnName);
    if (!fn || typeof fn !== 'function') {
      return {
        type: 'result',
        runId,
        ok: false,
        passedCount: 0,
        totalCount: tests.length,
        allPassed: false,
        error: `Function "${fnName}" is not defined.`,
        results: [],
      };
    }

    const results = [];
    let passedCount = 0;

    for (let index = 0; index < tests.length; index += 1) {
      const test = tests[index] || {};
      const displayArgs = deepClone(Array.isArray(test.args) ? test.args : []);
      const expected = deepClone(test.expected);
      const argsJson = JSON.stringify(displayArgs);

      let actual;
      let passed = false;
      let logs = [];
      let error = null;

      try {
        const payloadRaw = pyRunnerHelper(fn, argsJson);
        const payload = JSON.parse(payloadRaw);
        logs = parsePythonLogs(payload.logs);

        if (payload.ok) {
          if (payload.has_json) {
            actual = JSON.parse(payload.result_json);
            passed = deepEqual(actual, expected);
            if (passed) passedCount += 1;
          } else {
            actual = payload.result_repr;
            passed = false;
            error = `Return value is not JSON-serializable: ${payload.result_repr}`;
          }
        } else {
          error = payload.error || 'Python execution error';
        }
      } catch (err) {
        error = formatError(err);
      }

      results.push({
        index,
        args: sanitizeForPostMessage(displayArgs),
        expected: sanitizeForPostMessage(expected),
        actual: sanitizeForPostMessage(actual),
        passed,
        logs,
        error,
      });
    }

    return {
      type: 'result',
      runId,
      ok: true,
      passedCount,
      totalCount: tests.length,
      allPassed: tests.length > 0 && passedCount === tests.length,
      results,
    };
  } finally {
    if (fn && typeof fn.destroy === 'function') {
      fn.destroy();
    }
    globals.destroy();
  }
}

self.onmessage = async ({ data }) => {
  if (!data || data.type !== 'run') return;

  const {
    runId,
    language,
    code = '',
    fnName = '',
    tests = [],
  } = data;

  const safeTests = Array.isArray(tests) ? tests : [];

  try {
    if (language === 'javascript') {
      const result = await runJavaScript({ runId, code, fnName, tests: safeTests });
      self.postMessage(result);
      return;
    }

    if (language === 'python') {
      const result = await runPython({ runId, code, fnName, tests: safeTests });
      self.postMessage(result);
      return;
    }

    self.postMessage({
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: safeTests.length,
      allPassed: false,
      error: `Unsupported language: ${language}`,
      results: [],
    });
  } catch (err) {
    self.postMessage({
      type: 'result',
      runId,
      ok: false,
      passedCount: 0,
      totalCount: safeTests.length,
      allPassed: false,
      error: formatError(err),
      results: [],
    });
  }
};
