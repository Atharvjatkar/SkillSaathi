import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  MessageCircleQuestion,
  Send,
  RotateCcw,
  Sparkles,
  AlertCircle,
} from 'lucide-react';

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function normalizeObjectiveText(item) {
  if (!item) return '';
  if (typeof item === 'string') return item;
  return item.objective || item.title || item.text || String(item);
}

function normalizeResults(rawRes, fallbackObjectives, fallbackTranscript) {
  const transcript =
    rawRes?.transcript ??
    rawRes?.transcriptText ??
    rawRes?.text ??
    fallbackTranscript ??
    '';

  const rawList = Array.isArray(rawRes?.objectives)
    ? rawRes.objectives
    : Array.isArray(rawRes?.objectiveResults)
      ? rawRes.objectiveResults
      : Array.isArray(rawRes?.results)
        ? rawRes.results
        : [];

  const targetCount = Math.max(rawList.length, Math.min(fallbackObjectives.length, 3));
  const objectives = [];

  for (let i = 0; i < targetCount && i < 3; i += 1) {
    const entry = rawList[i];
    const fallbackLabel = fallbackObjectives[i] || `Objective ${i + 1}`;
    if (entry && typeof entry === 'object') {
      objectives.push({
        objective: normalizeObjectiveText(entry) || fallbackLabel,
        covered: Boolean(entry.covered),
        misconception: typeof entry.misconception === 'string' ? entry.misconception.trim() : '',
      });
    } else {
      objectives.push({
        objective: fallbackLabel,
        covered: false,
        misconception: '',
      });
    }
  }

  const followUpQuestion =
    rawRes?.followUpQuestion ||
    rawRes?.followUp ||
    rawRes?.question ||
    '';

  return {
    transcript,
    objectives,
    followUpQuestion,
    isDemo: Boolean(rawRes?.isDemo),
  };
}

