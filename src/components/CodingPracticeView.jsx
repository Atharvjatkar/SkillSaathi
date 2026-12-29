import React, { useEffect, useMemo, useState } from 'react';
import {
  Code2,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Loader2,
  HelpCircle,
  Search,
  Clock,
  Sparkles,
  ChevronRight,
  Terminal,
} from 'lucide-react';
import { CODING_PROBLEMS, CODING_DIFFICULTIES } from '../data/codingProblems.js';
import { runCodeInWorker } from '../utils/codingRunner.js';
import { api } from '../api/client.js';
import MarkdownText from '../utils/markdown.jsx';

const DIFFICULTY_BADGE = {
  Easy: 'bg-green text-ink',
  Medium: 'bg-yellow text-ink',
  Hard: 'bg-pink text-white',
};

const HINT_LEVELS = [
  { level: 1, label: '1: Nudge', desc: 'Small clue' },
  { level: 2, label: '2: Approach', desc: 'Step-by-step plan' },
  { level: 3, label: '3: Solution', desc: 'Full walkthrough' },
];

const STATUS_FILTERS = ['All', 'Unsolved', 'Solved'];

function formatValue(value) {
  if (value === undefined) return 'undefined';
  if (typeof value === 'string') return JSON.stringify(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatArgs(args) {
  if (!Array.isArray(args)) return formatValue(args);
  return args.map(formatValue).join(', ');
}

export default function CodingPracticeView({
  codingSubmissions = [],
  language = 'en-IN',
  sarvamConfigured = false,
  onSubmissionSaved,
}) {
  const [selectedProblemId, setSelectedProblemId] = useState(
    () => CODING_PROBLEMS[0]?.id || ''
  );
  const [codeLanguage, setCodeLanguage] = useState('python');
  const [searchQuery, setSearchQuery] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [drafts, setDrafts] = useState({});

  const [running, setRunning] = useState(false);
  const [workerStatus, setWorkerStatus] = useState('');
  const [runResult, setRunResult] = useState(null);
  const [saveError, setSaveError] = useState('');

  const [tutorOpen, setTutorOpen] = useState(false);
  const [hintLevel, setHintLevel] = useState(1);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintResult, setHintResult] = useState(null);
  const [hintError, setHintError] = useState('');

  const problemIndexMap = useMemo(() => {
    const map = new Map();
    CODING_PROBLEMS.forEach((prob, idx) => {
      map.set(prob.id, idx + 1);
    });
    return map;
  }, []);

  const { solvedSet, latestSubmissionMap } = useMemo(() => {
    const solved = new Set();
    const latest = new Map();
    const list = Array.isArray(codingSubmissions) ? codingSubmissions : [];

    for (const sub of list) {
      if (!sub?.problemId) continue;
      if (sub.passed) solved.add(sub.problemId);
      const key = `${sub.problemId}:${sub.language}`;
      const existing = latest.get(key);
      if (!existing) {
        latest.set(key, sub);
      } else if (sub.createdAt && existing.createdAt && sub.createdAt > existing.createdAt) {
        latest.set(key, sub);
      }
    }

    return { solvedSet: solved, latestSubmissionMap: latest };
  }, [codingSubmissions]);

  const difficultyStats = useMemo(() => {
    const counts = {
      Easy: { solved: 0, total: 0 },
      Medium: { solved: 0, total: 0 },
      Hard: { solved: 0, total: 0 },
    };
    for (const prob of CODING_PROBLEMS) {
      const bucket = counts[prob.difficulty];
      if (!bucket) continue;
      bucket.total += 1;
      if (solvedSet.has(prob.id)) bucket.solved += 1;
    }
    return counts;
  }, [solvedSet]);

  const filteredProblems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CODING_PROBLEMS.filter((prob) => {
      if (difficultyFilter !== 'All' && prob.difficulty !== difficultyFilter) {
        return false;
      }
      const isSolved = solvedSet.has(prob.id);
      if (statusFilter === 'Solved' && !isSolved) return false;
      if (statusFilter === 'Unsolved' && isSolved) return false;

      if (!q) return true;
      const numStr = String(problemIndexMap.get(prob.id) || '');
      return (
        prob.title.toLowerCase().includes(q) ||
        prob.category.toLowerCase().includes(q) ||
        prob.id.toLowerCase().includes(q) ||
        numStr === q
      );
    });
  }, [searchQuery, difficultyFilter, statusFilter, solvedSet, problemIndexMap]);

  const selectedProblem = useMemo(() => {
    return (
      CODING_PROBLEMS.find((prob) => prob.id === selectedProblemId) ||
      CODING_PROBLEMS[0] ||
      null
    );
  }, [selectedProblemId]);

  useEffect(() => {
    if (!selectedProblem && CODING_PROBLEMS[0]) {
      setSelectedProblemId(CODING_PROBLEMS[0].id);
    }
  }, [selectedProblem]);

  const starterCode = useMemo(() => {
    if (!selectedProblem) return '';
    return codeLanguage === 'python'
      ? selectedProblem.starterPy || ''
      : selectedProblem.starterJs || '';
  }, [selectedProblem, codeLanguage]);

  const draftKey = selectedProblem ? `${selectedProblem.id}:${codeLanguage}` : '';

  const currentCode = useMemo(() => {
    if (!selectedProblem) return '';
    if (Object.prototype.hasOwnProperty.call(drafts, draftKey)) {
      return drafts[draftKey];
    }
    const saved = latestSubmissionMap.get(draftKey);
    if (saved && typeof saved.code === 'string') {
      return saved.code;
    }
    return starterCode;
  }, [selectedProblem, drafts, draftKey, latestSubmissionMap, starterCode]);

  function clearFeedbackState() {
    setRunResult(null);
    setSaveError('');
    setHintResult(null);
    setHintError('');
  }

  function handleSelectProblem(problemId) {
    if (running || problemId === selectedProblemId) return;
    setSelectedProblemId(problemId);
    clearFeedbackState();
  }

  function handleSwitchLanguage(nextLang) {
    if (running || nextLang === codeLanguage) return;
    setCodeLanguage(nextLang);
    clearFeedbackState();
  }

  function handleCodeChange(nextValue) {
    if (!draftKey) return;
    setDrafts((prev) => ({ ...prev, [draftKey]: nextValue }));
  }

  function handleEditorKeyDown(e) {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const indent = codeLanguage === 'python' ? '    ' : '  ';
    const el = e.currentTarget;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const nextValue = currentCode.slice(0, start) + indent + currentCode.slice(end);
    handleCodeChange(nextValue);
    requestAnimationFrame(() => {
      el.selectionStart = start + indent.length;
      el.selectionEnd = start + indent.length;
    });
  }

  function handleResetStarter() {
    if (running || !draftKey) return;
    setDrafts((prev) => ({ ...prev, [draftKey]: starterCode }));
    clearFeedbackState();
  }

  async function handleRunTests() {
    if (!selectedProblem || running) return;
    setRunning(true);
    setWorkerStatus(codeLanguage === 'python' ? 'loading-pyodide' : 'running');
    setRunResult(null);
    setSaveError('');

    try {
      const result = await runCodeInWorker({
        language: codeLanguage,
        code: currentCode,
        fnName: selectedProblem.fnName,
        tests: selectedProblem.tests || [],
        timeoutMs: 4000,
        onStatus: (status) => setWorkerStatus(status),
      });

      setRunResult(result);

      try {
        const res = await api.saveCodingSubmission({
          problemId: selectedProblem.id,
          codeLanguage,
          code: currentCode,
          passed: Boolean(result.allPassed),
          passedCount: Number(result.passedCount) || 0,
          totalCount: Number(result.totalCount) || (selectedProblem.tests?.length || 0),
        });
        if (res?.state) {
          onSubmissionSaved?.(res.state);
        }
      } catch (err) {
        setSaveError(err?.message || 'Tests ran locally, but could not save submission.');
      }
    } catch (err) {
      setRunResult({
        ok: false,
        allPassed: false,
        passedCount: 0,
        totalCount: selectedProblem.tests?.length || 0,
        results: [],
        timedOut: false,
        error: err?.message || 'Failed to run tests in browser Worker.',
        elapsedMs: 0,
      });
    } finally {
      setRunning(false);
      setWorkerStatus('');
    }
  }

  function buildErrorContext() {
    if (!runResult) return '';
    if (runResult.error) return runResult.error;
    const failedTest = (runResult.results || []).find((r) => !r.passed);
    if (!failedTest) return '';
    if (failedTest.error) {
      return `Test #${(failedTest.index ?? 0) + 1} error: ${failedTest.error}`;
    }
    return `Test #${(failedTest.index ?? 0) + 1} failed. Input: (${formatArgs(failedTest.args)}), Expected: ${formatValue(failedTest.expected)}, Actual: ${formatValue(failedTest.actual)}`;
  }

  async function requestHint(levelToFetch) {
    if (!selectedProblem || hintLoading) return;
    setTutorOpen(true);
    setHintLevel(levelToFetch);
    setHintLoading(true);
    setHintError('');

    try {
      const res = await api.askCodingHint({
        problemTitle: selectedProblem.title,
        problemPrompt: selectedProblem.prompt,
        codeLanguage,
        code: currentCode,
        errorText: buildErrorContext(),
        level: levelToFetch,
        language,
      });
      setHintResult(res);
    } catch (err) {
      setHintError(err?.message || 'Could not fetch hint right now.');
    } finally {
      setHintLoading(false);
    }
  }

  function handleToggleTutor() {
    if (tutorOpen) {
      setTutorOpen(false);
      return;
    }
    setTutorOpen(true);
    if (!hintResult && !hintLoading) {
      requestHint(hintLevel);
    }
  }

  const solvedTotal = solvedSet.size;
  const totalProblems = CODING_PROBLEMS.length;
  const isSelectedSolved = selectedProblem ? solvedSet.has(selectedProblem.id) : false;

  return (
    <div className="space-y-5">
      {/* Top Header Strip */}
      <div className="tactile-card-lg bg-surface p-5 sm:p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-yellow border-3 border-ink shadow-[0_3px_0_#17123A] flex items-center justify-center shrink-0">
            <Code2 className="w-6 h-6 text-ink" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-ink leading-tight">
              Coding Arena
            </h1>
            <p className="text-xs sm:text-sm font-bold text-muted">
              Practice {totalProblems} curated Python &amp; JavaScript challenges right in your browser
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-violet text-white border-3 border-ink shadow-[0_3px_0_#17123A] text-sm font-extrabold">
            <CheckCircle2 className="w-4 h-4 text-yellow" />
            Solved {solvedTotal} / {totalProblems}
          </span>

          {(['Easy', 'Medium', 'Hard']).map((diff) => {
            const stat = difficultyStats[diff];
            return (
              <span
                key={diff}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-ink text-xs font-extrabold ${DIFFICULTY_BADGE[diff]}`}
              >
                <span>{diff}</span>
                <span className="opacity-85">
                  {stat.solved}/{stat.total}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      {/* Main Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Problem Selector */}
        <aside className="lg:col-span-4 tactile-card p-4 space-y-3.5">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search problems or categories..."
              aria-label="Search coding problems"
              className="tactile-input w-full pl-10 pr-3.5 py-2.5 text-sm font-bold text-ink placeholder:text-muted/70 focus:outline-none"
            />
          </div>

          {/* Difficulty Filter */}
          <div className="flex flex-wrap gap-1.5">
            {CODING_DIFFICULTIES.map((diff) => {
              const active = difficultyFilter === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setDifficultyFilter(diff)}
                  className={`px-3 py-1 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer transition-colors ${
                    active
                      ? 'bg-ink text-white'
                      : 'bg-surface text-ink hover:bg-sky/40'
                  }`}
                >
                  {diff}
                </button>
              );
            })}
          </div>

          {/* Status Filter */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {STATUS_FILTERS.map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-xl border-2 border-ink text-xs font-extrabold cursor-pointer transition-colors ${
                      active
                        ? 'bg-yellow text-ink'
                        : 'bg-surface text-muted hover:text-ink'
                    }`}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
            <span className="text-xs font-extrabold text-muted">
              {filteredProblems.length} shown
            </span>
          </div>

          {/* Scrollable Problem List */}
          <div className="max-h-[540px] lg:max-h-[680px] overflow-y-auto pr-1 space-y-2">
            {filteredProblems.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-ink/30 p-6 text-center text-sm font-bold text-muted">
                No problems match your filters.
              </div>
            ) : (
              filteredProblems.map((prob) => {
                const isActive = selectedProblem?.id === prob.id;
                const isSolved = solvedSet.has(prob.id);
                const num = problemIndexMap.get(prob.id);

                return (
                  <button
                    key={prob.id}
                    type="button"
                    onClick={() => handleSelectProblem(prob.id)}
                    className={`w-full text-left rounded-2xl border-2 border-ink p-3 transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isActive
                        ? 'bg-sky shadow-[0_3px_0_#17123A]'
                        : 'bg-surface hover:bg-yellow/20'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-extrabold text-muted shrink-0">
                          #{num}
                        </span>
                        <span className="text-sm font-extrabold text-ink truncate">
                          {prob.title}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-lg border border-ink text-[10px] font-extrabold ${
                            DIFFICULTY_BADGE[prob.difficulty] || 'bg-sky text-ink'
                          }`}
                        >
                          {prob.difficulty}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-ink/5 border border-ink/20 text-[10px] font-bold text-muted">
                          {prob.category}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSolved && (
                        <CheckCircle2
                          className="w-5 h-5 text-green fill-green/15"
                          aria-label="Solved"
                        />
                      )}
                      <ChevronRight
                        className={`w-4 h-4 ${isActive ? 'text-ink' : 'text-muted/60'}`}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Workspace */}
        <section className="lg:col-span-8 space-y-4">
          {selectedProblem && (
            <>
              {/* Problem Statement Card */}
              <div className="tactile-card p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-xl bg-ink text-white text-xs font-extrabold">
                        #{problemIndexMap.get(selectedProblem.id)}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-xl border-2 border-ink text-xs font-extrabold ${
                          DIFFICULTY_BADGE[selectedProblem.difficulty] || 'bg-sky text-ink'
                        }`}
                      >
                        {selectedProblem.difficulty}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-xl bg-sky border-2 border-ink text-xs font-extrabold text-ink">
                        {selectedProblem.category}
                      </span>
                      {isSelectedSolved && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-green/20 border-2 border-ink text-xs font-extrabold text-ink">
                          <CheckCircle2 className="w-3.5 h-3.5 text-green" />
                          Solved
                        </span>
                      )}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-ink">
                      {selectedProblem.title}
                    </h2>
                  </div>

                  <code className="px-3 py-1 rounded-xl bg-ink/5 border-2 border-ink/20 text-xs font-mono font-bold text-ink">
                    fn: {selectedProblem.fnName}(...)
                  </code>
                </div>

                <p className="text-sm sm:text-base font-medium text-ink leading-relaxed">
                  {selectedProblem.prompt}
                </p>

                {Array.isArray(selectedProblem.examples) && selectedProblem.examples.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {selectedProblem.examples.map((ex, idx) => (
                      <div
                        key={idx}
                        className="rounded-2xl bg-sky/25 border-2 border-ink p-3 space-y-1 text-xs"
                      >
                        <div className="font-extrabold text-muted uppercase tracking-wide">
                          Example {idx + 1}
                        </div>
                        <div className="font-mono text-ink">
                          <span className="font-extrabold">Input:</span> {ex.input}
                        </div>
                        <div className="font-mono text-ink">
                          <span className="font-extrabold">Output:</span> {ex.output}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Editor & Action Card */}
              <div className="tactile-card p-4 sm:p-5 space-y-3.5">
                {/* Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Language Toggle */}
                  <div className="inline-flex rounded-2xl border-3 border-ink bg-ink/5 p-1 gap-1">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => handleSwitchLanguage('python')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                        codeLanguage === 'python'
                          ? 'bg-yellow text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                          : 'text-muted hover:text-ink border-2 border-transparent'
                      }`}
                    >
                      Python (Pyodide)
                    </button>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => handleSwitchLanguage('javascript')}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                        codeLanguage === 'javascript'
                          ? 'bg-yellow text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                          : 'text-muted hover:text-ink border-2 border-transparent'
                      }`}
                    >
                      JavaScript (Worker)
                    </button>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={running}
                      onClick={handleResetStarter}
                      className="tactile-btn bg-surface text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>

                    <button
                      type="button"
                      disabled={running}
                      onClick={handleRunTests}
                      className="bg-green text-ink tactile-btn px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {running ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Play className="w-4 h-4 fill-ink" />
                      )}
                      {running ? 'Running...' : 'Run Tests (4s limit)'}
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleTutor}
                      className={`tactile-btn px-4 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                        tutorOpen ? 'bg-violet text-white' : 'bg-yellow text-ink'
                      }`}
                    >
                      <HelpCircle className="w-4 h-4" />
                      Ask Tutor
                    </button>
                  </div>
                </div>

                {/* Browser Sandbox Notice */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sky/35 border-2 border-ink px-3.5 py-2 text-xs font-bold text-ink">
                  <span className="inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 shrink-0 text-violet" />
                    Runs locally in your browser Web Worker (4s time limit). Server never runs your code.
                  </span>
                  <span className="text-[11px] font-extrabold text-muted">
                    Tab inserts {codeLanguage === 'python' ? '4' : '2'} spaces
                  </span>
                </div>

                {/* Code Editor */}
                <textarea
                  value={currentCode}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  onKeyDown={handleEditorKeyDown}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  rows={12}
                  aria-label="Code editor"
                  className="w-full rounded-2xl border-3 border-ink bg-ink text-yellow font-mono text-xs sm:text-sm p-4 leading-relaxed focus:outline-none focus:ring-2 focus:ring-yellow resize-y shadow-[0_4px_0_#17123A]"
                />

                {/* Running Status Banner */}
                {running && (
                  <div className="flex items-center gap-2.5 rounded-2xl bg-yellow/30 border-2 border-ink px-4 py-3 text-xs sm:text-sm font-extrabold text-ink">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      {workerStatus === 'loading-pyodide'
                        ? 'Loading Pyodide runtime...'
                        : 'Running tests in browser Worker...'}
                    </span>
                  </div>
                )}

                {saveError && (
                  <div className="rounded-2xl bg-pink/20 border-2 border-ink px-4 py-2.5 text-xs font-bold text-ink">
                    {saveError}
                  </div>
                )}
              </div>

              {/* Ask Tutor Hint Drawer */}
              {tutorOpen && (
                <div className="tactile-card bg-surface p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-violet text-white border-2 border-ink flex items-center justify-center">
                        <Sparkles className="w-4 h-4 text-yellow" />
                      </div>
                      <div>
                        <h3 className="text-base font-extrabold text-ink">
                          Coding Tutor Hints
                        </h3>
                        <p className="text-xs font-bold text-muted">
                          Choose how much help you want without spoiling the fun
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {HINT_LEVELS.map((item) => {
                        const active = hintLevel === item.level;
                        return (
                          <button
                            key={item.level}
                            type="button"
                            disabled={hintLoading}
                            onClick={() => requestHint(item.level)}
                            className={`tactile-btn px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                              active ? 'bg-violet text-white' : 'bg-surface text-ink'
                            }`}
                            title={item.desc}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {!sarvamConfigured && (
                    <div className="rounded-xl bg-yellow/25 border-2 border-ink px-3 py-2 text-xs font-bold text-ink">
                      Demo Hint Mode active — configure Sarvam API key for personalized code analysis.
                    </div>
                  )}

                  {hintLoading ? (
                    <div className="flex items-center gap-2 rounded-2xl bg-sky/25 border-2 border-ink p-4 text-xs sm:text-sm font-extrabold text-ink">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Thinking through your {codeLanguage} code...
                    </div>
                  ) : hintError ? (
                    <div className="rounded-2xl bg-pink/20 border-2 border-ink p-4 text-xs sm:text-sm font-bold text-ink">
                      {hintError}
                    </div>
                  ) : hintResult?.hint ? (
                    <div className="rounded-2xl bg-sky/20 border-2 border-ink p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-yellow border border-ink text-[11px] font-extrabold text-ink">
                          Level {hintResult.level}: {hintResult.label}
                        </span>
                        {hintResult.isDemo && (
                          <span className="text-[11px] font-bold text-muted">Demo</span>
                        )}
                      </div>
                      <MarkdownText text={hintResult.hint} className="text-sm text-ink" />
                    </div>
                  ) : null}
                </div>
              )}

              {/* Test Results Card */}
              {runResult && (
                <div className="tactile-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {runResult.allPassed ? (
                        <CheckCircle2 className="w-6 h-6 text-green shrink-0" />
                      ) : (
                        <XCircle className="w-6 h-6 text-pink shrink-0" />
                      )}
                      <div>
                        <h3 className="text-lg font-extrabold text-ink">Test Results</h3>
                        {typeof runResult.elapsedMs === 'number' && runResult.elapsedMs > 0 && (
                          <p className="text-xs font-bold text-muted">
                            Completed in {runResult.elapsedMs} ms
                          </p>
                        )}
                      </div>
                    </div>

                    <span
                      className={`px-3.5 py-1.5 rounded-xl border-2 border-ink text-xs sm:text-sm font-extrabold ${
                        runResult.timedOut
                          ? 'bg-pink text-white'
                          : runResult.allPassed
                            ? 'bg-green text-ink'
                            : 'bg-yellow text-ink'
                      }`}
                    >
                      {runResult.timedOut
                        ? 'Time Limit Exceeded'
                        : `${runResult.passedCount}/${runResult.totalCount} Passed`}
                    </span>
                  </div>

                  {runResult.error && (
                    <div className="rounded-2xl bg-pink/15 border-2 border-ink p-3.5 font-mono text-xs font-bold text-ink whitespace-pre-wrap">
                      {runResult.error}
                    </div>
                  )}

                  {Array.isArray(runResult.results) && runResult.results.length > 0 && (
                    <div className="space-y-2.5">
                      {runResult.results.map((tc, idx) => (
                        <div
                          key={tc.index ?? idx}
                          className={`rounded-2xl border-2 border-ink p-3.5 space-y-2 ${
                            tc.passed ? 'bg-green/15' : 'bg-pink/15'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-ink">
                              Test Case #{(tc.index ?? idx) + 1}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border border-ink text-[11px] font-extrabold ${
                                tc.passed ? 'bg-green text-ink' : 'bg-pink text-white'
                              }`}
                            >
                              {tc.passed ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3" /> Passed
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3" /> Failed
                                </>
                              )}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
                            <div className="rounded-xl bg-surface border border-ink/25 p-2 overflow-x-auto">
                              <div className="text-[10px] font-sans font-extrabold text-muted uppercase">
                                Input
                              </div>
                              <div className="text-ink font-bold">
                                {formatArgs(tc.args)}
                              </div>
                            </div>

                            <div className="rounded-xl bg-surface border border-ink/25 p-2 overflow-x-auto">
                              <div className="text-[10px] font-sans font-extrabold text-muted uppercase">
                                Expected
                              </div>
                              <div className="text-ink font-bold">
                                {formatValue(tc.expected)}
                              </div>
                            </div>

                            <div className="rounded-xl bg-surface border border-ink/25 p-2 overflow-x-auto">
                              <div className="text-[10px] font-sans font-extrabold text-muted uppercase">
                                {tc.error ? 'Error' : 'Actual'}
                              </div>
                              <div className="text-ink font-bold">
                                {tc.error ? tc.error : formatValue(tc.actual)}
                              </div>
                            </div>
                          </div>

                          {Array.isArray(tc.logs) && tc.logs.length > 0 && (
                            <div className="rounded-xl bg-ink text-sky border border-ink p-2.5 font-mono text-xs space-y-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-sans font-extrabold uppercase text-yellow">
                                <Terminal className="w-3 h-3" />
                                Console Logs
                              </div>
                              {tc.logs.map((line, lineIdx) => (
                                <div key={lineIdx} className="whitespace-pre-wrap break-all">
                                  {line}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
