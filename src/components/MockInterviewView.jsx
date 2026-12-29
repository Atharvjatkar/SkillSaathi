import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Loader2,
  Volume2,
  VolumeX,
  Video,
  VideoOff,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  RotateCcw,
  Trophy,
  Lightbulb,
  Clock,
  ShieldCheck,
  Briefcase,
  ChevronRight,
  X,
} from 'lucide-react';
import { api, createAudioFromBase64 } from '../api/client.js';

const QUICK_TOPICS = ['Python', 'SQL', 'System Design', 'React', 'Data Analytics'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];
const QUESTION_COUNTS = [3, 4, 5];
const MAX_RECORD_SECONDS = 60;

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function toStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        return String(item.text || item.point || item.label || '').trim();
      }
      return '';
    })
    .filter(Boolean);
}

function getQuestionText(q, idx) {
  if (!q) return `Question ${idx + 1}`;
  if (typeof q === 'string') return q;
  return q.question || q.prompt || q.text || `Question ${idx + 1}`;
}

function getFocusArea(q) {
  if (!q || typeof q !== 'object') return 'Core Concepts';
  return q.focusArea || q.focus || q.category || 'Core Concepts';
}

function isCompletedInterview(item) {
  if (!item || typeof item !== 'object') return false;
  return (
    item.status === 'completed' ||
    Boolean(item.completedAt) ||
    Boolean(item.feedback) ||
    Boolean(item.evaluation) ||
    typeof item.overallScore === 'number' ||
    typeof item.score === 'number'
  );
}

function getSavedAnswer(interview, idx) {
  const q = interview?.questions?.[idx];
  if (q && (q.answerText || q.answer)) return q.answerText || q.answer;
  if (Array.isArray(interview?.answers)) {
    const found = interview.answers.find(
      (a) => a && Number(a.questionIndex ?? a.index) === idx
    );
    if (found) return found.answerText || found.answer || '';
  }
  return '';
}

function normalizeFeedbackData(interview) {
  if (!interview || typeof interview !== 'object') {
    return {
      overallScore: 0,
      verdict: 'Completed',
      summary: '',
      strengths: [],
      improvements: [],
      breakdown: [],
    };
  }

  const evalObj =
    interview.feedback && typeof interview.feedback === 'object'
      ? interview.feedback
      : interview.evaluation && typeof interview.evaluation === 'object'
        ? interview.evaluation
        : interview;

  const rawScore =
    evalObj.overallScore ?? interview.overallScore ?? evalObj.score ?? interview.score ?? 0;
  const overallScore = Number.isFinite(Number(rawScore))
    ? Math.max(0, Math.min(100, Math.round(Number(rawScore))))
    : 0;

  const verdict =
    evalObj.verdict ||
    interview.verdict ||
    (overallScore >= 80 ? 'Strong Hire' : overallScore >= 60 ? 'Good Progress' : 'Needs Practice');

  const summary = evalObj.summary || interview.summary || '';
  const strengths = toStringArray(evalObj.strengths ?? interview.strengths);
  const improvements = toStringArray(
    evalObj.toImprove ??
      evalObj.improvements ??
      evalObj.areasToImprove ??
      interview.toImprove ??
      interview.improvements
  );

  const rawQuestions = Array.isArray(interview.questions) ? interview.questions : [];
  const rawBreakdown = Array.isArray(evalObj.perQuestion)
    ? evalObj.perQuestion
    : Array.isArray(evalObj.questionBreakdown)
      ? evalObj.questionBreakdown
      : Array.isArray(evalObj.questionFeedback)
        ? evalObj.questionFeedback
        : Array.isArray(evalObj.breakdown)
          ? evalObj.breakdown
          : Array.isArray(interview.questionBreakdown)
            ? interview.questionBreakdown
            : [];

  const totalItems = Math.max(rawQuestions.length, rawBreakdown.length);
  const breakdown = [];

  for (let i = 0; i < totalItems; i += 1) {
    const q = rawQuestions[i] || {};
    const b =
      rawBreakdown.find((entry) => entry && Number(entry.index ?? entry.questionIndex) === i) ||
      rawBreakdown[i] ||
      {};
    const merged = { ...q, ...b };
    const qScoreRaw = merged.score;
    const score = Number.isFinite(Number(qScoreRaw))
      ? Math.max(0, Math.min(100, Math.round(Number(qScoreRaw))))
      : null;

    breakdown.push({
      index: i,
      question: getQuestionText(merged, i),
      focusArea: getFocusArea(merged),
      answerText: merged.answerText || merged.answer || getSavedAnswer(interview, i),
      score,
      feedback: merged.feedback || merged.comment || '',
      betterAnswerTip:
        merged.betterAnswerTip ||
        merged.betterAnswer ||
        merged.idealAnswer ||
        merged.tip ||
        '',
    });
  }

  return {
    overallScore,
    verdict,
    summary,
    strengths,
    improvements,
    breakdown,
  };
}