export default function TeachBackPanel({
  courseId,
  lessonId,
  objectives = [],
  language = 'en',
  sarvamConfigured = false,
  onSubmitTeachBack,
  onAskFollowUp,
}) {
  const [micState, setMicState] = useState('idle'); // idle | listening | processing | done
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [transcriptInput, setTranscriptInput] = useState('');
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const textareaRef = useRef(null);
  const sessionRef = useRef(0);

  const normalizedObjectives = useMemo(
    () => (Array.isArray(objectives) ? objectives.map(normalizeObjectiveText).filter(Boolean).slice(0, 3) : []),
    [objectives]
  );

  function cleanupMedia() {
    clearInterval(timerRef.current);
    timerRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    chunksRef.current = [];
  }

  useEffect(() => {
    sessionRef.current += 1;
    cleanupMedia();
    setMicState('idle');
    setRecordSeconds(0);
    setTranscriptInput('');
    setResult(null);
    setNotice('');
    setError('');
  }, [courseId, lessonId]);

  useEffect(() => {
    return () => {
      sessionRef.current += 1;
      cleanupMedia();
    };
  }, []);

  async function submitExplanation({ audioBlob = null, transcriptText = '' }) {
    if (typeof onSubmitTeachBack !== 'function') {
      setError('Teach It Back handler is not connected.');
      setMicState('idle');
      return;
    }

    const activeSession = sessionRef.current;
    setMicState('processing');
    setError('');
    setNotice('');

    try {
      const res = await onSubmitTeachBack({
        courseId,
        lessonId,
        audioBlob,
        transcriptText: transcriptText.trim(),
        language,
      });
      if (sessionRef.current !== activeSession) return;

      const normalized = normalizeResults(res, normalizedObjectives, transcriptText.trim());
      setResult(normalized);
      if (normalized.transcript) {
        setTranscriptInput(normalized.transcript);
      }
      setMicState('done');
    } catch (err) {
      if (sessionRef.current !== activeSession) return;
      setError(err?.message || 'Could not evaluate your explanation. Please try again.');
      setMicState('idle');
    }
  }

  async function handleMicClick() {
    if (micState === 'processing') return;

    if (micState === 'listening') {
      clearInterval(timerRef.current);
      timerRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (!sarvamConfigured) {
      setNotice(
        'Voice recording uses Sarvam STT and is disabled in Demo Mode. Type your explanation below and click Check Explanation.'
      );
      textareaRef.current?.focus();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setNotice('Microphone recording is unavailable in this browser. Type your explanation below instead.');
      textareaRef.current?.focus();
      return;
    }

    setError('');
    setNotice('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const activeSession = sessionRef.current;
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blobType = recorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: blobType });
        chunksRef.current = [];
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (sessionRef.current !== activeSession) return;
        if (audioBlob.size === 0) {
          setError('No audio was captured. Try speaking closer to the mic or type below.');
          setMicState('idle');
          return;
        }

        submitExplanation({ audioBlob, transcriptText: transcriptInput });
      };

      recorder.onerror = () => {
        cleanupMedia();
        setError('Recording error occurred. You can type your explanation below.');
        setMicState('idle');
      };

      recorder.start();
      setRecordSeconds(0);
      setMicState('listening');
      timerRef.current = setInterval(() => {
        setRecordSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanupMedia();
      setNotice(
        'Microphone permission was denied or unavailable. Type your explanation below to continue!'
      );
      setMicState('idle');
      textareaRef.current?.focus();
    }
  }

  function handleTextSubmit(e) {
    e.preventDefault();
    if (micState === 'listening' || micState === 'processing') return;
    const clean = transcriptInput.trim();
    if (!clean) {
      setError('Please record or type a short explanation first.');
      textareaRef.current?.focus();
      return;
    }
    submitExplanation({ audioBlob: null, transcriptText: clean });
  }

  function handleReset() {
    cleanupMedia();
    setMicState('idle');
    setRecordSeconds(0);
    setResult(null);
    setError('');
    setNotice('');
  }

  const stateBadge =
    micState === 'listening'
      ? { label: `Listening ${formatDuration(recordSeconds)}`, cls: 'bg-pink text-white' }
      : micState === 'processing'
        ? { label: 'Processing', cls: 'bg-yellow text-ink' }
        : micState === 'done'
          ? { label: 'Done', cls: 'bg-green text-ink' }
          : { label: 'Ready', cls: 'bg-sky text-ink' };

  return (
    <section
      className="tactile-card bg-surface p-5 sm:p-6 space-y-5"
      aria-labelledby="teach-back-heading"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 id="teach-back-heading" className="text-xl font-extrabold text-ink">
              Teach It Back
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full border-2 border-ink text-[11px] font-extrabold ${stateBadge.cls}`}
            >
              {stateBadge.label}
            </span>
            {result?.isDemo && (
              <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold text-ink">
                Demo Mode
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-muted">
            Explain what you just learned in your own words — teaching is the fastest way to spot gaps.
          </p>
        </div>

        {result && (
          <button
            type="button"
            onClick={handleReset}
            className="tactile-btn bg-surface hover:bg-sky/30 text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Try Again
          </button>
        )}
      </div>

      {/* Lesson Objectives Checklist Preview */}
      {normalizedObjectives.length > 0 && !result && (
        <div className="rounded-2xl border-2 border-ink bg-[#F6F7FC] p-3.5 space-y-2">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
            Try to cover these {normalizedObjectives.length} objectives:
          </p>
          <ul className="space-y-1.5">
            {normalizedObjectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs font-bold text-ink">
                <span className="w-5 h-5 rounded-full bg-yellow border-2 border-ink flex items-center justify-center text-[10px] font-extrabold shrink-0">
                  {idx + 1}
                </span>
                <span className="pt-0.5">{obj}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Voice Mic + Text Explanation Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-4">
        <div className="flex sm:flex-col items-center gap-3 sm:w-32 shrink-0">
          <button
            type="button"
            onClick={handleMicClick}
            disabled={micState === 'processing'}
            aria-label={
              micState === 'listening'
                ? 'Stop recording explanation'
                : 'Record explanation with microphone'
            }
            className={`tactile-circle w-16 h-16 bg-pink text-white flex items-center justify-center cursor-pointer shrink-0 ${
              micState === 'listening' ? 'mic-listening' : ''
            }`}
          >
            {micState === 'listening' ? (
              <Square className="w-6 h-6 fill-current" />
            ) : micState === 'processing' ? (
              <Loader2 className="w-7 h-7 animate-spin" />
            ) : (
              <Mic className="w-7 h-7" />
            )}
          </button>
          <span className="text-xs font-extrabold text-center text-ink leading-tight">
            {micState === 'listening'
              ? `Listening (${formatDuration(recordSeconds)}) — tap to finish`
              : micState === 'processing'
                ? 'Checking your explanation...'
                : sarvamConfigured
                  ? 'Tap mic to explain aloud'
                  : 'Demo Mode: type below'}
          </span>
        </div>

        <form onSubmit={handleTextSubmit} className="flex-1 space-y-2.5">
          <label
            htmlFor={`teach-back-text-${lessonId || 'active'}`}
            className="block text-[11px] font-extrabold uppercase tracking-wider text-muted"
          >
            {sarvamConfigured
              ? 'Or type / edit your explanation'
              : 'Type your explanation (Demo Mode / no mic)'}
          </label>
          <textarea
            ref={textareaRef}
            id={`teach-back-text-${lessonId || 'active'}`}
            rows={3}
            value={transcriptInput}
            onChange={(e) => setTranscriptInput(e.target.value)}
            disabled={micState === 'listening' || micState === 'processing'}
            placeholder="In my own words, this concept works by..."
            className="tactile-input w-full px-3.5 py-2.5 text-sm font-semibold text-ink resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted">
              {micState === 'listening'
                ? 'Finish recording to transcribe & evaluate automatically.'
                : 'Your explanation is checked against all 3 lesson objectives.'}
            </span>
            <button
              type="submit"
              disabled={
                micState === 'listening' ||
                micState === 'processing' ||
                !transcriptInput.trim()
              }
              className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {micState === 'processing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Check Explanation</span>
            </button>
          </div>
        </form>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl bg-sky/40 border-2 border-ink px-3.5 py-2.5 text-xs font-bold text-ink">
          <Sparkles className="w-4 h-4 shrink-0 text-violet" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-pink/20 border-2 border-ink px-3.5 py-2.5 text-xs font-bold text-ink">
          <AlertCircle className="w-4 h-4 shrink-0 text-ink" />
          <span>{error}</span>
        </div>
      )}

      {/* Results Section */}
      {result && (
        <div className="space-y-4 pt-2 border-t-3 border-ink/15">
          {/* Transcribed Text */}
          <div className="rounded-2xl border-3 border-ink bg-[#F6F7FC] p-4 space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
              What you explained
            </p>
            <p className="text-sm font-bold text-ink leading-relaxed whitespace-pre-wrap">
              {result.transcript || 'No transcript text returned.'}
            </p>
          </div>

          {/* 3 Lesson Objectives Evaluation */}
          {result.objectives.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                Objective Check
              </p>
              <div className="space-y-2.5">
                {result.objectives.map((item, idx) => {
                  const hasMisconception = Boolean(item.misconception);
                  const isSuccess = item.covered && !hasMisconception;
                  const cardTone = isSuccess
                    ? 'bg-green/18'
                    : hasMisconception
                      ? 'bg-pink/15'
                      : 'bg-yellow/25';
                  const badgeTone = isSuccess
                    ? 'bg-green text-ink'
                    : hasMisconception
                      ? 'bg-pink text-white'
                      : 'bg-yellow text-ink';

                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border-3 border-ink p-3.5 space-y-1.5 ${cardTone}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          {isSuccess ? (
                            <CheckCircle2 className="w-5 h-5 text-ink shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-5 h-5 text-ink shrink-0 mt-0.5" />
                          )}
                          <p className="text-sm font-extrabold text-ink">{item.objective}</p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full border-2 border-ink text-[11px] font-extrabold shrink-0 ${badgeTone}`}
                        >
                          {isSuccess ? 'Covered' : hasMisconception ? 'Misconception' : 'Gap'}
                        </span>
                      </div>

                      {hasMisconception ? (
                        <p className="text-xs font-bold text-ink pl-7 leading-relaxed">
                          {item.misconception}
                        </p>
                      ) : !item.covered ? (
                        <p className="text-xs font-bold text-muted pl-7 leading-relaxed">
                          You didn&apos;t mention this part yet — try adding a sentence about it.
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Follow-up Question Card */}
          {result.followUpQuestion && (
            <div className="rounded-2xl border-3 border-ink bg-violet/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-violet border-2 border-ink flex items-center justify-center text-white shrink-0">
                  <MessageCircleQuestion className="w-5 h-5" />
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-violet">
                    Next Thinking Prompt
                  </p>
                  <p className="text-sm font-bold text-ink leading-snug">
                    {result.followUpQuestion}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onAskFollowUp?.(result.followUpQuestion)}
                className="tactile-btn bg-violet text-white px-4 py-2 text-xs font-extrabold cursor-pointer shrink-0"
              >
                Ask Tutor about this
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
