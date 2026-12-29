// Browser-only sandboxed code execution helper backed by a dedicated Web Worker.
// Code is NEVER executed on the server; infinite loops are stopped via worker.terminate().

const PYODIDE_LOAD_TIMEOUT_MS = 45000;

let warmPyodideWorker = null;
let warmPyodideBusy = false;
let nextRunCounter = 0;

function createCodeWorker() {
  return new Worker(new URL('../workers/codeRunner.worker.js', import.meta.url), {
    type: 'module',
  });
}

function buildErrorResult(totalCount, error, { timedOut = false, elapsedMs = 0 } = {}) {
  return {
    ok: false,
    allPassed: false,
    passedCount: 0,
    totalCount,
    results: [],
    timedOut,
    error,
    elapsedMs,
  };
}

/**
 * Execute user JavaScript or Python code against test cases inside a browser Web Worker
 * with strict timeout enforcement and immediate worker termination on timeout.
 */
export function runCodeInWorker({
  language,
  code,
  fnName,
  tests = [],
  timeoutMs = 4000,
  onStatus,
}) {
  const safeTests = Array.isArray(tests) ? tests : [];
  const totalCount = safeTests.length;

  if (typeof Worker === 'undefined') {
    return Promise.resolve(
      buildErrorResult(totalCount, 'Web Workers are not supported in this browser.')
    );
  }

  if (language !== 'javascript' && language !== 'python') {
    return Promise.resolve(
      buildErrorResult(totalCount, `Unsupported language: ${language}`)
    );
  }

  const runId = `run_${Date.now()}_${++nextRunCounter}`;
  const isPython = language === 'python';
  const reusingWarmPy = isPython && warmPyodideWorker && !warmPyodideBusy;
  const worker = reusingWarmPy ? warmPyodideWorker : createCodeWorker();

  if (isPython && (!warmPyodideWorker || reusingWarmPy)) {
    warmPyodideWorker = worker;
    warmPyodideBusy = true;
  }

  return new Promise((resolve) => {
    let settled = false;
    let loadTimer = null;
    let execTimer = null;
    let execStartedAt = performance.now();

    const clearTimers = () => {
      if (loadTimer !== null) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
      if (execTimer !== null) {
        clearTimeout(execTimer);
        execTimer = null;
      }
    };

    const detachHandlers = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
    };

    const releaseOrTerminate = (keepWarm) => {
      detachHandlers();
      if (keepWarm && isPython && worker === warmPyodideWorker) {
        warmPyodideBusy = false;
        return;
      }
      try {
        worker.terminate();
      } catch {
        // Ignore termination errors
      }
      if (worker === warmPyodideWorker) {
        warmPyodideWorker = null;
        warmPyodideBusy = false;
      }
    };

    const finish = (payload, { keepWarm = false } = {}) => {
      if (settled) return;
      settled = true;
      clearTimers();
      releaseOrTerminate(keepWarm);
      resolve(payload);
    };

    const startExecTimer = () => {
      if (execTimer !== null || settled) return;
      execStartedAt = performance.now();
      execTimer = setTimeout(() => {
        const elapsedMs = Math.round(performance.now() - execStartedAt);
        finish(
          buildErrorResult(
            totalCount,
            `Time limit exceeded (${timeoutMs / 1000}s). Check for infinite loops.`,
            { timedOut: true, elapsedMs }
          ),
          { keepWarm: false }
        );
      }, timeoutMs);
    };

    worker.onmessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.runId !== runId) return;

      if (msg.type === 'status') {
        if (typeof onStatus === 'function') {
          onStatus(msg.status);
        }
        if (msg.status === 'running') {
          if (loadTimer !== null) {
            clearTimeout(loadTimer);
            loadTimer = null;
          }
          startExecTimer();
        }
        return;
      }

      if (msg.type === 'result') {
        const elapsedMs = Math.round(performance.now() - execStartedAt);
        const results = Array.isArray(msg.results) ? msg.results : [];
        finish(
          {
            ok: Boolean(msg.ok),
            allPassed: Boolean(msg.allPassed),
            passedCount: Number(msg.passedCount) || 0,
            totalCount: Number(msg.totalCount ?? totalCount),
            results,
            timedOut: false,
            error: msg.error || null,
            elapsedMs,
          },
          { keepWarm: isPython && Boolean(msg.ok) }
        );
      }
    };

    worker.onerror = (event) => {
      const elapsedMs = Math.round(performance.now() - execStartedAt);
      finish(
        buildErrorResult(
          totalCount,
          event?.message || 'Code execution worker crashed.',
          { timedOut: false, elapsedMs }
        ),
        { keepWarm: false }
      );
    };

    worker.onmessageerror = () => {
      const elapsedMs = Math.round(performance.now() - execStartedAt);
      finish(
        buildErrorResult(
          totalCount,
          'Failed to deserialize execution result from worker.',
          { timedOut: false, elapsedMs }
        ),
        { keepWarm: false }
      );
    };

    if (isPython) {
      loadTimer = setTimeout(() => {
        const elapsedMs = Math.round(performance.now() - execStartedAt);
        finish(
          buildErrorResult(
            totalCount,
            'Timed out loading Python runtime (Pyodide). Check your connection and retry.',
            { timedOut: true, elapsedMs }
          ),
          { keepWarm: false }
        );
      }, PYODIDE_LOAD_TIMEOUT_MS);
    } else {
      if (typeof onStatus === 'function') {
        onStatus('running');
      }
      startExecTimer();
    }

    worker.postMessage({
      type: 'run',
      runId,
      language,
      code: typeof code === 'string' ? code : '',
      fnName: typeof fnName === 'string' ? fnName : '',
      tests: safeTests,
    });
  });
}
