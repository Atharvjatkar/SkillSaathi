import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  Lightbulb,
  Compass,
  CheckCircle2,
  Lock,
  Loader2,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';

const HINT_LEVELS = [
  {
    level: 1,
    defaultLabel: 'Nudge',
    buttonText: 'Refresh Nudge',
    accentBg: 'bg-sky/35',
    badgeBg: 'bg-sky',
    Icon: Lightbulb,
  },
  {
    level: 2,
    defaultLabel: 'Approach',
    buttonText: 'Show Approach',
    accentBg: 'bg-yellow/25',
    badgeBg: 'bg-yellow',
    Icon: Compass,
  },
  {
    level: 3,
    defaultLabel: 'Solution',
    buttonText: 'Show Solution',
    accentBg: 'bg-green/20',
    badgeBg: 'bg-green',
    Icon: CheckCircle2,
  },
];

function formatProblemPreview(problem) {
  if (!problem) return 'No problem context provided.';
  if (typeof problem === 'string') return problem;
  return (
    problem.prompt ||
    problem.question ||
    problem.title ||
    problem.description ||
    JSON.stringify(problem)
  );
}

export default function AskTutorModal({
  open,
  onClose,
  courseId,
  lessonId,
  kind = 'exercise',
  problem,
  learnerAnswer,
  errorText,
  revealAnswerAllowed = true,
  language = 'en',
  onFetchHint,
}) {
  const [hintsByLevel, setHintsByLevel] = useState({});
  const [loadingLevel, setLoadingLevel] = useState(null);
  const [errorByLevel, setErrorByLevel] = useState({});
  const sessionRef = useRef(0);

  const solutionLocked = !revealAnswerAllowed && kind === 'quiz';
  const hasLearnerAnswer =
    learnerAnswer !== undefined &&
    learnerAnswer !== null &&
    String(learnerAnswer).trim() !== '';
  const hasErrorText =
    errorText !== undefined && errorText !== null && String(errorText).trim() !== '';

  const fetchLevel = useCallback(
    async (level) => {
      if (typeof onFetchHint !== 'function') {
        setErrorByLevel((prev) => ({
          ...prev,
          [level]: 'Hint service is not connected.',
        }));
        return;
      }

      const activeSession = sessionRef.current;
      setLoadingLevel(level);
      setErrorByLevel((prev) => {
        const next = { ...prev };
        delete next[level];
        return next;
      });

      try {
        const res = await onFetchHint({
          courseId,
          lessonId,
          kind,
          problem,
          learnerAnswer,
          errorText,
          level,
          revealAnswerAllowed,
          language,
        });

        if (sessionRef.current !== activeSession) return;

        setHintsByLevel((prev) => ({
          ...prev,
          [level]: {
            hint: res?.hint || '',
            level: res?.level ?? level,
            label:
              res?.label ||
              HINT_LEVELS.find((item) => item.level === level)?.defaultLabel ||
              `Level ${level}`,
            isDemo: Boolean(res?.isDemo),
          },
        }));
      } catch (err) {
        if (sessionRef.current !== activeSession) return;
        setErrorByLevel((prev) => ({
          ...prev,
          [level]: err?.message || 'Could not fetch tutor hint. Please try again.',
        }));
      } finally {
        if (sessionRef.current === activeSession) {
          setLoadingLevel((prev) => (prev === level ? null : prev));
        }
      }
    },
    [
      courseId,
      lessonId,
      kind,
      problem,
      learnerAnswer,
      errorText,
      revealAnswerAllowed,
      language,
      onFetchHint,
    ]
  );

  useEffect(() => {
    sessionRef.current += 1;
    if (!open) {
      setHintsByLevel({});
      setErrorByLevel({});
      setLoadingLevel(null);
      return;
    }

    setHintsByLevel({});
    setErrorByLevel({});
    fetchLevel(1);
  }, [open, courseId, lessonId, kind, problem, fetchLevel]);

  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(e) {
      if (e.key === 'Escape') onClose?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isAnyDemo = Object.values(hintsByLevel).some((item) => item?.isDemo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-tutor-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="tactile-card-lg bg-surface p-6 max-w-xl w-full my-auto space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-violet border-3 border-ink flex items-center justify-center text-white shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="ask-tutor-modal-title"
                  className="text-xl font-extrabold text-ink leading-tight"
                >
                  Ask Tutor
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-yellow border-2 border-ink text-[11px] font-extrabold uppercase tracking-wide text-ink">
                  {kind === 'quiz' ? 'Quiz Hint' : 'Practice Hint'}
                </span>
                {isAnyDemo && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold text-ink">
                    Demo Mode
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-muted mt-0.5">
                Step-by-step guidance without spoiling the aha moment.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ask Tutor modal"
            className="tactile-btn bg-surface hover:bg-sky/30 text-ink p-2 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Problem preview + learner context pills */}
        <div className="rounded-2xl border-3 border-ink bg-[#F6F7FC] p-4 space-y-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted mb-1">
              Problem Preview
            </p>
            <p className="text-sm font-bold text-ink leading-relaxed whitespace-pre-wrap">
              {formatProblemPreview(problem)}
            </p>
          </div>

          {(hasLearnerAnswer || hasErrorText) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {hasLearnerAnswer && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-yellow/35 border-2 border-ink text-xs font-bold text-ink">
                  <span className="uppercase text-[10px] font-extrabold text-muted">
                    Your Answer:
                  </span>
                  <span className="font-mono break-all">{String(learnerAnswer)}</span>
                </span>
              )}
              {hasErrorText && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-pink/20 border-2 border-ink text-xs font-bold text-ink">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-ink" />
                  <span>{String(errorText)}</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Progressive Hint Levels */}
        <div className="space-y-3">
          {HINT_LEVELS.map(({ level, defaultLabel, buttonText, accentBg, badgeBg, Icon }) => {
            const data = hintsByLevel[level];
            const isLoading = loadingLevel === level;
            const errMsg = errorByLevel[level];
            const isLocked = level === 3 && solutionLocked;
            const canReveal = level === 1 || Boolean(data) || Boolean(errMsg) || isLoading;

            return (
              <div
                key={level}
                className={`rounded-2xl border-3 border-ink p-4 transition-colors ${
                  data ? accentBg : 'bg-surface'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border-2 border-ink text-xs font-extrabold text-ink ${badgeBg}`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      Level {level}: {data?.label || defaultLabel}
                    </span>
                  </div>

                  {level > 1 && !data && !isLoading && !isLocked && (
                    <button
                      type="button"
                      onClick={() => fetchLevel(level)}
                      disabled={loadingLevel !== null}
                      className={`tactile-btn px-3.5 py-1.5 text-xs font-extrabold text-ink cursor-pointer ${
                        level === 2 ? 'bg-yellow' : 'bg-green'
                      }`}
                    >
                      {buttonText}
                    </button>
                  )}

                  {isLocked && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-ink/10 border-2 border-ink text-[11px] font-extrabold text-ink">
                      <Lock className="w-3.5 h-3.5" />
                      Locked
                    </span>
                  )}
                </div>

                {/* Body */}
                <div className="mt-2.5">
                  {isLocked ? (
                    <div className="flex items-center gap-2 text-xs font-bold text-muted bg-[#F6F7FC] border-2 border-ink/30 rounded-xl px-3 py-2.5">
                      <Lock className="w-4 h-4 shrink-0 text-ink" />
                      <span>Submit your answer first to unlock the solution.</span>
                    </div>
                  ) : isLoading ? (
                    <div className="flex items-center gap-2 text-sm font-bold text-muted py-1">
                      <Loader2 className="w-4 h-4 animate-spin text-violet" />
                      <span>Thinking of a helpful {defaultLabel.toLowerCase()}...</span>
                    </div>
                  ) : errMsg ? (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-pink/15 border-2 border-ink px-3 py-2 text-xs font-bold text-ink">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        {errMsg}
                      </span>
                      <button
                        type="button"
                        onClick={() => fetchLevel(level)}
                        className="tactile-btn bg-surface px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Retry
                      </button>
                    </div>
                  ) : data ? (
                    <p className="text-sm font-semibold text-ink leading-relaxed whitespace-pre-wrap">
                      {data.hint}
                    </p>
                  ) : !canReveal ? (
                    <p className="text-xs font-semibold text-muted">
                      {level === 2
                        ? 'Need more structure? Click "Show Approach" for the strategy.'
                        : 'Still stuck? Click "Show Solution" to walk through the full answer.'}
                    </p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="tactile-btn bg-violet text-white px-5 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