function getScoreBadgeClasses(score) {
  if (score >= 75) return 'bg-green text-ink';
  if (score >= 50) return 'bg-yellow text-ink';
  return 'bg-pink text-white';
}

function formatDateLabel(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function MockInterviewView({
  course = null,
  mockInterviews = [],
  language = 'en-IN',
  sarvamConfigured = false,
  onStateUpdated,
}) {
  // Setup state
  const [topic, setTopic] = useState(course?.skill || '');
  const [topicTouched, setTopicTouched] = useState(false);
  const [level, setLevel] = useState('Intermediate');
  const [count, setCount] = useState(3);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');

  // Active & feedback interview state
  const [activeInterview, setActiveInterview] = useState(null);
  const [viewingInterview, setViewingInterview] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answerText, setAnswerText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  // Local-only camera preview state
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const cameraStreamRef = useRef(null);
  const videoRef = useRef(null);

  // Bulbul TTS state
  const [autoRead, setAutoRead] = useState(Boolean(sarvamConfigured));
  const [ttsState, setTtsState] = useState('idle'); // idle | loading | playing
  const [ttsNotice, setTtsNotice] = useState('');
  const ttsAudioRef = useRef(null);
  const ttsUrlRef = useRef(null);
  const ttsReqIdRef = useRef(0);

  // Saaras STT state
  const [micState, setMicState] = useState('idle'); // idle | listening | transcribing
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micNotice, setMicNotice] = useState('');
  const mediaRecorderRef = useRef(null);
  const micStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const micTimerRef = useRef(null);
  const micSessionRef = useRef(0);
  const textareaRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopCamera();
      stopTts();
      stopMic(true);
    };
  }, []);

  // Pre-fill topic from active course unless user has manually edited it
  useEffect(() => {
    if (!topicTouched && course?.skill) {
      setTopic(course.skill);
    }
  }, [course?.id, course?.skill, topicTouched]);

  // Attach local camera stream whenever the <video> node mounts or stream updates
  useEffect(() => {
    const videoEl = videoRef.current;
    if (cameraEnabled && cameraStreamRef.current && videoEl) {
      if (videoEl.srcObject !== cameraStreamRef.current) {
        videoEl.srcObject = cameraStreamRef.current;
      }
      videoEl.play().catch(() => {});
    } else if (videoEl) {
      videoEl.srcObject = null;
    }
  }, [cameraEnabled, activeInterview?.id, viewingInterview?.id]);

  function stopCamera() {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (mountedRef.current) {
      setCameraEnabled(false);
    }
  }

  async function handleToggleCamera() {
    if (cameraLoading) return;
    if (cameraEnabled) {
      stopCamera();
      setCameraError('');
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setCameraError(
        'Camera preview is not supported in this browser. You can still take the interview normally.'
      );
      return;
    }

    setCameraLoading(true);
    setCameraError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setCameraEnabled(true);
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError';
      setCameraError(
        denied
          ? 'Camera access was denied. No worries — the interview works great without video!'
          : 'No webcam detected or camera is in use elsewhere. You can continue without camera.'
      );
      setCameraEnabled(false);
    } finally {
      if (mountedRef.current) setCameraLoading(false);
    }
  }

  function stopTts() {
    ttsReqIdRef.current += 1;
    if (ttsAudioRef.current) {
      try {
        ttsAudioRef.current.onended = null;
        ttsAudioRef.current.onerror = null;
        ttsAudioRef.current.pause();
        ttsAudioRef.current.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      ttsAudioRef.current = null;
    }
    if (ttsUrlRef.current) {
      URL.revokeObjectURL(ttsUrlRef.current);
      ttsUrlRef.current = null;
    }
    if (mountedRef.current) {
      setTtsState('idle');
    }
  }

  async function speakQuestion(text) {
    if (!text?.trim()) return;
    if (ttsState === 'playing' || ttsState === 'loading') {
      stopTts();
      return;
    }

    if (!sarvamConfigured) {
      setTtsNotice('Bulbul voice playback is disabled in Demo Mode. Read the question prompt above.');
      return;
    }

    const reqId = ++ttsReqIdRef.current;
    setTtsNotice('');
    setTtsState('loading');

    try {
      const res = await api.synthesizeSpeech({ text, languageCode: language });
      if (!mountedRef.current || reqId !== ttsReqIdRef.current) return;

      if (!res?.audioBase64) {
        setTtsState('idle');
        setTtsNotice('Could not generate question audio right now.');
        return;
      }

      const { audio, url } = createAudioFromBase64(res.audioBase64, res.mimeType || 'audio/wav');
      ttsAudioRef.current = audio;
      ttsUrlRef.current = url;

      audio.onended = () => {
        if (ttsUrlRef.current === url) {
          URL.revokeObjectURL(url);
          ttsUrlRef.current = null;
        }
        if (ttsAudioRef.current === audio) {
          ttsAudioRef.current = null;
        }
        if (mountedRef.current) setTtsState('idle');
      };

      audio.onerror = () => {
        if (mountedRef.current) {
          setTtsState('idle');
          setTtsNotice('Audio playback failed in this browser.');
        }
      };

      setTtsState('playing');
      await audio.play();
    } catch (err) {
      if (!mountedRef.current || reqId !== ttsReqIdRef.current) return;
      setTtsState('idle');
      setTtsNotice(err?.message || 'Voice playback unavailable right now.');
    }
  }

  function stopMic(discard = false) {
    clearInterval(micTimerRef.current);
    micTimerRef.current = null;

    if (discard) {
      micSessionRef.current += 1;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        if (discard) mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (discard) {
      mediaRecorderRef.current = null;
    }

    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }

    if (discard) {
      chunksRef.current = [];
      if (mountedRef.current) {
        setMicState('idle');
        setRecordSeconds(0);
      }
    }
  }

  async function handleMicClick() {
    if (micState === 'transcribing') return;

    if (micState === 'listening') {
      clearInterval(micTimerRef.current);
      micTimerRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (!sarvamConfigured) {
      setMicNotice(
        'Voice recording uses Sarvam Saaras and is disabled in Demo Mode. Type your answer below instead.'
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
      setMicNotice('Microphone recording is unavailable in this browser. Type your answer below.');
      textareaRef.current?.focus();
      return;
    }

    setMicNotice('');
    setSubmitError('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const activeSession = ++micSessionRef.current;
      micStreamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        clearInterval(micTimerRef.current);
        micTimerRef.current = null;
        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((track) => track.stop());
          micStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        const recordedChunks = chunksRef.current;
        chunksRef.current = [];
        const blob = new Blob(recordedChunks, { type: recorder.mimeType || 'audio/webm' });

        if (!mountedRef.current || micSessionRef.current !== activeSession) return;
        setRecordSeconds(0);

        if (blob.size < 400) {
          setMicState('idle');
          setMicNotice('Recording was too short. Tap the mic, speak clearly, then tap again.');
          return;
        }

        setMicState('transcribing');
        try {
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (!mountedRef.current || micSessionRef.current !== activeSession) return;

          const transcript = (stt?.transcript || '').trim();
          if (transcript) {
            setAnswerText((prev) => {
              const trimmedPrev = prev.trim();
              return trimmedPrev ? `${trimmedPrev} ${transcript}` : transcript;
            });
          } else {
            setMicNotice('Could not detect speech. Try speaking closer to the mic or type below.');
          }
          setMicState('idle');
        } catch (err) {
          if (!mountedRef.current || micSessionRef.current !== activeSession) return;
          setMicState('idle');
          setMicNotice(err?.message || 'Could not transcribe audio. You can type your answer below.');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('listening');
      setRecordSeconds(0);

      micTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= MAX_RECORD_SECONDS) {
            clearInterval(micTimerRef.current);
            micTimerRef.current = null;
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
              mediaRecorderRef.current.stop();
            }
            return MAX_RECORD_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      stopMic(true);
      setMicNotice('Microphone access denied. Allow mic permission or type your answer below.');
      textareaRef.current?.focus();
    }
  }

  const questions = Array.isArray(activeInterview?.questions) ? activeInterview.questions : [];
  const currentQuestion = questions[currentIdx] || null;
  const currentQuestionText = currentQuestion ? getQuestionText(currentQuestion, currentIdx) : '';

  // Auto-read new question when enabled
  useEffect(() => {
    if (!activeInterview || viewingInterview || !currentQuestionText) return;
    stopTts();
    if (autoRead) {
      speakQuestion(currentQuestionText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInterview?.id, currentIdx, autoRead]);

  async function handleStartInterview() {
    const cleanTopic = topic.trim() || course?.skill || 'Software Engineering';
    setStarting(true);
    setStartError('');
    try {
      const res = await api.startMockInterview({
        courseId: course?.id || null,
        topic: cleanTopic,
        level,
        count,
        language,
      });
      if (res?.state) onStateUpdated?.(res.state);
      const interview = res?.interview || null;
      if (!interview || !Array.isArray(interview.questions) || interview.questions.length === 0) {
        throw new Error('Could not generate interview questions. Please try again.');
      }
      setViewingInterview(null);
      setActiveInterview(interview);
      setCurrentIdx(0);
      setAnswerText(getSavedAnswer(interview, 0));
      setSubmitError('');
      setMicNotice('');
      setTtsNotice('');
    } catch (err) {
      setStartError(err?.message || 'Failed to start mock interview.');
    } finally {
      setStarting(false);
    }
  }

  async function handleSaveAnswer() {
    if (!activeInterview || submitting || micState !== 'idle') return;
    const cleanAnswer = answerText.trim();
    if (!cleanAnswer) return;

    stopTts();
    setSubmitting(true);
    setSubmitError('');

    try {
      const submitRes = await api.submitInterviewAnswer(activeInterview.id, {
        questionIndex: currentIdx,
        answerText: cleanAnswer,
      });

      const updatedInterview = submitRes?.interview || {
        ...activeInterview,
        questions: questions.map((q, idx) =>
          idx === currentIdx ? { ...q, answerText: cleanAnswer } : q
        ),
      };

      const isFinalQuestion = currentIdx >= questions.length - 1;
      if (!isFinalQuestion) {
        const nextIdx = currentIdx + 1;
        setActiveInterview(updatedInterview);
        setCurrentIdx(nextIdx);
        setAnswerText(getSavedAnswer(updatedInterview, nextIdx));
        setMicNotice('');
        setTtsNotice('');
        return;
      }

      const finishRes = await api.finishMockInterview(activeInterview.id, { language });
      if (finishRes?.state) onStateUpdated?.(finishRes.state);

      stopCamera();
      stopMic(true);
      stopTts();

      setViewingInterview(finishRes?.interview || updatedInterview);
      setActiveInterview(null);
      setAnswerText('');
    } catch (err) {
      setSubmitError(err?.message || 'Could not save your answer. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleExitActiveInterview() {
    stopTts();
    stopMic(true);
    stopCamera();
    setActiveInterview(null);
    setCurrentIdx(0);
    setAnswerText('');
    setSubmitError('');
    setMicNotice('');
    setTtsNotice('');
  }

  function handleStartNewInterview() {
    stopTts();
    stopMic(true);
    setViewingInterview(null);
    setActiveInterview(null);
    setCurrentIdx(0);
    setAnswerText('');
    setSubmitError('');
    setStartError('');
  }

  const topicChips = useMemo(() => {
    const base = [...QUICK_TOPICS];
    if (course?.skill && !base.some((t) => t.toLowerCase() === course.skill.toLowerCase())) {
      base.unshift(course.skill);
    }
    return base;
  }, [course?.skill]);

  const completedHistory = useMemo(
    () =>
      (Array.isArray(mockInterviews) ? mockInterviews : [])
        .filter(isCompletedInterview)
        .slice()
        .sort((a, b) => {
          const da = new Date(b.completedAt || b.createdAt || 0).getTime();
          const db = new Date(a.completedAt || a.createdAt || 0).getTime();
          return da - db;
        }),
    [mockInterviews]
  );

  const feedback = useMemo(
    () => (viewingInterview ? normalizeFeedbackData(viewingInterview) : null),
    [viewingInterview]
  );

  // =========================================================================
  // SCREEN 3: FINAL FEEDBACK
  // =========================================================================
  if (viewingInterview && feedback) {
    return (
      <div className="space-y-6 pb-12">
        <div className="text-center space-y-1">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white">Interview Feedback</h1>
          <p className="text-sm sm:text-base font-semibold text-white/90">
            {viewingInterview.topic || course?.skill || 'Mock Interview'} •{' '}
            {viewingInterview.level || 'Intermediate'}
          </p>
        </div>

        {/* Score Hero Card */}
        <div className="tactile-card-lg bg-surface p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6">
          <div
            className={`w-28 h-28 rounded-3xl border-3 border-ink shadow-[0_5px_0_#17123A] flex flex-col items-center justify-center shrink-0 ${getScoreBadgeClasses(
              feedback.overallScore
            )}`}
          >
            <span className="text-3xl font-extrabold leading-none">{feedback.overallScore}%</span>
            <span className="text-[11px] font-extrabold uppercase tracking-wider mt-1">
              Score
            </span>
          </div>

          <div className="flex-1 text-center sm:text-left space-y-2">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="inline-flex items-center gap-1.5 bg-sky text-ink border-2 border-ink rounded-full px-3 py-1 text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" /> {feedback.verdict}
              </span>
              {viewingInterview.completedAt && (
                <span className="text-xs font-bold text-muted">
                  {formatDateLabel(viewingInterview.completedAt)}
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-semibold text-ink leading-relaxed">
              {feedback.summary ||
                'Great effort! Review your question-by-question breakdown and better answer tips below.'}
            </p>
          </div>
        </div>

        {/* Two Tactile Columns: Strengths vs To Improve */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="tactile-card bg-[#ECFDF5] p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-green border-2 border-ink flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4 text-ink" />
              </span>
              Strengths
            </h2>
            {feedback.strengths.length > 0 ? (
              <ul className="space-y-2">
                {feedback.strengths.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm font-semibold text-ink bg-white/80 border-2 border-ink rounded-xl p-3"
                  >
                    <CheckCircle2 className="w-4 h-4 text-green shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs font-bold text-muted">
                Completed all questions and communicated your reasoning clearly.
              </p>
            )}
          </div>

          <div className="tactile-card bg-[#FEF9C3] p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-yellow border-2 border-ink flex items-center justify-center">
                <AlertTriangle className="w-4 h-4 text-ink" />
              </span>
              To Improve
            </h2>
            {feedback.improvements.length > 0 ? (
              <ul className="space-y-2">
                {feedback.improvements.map((item, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2 text-sm font-semibold text-ink bg-white/85 border-2 border-ink rounded-xl p-3"
                  >
                    <AlertTriangle className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs font-bold text-muted">
                Keep adding concrete examples, edge cases, and measurable trade-offs.
              </p>
            )}
          </div>
        </div>

        {/* Per-question Breakdown */}
        {feedback.breakdown.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-xl font-extrabold text-white">Question Breakdown</h2>
            {feedback.breakdown.map((item) => (
              <div key={item.index} className="tactile-card bg-surface p-5 sm:p-6 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="bg-ink text-white rounded-full px-2.5 py-0.5 text-xs font-extrabold">
                      Q{item.index + 1}
                    </span>
                    <span className="bg-sky text-ink border-2 border-ink rounded-full px-3 py-0.5 text-xs font-extrabold">
                      {item.focusArea}
                    </span>
                  </div>
                  {item.score !== null && (
                    <span
                      className={`border-2 border-ink rounded-full px-3 py-0.5 text-xs font-extrabold ${getScoreBadgeClasses(
                        item.score
                      )}`}
                    >
                      {item.score}%
                    </span>
                  )}
                </div>

                <p className="text-base font-extrabold text-ink">{item.question}</p>

                {item.answerText && (
                  <div className="bg-[#F6F7FC] border-2 border-ink rounded-2xl p-3.5 space-y-1">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-muted">
                      Your answer
                    </p>
                    <p className="text-sm font-semibold text-ink whitespace-pre-wrap">
                      {item.answerText}
                    </p>
                  </div>
                )}

                {item.feedback && (
                  <p className="text-sm font-semibold text-ink leading-relaxed">{item.feedback}</p>
                )}

                {item.betterAnswerTip && (
                  <div className="bg-sky/45 border-2 border-ink rounded-2xl p-3.5 flex items-start gap-2.5">
                    <Lightbulb className="w-4 h-4 text-ink shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-extrabold text-ink">Better answer tip</p>
                      <p className="text-xs sm:text-sm font-semibold text-ink leading-relaxed">
                        {item.betterAnswerTip}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={handleStartNewInterview}
            className="tactile-btn bg-yellow text-ink px-7 py-3.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Start New Interview
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 2: ACTIVE INTERVIEW
  // =========================================================================
  if (activeInterview && currentQuestion) {
    const totalQuestions = questions.length;
    const progressPct = totalQuestions > 0 ? Math.round(((currentIdx + 1) / totalQuestions) * 100) : 0;
    const isFinalQuestion = currentIdx >= totalQuestions - 1;
    const focusArea = getFocusArea(currentQuestion);

    return (
      <div className="space-y-6 pb-12">
        {/* Progress Header */}
        <div className="tactile-card bg-surface p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="bg-yellow text-ink border-2 border-ink rounded-full px-3.5 py-1 text-xs font-extrabold">
                Question {currentIdx + 1} / {totalQuestions}
              </span>
              <span className="bg-sky text-ink border-2 border-ink rounded-full px-3.5 py-1 text-xs font-extrabold">
                {focusArea}
              </span>
              <span className="text-xs font-bold text-muted">
                {activeInterview.topic} • {activeInterview.level}
              </span>
            </div>

            <button
              type="button"
              onClick={handleExitActiveInterview}
              className="tactile-btn bg-[#F6F7FC] text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> End Session
            </button>
          </div>

          <div className="w-full h-3 bg-[#E9EBF6] border-2 border-ink rounded-full overflow-hidden">
            <div
              className="h-full bg-green transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Question + Answer Stage (with optional compact local camera beside it) */}
        <div
          className={
            cameraEnabled
              ? 'grid grid-cols-1 lg:grid-cols-3 gap-6 items-start'
              : 'max-w-3xl mx-auto space-y-6'
          }
        >
          <div className={cameraEnabled ? 'lg:col-span-2 space-y-6' : 'space-y-6'}>
            {/* Spoken Question Card */}
            <div className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-muted">
                  Interviewer Question
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-ink leading-snug">
                  {currentQuestionText}
                </h2>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-[#E9EBF6]">
                <button
                  type="button"
                  onClick={() => speakQuestion(currentQuestionText)}
                  className={`tactile-btn px-4 py-2.5 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer ${
                    ttsState === 'playing' ? 'bg-pink text-white' : 'bg-sky text-ink'
                  }`}
                >
                  {ttsState === 'loading' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Loading Voice...
                    </>
                  ) : ttsState === 'playing' ? (
                    <>
                      <VolumeX className="w-4 h-4" /> Stop Audio
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" /> Listen to Question
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setAutoRead((prev) => !prev)}
                  className={`tactile-btn px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer ${
                    autoRead ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-muted'
                  }`}
                  aria-pressed={autoRead}
                >
                  <span>Auto-read questions</span>
                  <span className="border-2 border-ink rounded-full px-2 py-0.5 text-[10px] bg-surface text-ink">
                    {autoRead ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {ttsNotice && (
                <div className="rounded-2xl bg-[#FEF9C3] border-2 border-ink p-3 text-xs font-bold text-ink flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{ttsNotice}</span>
                </div>
              )}
            </div>

            {/* Mic Answer & Editable Transcript Card */}
            <div className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <button
                  type="button"
                  onClick={handleMicClick}
                  disabled={micState === 'transcribing' || submitting}
                  aria-label={
                    micState === 'listening'
                      ? 'Stop recording and transcribe'
                      : 'Record voice answer'
                  }
                  className={`tactile-circle w-16 h-16 bg-pink text-white flex items-center justify-center shrink-0 cursor-pointer ${
                    micState === 'listening' ? 'mic-listening' : ''
                  }`}
                >
                  {micState === 'transcribing' ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : micState === 'listening' ? (
                    <Square className="w-6 h-6 fill-current" />
                  ) : (
                    <Mic className="w-7 h-7" />
                  )}
                </button>

                <div className="flex-1 text-center sm:text-left space-y-1">
                  <p className="text-sm font-extrabold text-ink">
                    {micState === 'listening' && (
                      <span className="inline-flex items-center gap-2 text-pink">
                        Listening ({formatDuration(recordSeconds)}) — tap again to transcribe
                      </span>
                    )}
                    {micState === 'transcribing' && 'Transcribing your answer with Sarvam Saaras...'}
                    {micState === 'idle' && 'Speak or type your answer'}
                  </p>
                  <p className="text-xs font-semibold text-muted">
                    Tap the pink mic to start, tap again to send. Transcribed speech appends right into your answer box below.
                  </p>
                </div>
              </div>

              {micNotice && (
                <div className="rounded-2xl bg-[#FEF9C3] border-2 border-ink p-3 text-xs font-bold text-ink flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{micNotice}</span>
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="interview-answer-box" className="text-xs font-extrabold text-ink">
                    Your Answer (editable)
                  </label>
                  {answerText.trim() && (
                    <button
                      type="button"
                      onClick={() => setAnswerText('')}
                      disabled={submitting}
                      className="text-xs font-extrabold text-violet underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <textarea
                  id="interview-answer-box"
                  ref={textareaRef}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  disabled={submitting}
                  placeholder="Share your structured answer here (or use the mic button above)..."
                  rows={5}
                  className="tactile-input w-full p-4 text-sm font-semibold text-ink focus-ink resize-y"
                />
              </div>

              {submitError && (
                <div className="rounded-2xl bg-pink/20 border-2 border-ink p-3 text-xs font-bold text-ink">
                  {submitError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs font-bold text-muted">
                  {!answerText.trim()
                    ? 'Record or type an answer to continue'
                    : `${answerText.trim().split(/\s+/).length} words`}
                </span>

                <button
                  type="button"
                  onClick={handleSaveAnswer}
                  disabled={!answerText.trim() || submitting || micState !== 'idle'}
                  className="tactile-btn tactile-btn-yellow bg-yellow text-ink px-6 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isFinalQuestion ? 'Evaluating Interview...' : 'Saving...'}
                    </>
                  ) : isFinalQuestion ? (
                    <>
                      <Sparkles className="w-4 h-4" /> Finish & Evaluate
                    </>
                  ) : (
                    <>
                      Save & Next Question <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Compact Local Camera Preview beside Question Stage */}
          {cameraEnabled && (
            <div className="tactile-card bg-surface p-4 space-y-3 lg:sticky lg:top-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-ink">
                  <Video className="w-4 h-4 text-green" /> Camera Preview
                </span>
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  className="tactile-btn bg-[#F6F7FC] text-ink px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <VideoOff className="w-3 h-3" /> Turn Off
                </button>
              </div>

              <div className="relative rounded-2xl overflow-hidden border-2 border-ink bg-ink aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              </div>

              <div className="rounded-xl bg-[#ECFDF5] border-2 border-ink px-3 py-2 flex items-center gap-2 text-[11px] font-extrabold text-ink">
                <ShieldCheck className="w-4 h-4 text-green shrink-0" />
                <span>Local preview only — video stays on your device</span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 1: SETUP + PAST INTERVIEWS HISTORY
  // =========================================================================
  return (
    <div className="space-y-8 pb-12">
      {/* Page Header */}
      <div className="text-center space-y-1">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">AI Mock Interview</h1>
        <p className="text-sm sm:text-base font-semibold text-white/90">
          Speak or type your answers and get question-by-question coaching.
        </p>
      </div>

      {/* Setup Card */}
      <div className="tactile-card-lg bg-surface p-6 sm:p-8 space-y-6 max-w-3xl mx-auto">
        <div className="space-y-2.5">
          <label htmlFor="mock-interview-topic" className="block text-base font-extrabold text-ink">
            Interview Topic or Skill
          </label>
          <input
            id="mock-interview-topic"
            type="text"
            value={topic}
            onChange={(e) => {
              setTopicTouched(true);
              setTopic(e.target.value);
            }}
            placeholder="e.g. Python, System Design, React Hooks..."
            className="tactile-input w-full px-4 py-3 text-sm font-bold text-ink focus-ink"
          />

          <div className="flex flex-wrap gap-2 pt-1">
            {topicChips.map((chip) => {
              const selected = topic.trim().toLowerCase() === chip.toLowerCase();
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setTopicTouched(true);
                    setTopic(chip);
                  }}
                  className={`tactile-btn px-3.5 py-1.5 text-xs font-extrabold cursor-pointer ${
                    selected ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Level & Question Count */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t-2 border-[#E9EBF6]">
          <div className="space-y-2">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-muted">
              Difficulty Level
            </span>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevel(lvl)}
                  className={`tactile-btn px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
                    level === lvl ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-extrabold uppercase tracking-wider text-muted">
              Questions
            </span>
            <div className="flex flex-wrap gap-2">
              {QUESTION_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(n)}
                  className={`tactile-btn px-4 py-2 text-xs font-extrabold cursor-pointer ${
                    count === n ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Optional Local Camera Preview Toggle */}
        <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-extrabold text-ink flex items-center gap-2">
                {cameraEnabled ? (
                  <Video className="w-4 h-4 text-green" />
                ) : (
                  <VideoOff className="w-4 h-4 text-muted" />
                )}
                Camera preview (local only, never uploaded)
              </p>
              <p className="text-xs font-semibold text-muted">
                Optional mirror check for posture & eye contact during practice.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleCamera}
              disabled={cameraLoading}
              aria-pressed={cameraEnabled}
              className={`tactile-btn px-4 py-2 text-xs font-extrabold cursor-pointer ${
                cameraEnabled ? 'bg-green text-ink' : 'bg-surface text-ink'
              }`}
            >
              {cameraLoading ? 'Starting...' : cameraEnabled ? 'Camera ON' : 'Turn On Camera'}
            </button>
          </div>

          {cameraError && (
            <div className="rounded-xl bg-[#FEF9C3] border-2 border-ink p-3 text-xs font-bold text-ink flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          {cameraEnabled && (
            <div className="space-y-2.5 max-w-sm">
              <div className="rounded-2xl overflow-hidden border-2 border-ink bg-ink aspect-video">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              </div>
              <div className="inline-flex items-center gap-2 rounded-full bg-[#ECFDF5] border-2 border-ink px-3 py-1 text-[11px] font-extrabold text-ink">
                <ShieldCheck className="w-3.5 h-3.5 text-green shrink-0" />
                <span>Local preview only — video stays on your device</span>
              </div>
            </div>
          )}
        </div>

        {startError && (
          <div className="rounded-2xl bg-pink/20 border-2 border-ink p-3 text-xs font-bold text-ink">
            {startError}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleStartInterview}
            disabled={starting}
            className="tactile-btn tactile-btn-yellow bg-yellow text-ink px-7 py-3.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            {starting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Preparing Questions...
              </>
            ) : (
              <>
                <Briefcase className="w-4 h-4" /> Start Interview
              </>
            )}
          </button>
        </div>
      </div>

      {/* Past Interviews History */}
      <div className="max-w-3xl mx-auto space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-white">Past Interviews</h2>
          {completedHistory.length > 0 && (
            <span className="text-xs font-bold text-white/85">
              {completedHistory.length} completed
            </span>
          )}
        </div>

        {completedHistory.length === 0 ? (
          <div className="tactile-card bg-surface p-5 text-center text-sm font-semibold text-muted">
            No completed mock interviews yet. Pick a topic above to run your first session!
          </div>
        ) : (
          <div className="space-y-3">
            {completedHistory.map((item, idx) => {
              const itemFeedback = normalizeFeedbackData(item);
              const dateStr = formatDateLabel(item.completedAt || item.createdAt);
              const qCount = Array.isArray(item.questions) ? item.questions.length : 0;

              return (
                <button
                  key={item.id || idx}
                  type="button"
                  onClick={() => setViewingInterview(item)}
                  className="tactile-card bg-surface w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 hover:bg-[#FAFBFD] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-ink truncate">
                        {item.topic || 'Mock Interview'}
                      </span>
                      <span className="bg-sky text-ink border-2 border-ink rounded-full px-2.5 py-0.5 text-[11px] font-extrabold">
                        {item.level || 'Intermediate'}
                      </span>
                      <span className="bg-[#F6F7FC] text-ink border-2 border-ink rounded-full px-2.5 py-0.5 text-[11px] font-extrabold">
                        {itemFeedback.verdict}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-muted">
                      {qCount > 0 && <span>{qCount} questions</span>}
                      {dateStr && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {dateStr}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`border-2 border-ink rounded-full px-3 py-1 text-xs font-extrabold ${getScoreBadgeClasses(
                        itemFeedback.overallScore
                      )}`}
                    >
                      {itemFeedback.overallScore}%
                    </span>
                    <ChevronRight className="w-5 h-5 text-ink" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
