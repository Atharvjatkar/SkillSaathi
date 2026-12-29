import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Play,
  Square,
  Volume2,
  Loader2,
  Mic,
  Lightbulb,
  RefreshCw,
  Send,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Eye,
  Layers,
} from 'lucide-react';
import { api, createAudioFromBase64 } from '../api/client.js';
import AskTutorModal from './AskTutorModal.jsx';
import TeachBackPanel from './TeachBackPanel.jsx';
import MarkdownText from '../utils/markdown.jsx';

const STAGGER_OFFSETS = [
  'lg:-translate-x-5',
  'lg:translate-x-5',
  'lg:translate-x-2',
  'lg:-translate-x-4',
  'lg:translate-x-4',
];

const SAMPLE_QUESTIONS = {
  'mr-IN': '“हे सोप्या भाषेत समजावून सांगाल का?”',
  'hi-IN': '“इसे आसान शब्दों में समझाएं?”',
  'ta-IN': '“இதை எளிமையாக விளக்க முடியுமா?”',
  'bn-IN': '“এটা সহজ ভাষায় বোঝাতে পারবে?”',
  'en-IN': '“Can you explain this simply?”',
};

export default function LessonStudioView({
  course,
  activeLessonId,
  onSelectLesson,
  lessonContents,
  lessonProgress,
  tutorMessages,
  language,
  sarvamConfigured,
  onLessonContentLoaded,
  onLessonCompleted,
  onNewTutorMessages,
  onAskTutor,
  onVisualize,
  onGenerateFlashcards,
  onOpenFlashcards,
  onCreateCourse,
}) {
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [makingCards, setMakingCards] = useState(false);
  const [lessonError, setLessonError] = useState('');
  const [exerciseInput, setExerciseInput] = useState('');
  const [checkingExercise, setCheckingExercise] = useState(false);
  const [exerciseFeedback, setExerciseFeedback] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [showObjectives, setShowObjectives] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState({});
  const [askModal, setAskModal] = useState(null);

  // Bulbul TTS state
  const [ttsState, setTtsState] = useState('idle'); // idle | loading | playing
  const [ttsSpeed, setTtsSpeed] = useState(1.0);
  const [ttsNotice, setTtsNotice] = useState('');
  const audioRef = useRef(null);

  // Embedded right-rail voice tutor state
  const [tutorMicState, setTutorMicState] = useState('idle'); // idle | listening | processing | speaking
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorNotice, setTutorNotice] = useState('');
  const [tutorBusy, setTutorBusy] = useState(false);
  const [streamingQuickReply, setStreamingQuickReply] = useState('');
  const [pendingReplyAudio, setPendingReplyAudio] = useState(null); // { audioBase64, mimeType }
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const micTimerRef = useRef(null);
  const tutorAudioRef = useRef(null);

  const allLessons = course ? course.modules.flatMap((m) => m.lessons) : [];
  const currentLesson = allLessons.find((l) => l.id === activeLessonId) || allLessons[0];
  const currentContent = currentLesson ? lessonContents[currentLesson.id] : null;
  const currentProgress = currentLesson ? lessonProgress[currentLesson.id] : null;

  function clearMicTimer() {
    if (micTimerRef.current) {
      clearTimeout(micTimerRef.current);
      micTimerRef.current = null;
    }
  }

  useEffect(() => {
    return () => {
      clearMicTimer();
      stopAllAudio();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!course || !currentLesson) return;
    setExerciseInput(currentProgress?.exerciseSubmission || '');
    setExerciseFeedback(currentProgress?.exerciseFeedback || '');
    setShowHint(false);
    setMcqAnswers({});
    setTtsNotice('');
    stopAllAudio();

    if (!currentContent || currentContent.language !== language) {
      loadLesson(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course?.id, currentLesson?.id, language]);

  function openLessonVisualizer() {
    if (!currentLesson || !currentContent) return;
    const parts = [
      currentContent.explanation,
      ...(currentContent.examples || []).map(
        (ex) => `${ex.title || ''}\n${ex.description || ''}\n${ex.code || ''}`
      ),
      ...(currentContent.keyTakeaways || []),
    ].filter(Boolean);
    onVisualize?.({
      sourceType: 'lesson',
      sourceId: currentLesson.id,
      title: currentLesson.title,
      skill: course.skill,
      level: course.level,
      content: parts.join('\n\n'),
      targetLanguage: 'auto',
    });
  }

  function stopAllAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (tutorAudioRef.current) {
      tutorAudioRef.current.pause();
      tutorAudioRef.current = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setTtsState('idle');
    setTutorMicState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }

  async function loadLesson(force = false) {
    if (!course || !currentLesson) return;
    setLoadingLesson(true);
    setLessonError('');
    try {
      const data = await api.generateLesson(course.id, currentLesson.id, { force, language });
      onLessonContentLoaded(currentLesson.id, data.content);
    } catch (err) {
      setLessonError(err.message);
    } finally {
      setLoadingLesson(false);
    }
  }

  async function handleListenLesson() {
    if (!currentContent) return;
    if (ttsState === 'playing') {
      stopAllAudio();
      return;
    }

    if (!sarvamConfigured) {
      setTtsNotice('Bulbul voice playback is disabled in Demo Mode. Add SARVAM_API_KEY in .env.');
      return;
    }

    const spokenText = [
      currentLesson.title,
      currentContent.explanation,
      ...(currentContent.keyTakeaways || []),
    ].join('. ');

    setTtsState('loading');
    setTtsNotice('');
    try {
      const res = await api.synthesizeSpeech({
        text: spokenText,
        languageCode: language,
        pace: ttsSpeed,
      });
      const { audio } = createAudioFromBase64(res.audioBase64, res.mimeType);
      audioRef.current = audio;
      audio.onended = () => setTtsState('idle');
      audio.onerror = () => {
        setTtsState('idle');
        setTtsNotice('Audio playback failed.');
      };
      setTtsState('playing');
      setTtsNotice(`Speaking via Bulbul (${res.speaker})`);
      await audio.play();
    } catch (err) {
      setTtsState('idle');
      setTtsNotice(err.message);
    }
  }

  async function handleCheckExercise() {
    if (!exerciseInput.trim() || !course || !currentLesson) return;
    setCheckingExercise(true);
    try {
      const res = await api.checkExercise(currentLesson.id, {
        courseId: course.id,
        submission: exerciseInput,
        language,
      });
      setExerciseFeedback(res.feedback);
    } catch (err) {
      setExerciseFeedback(`Could not evaluate answer: ${err.message}`);
    } finally {
      setCheckingExercise(false);
    }
  }

  async function handleCompleteLesson() {
    if (!course || !currentLesson) return;
    const checks = currentContent?.knowledgeCheck || [];
    const correctCount = checks.filter((q, idx) => mcqAnswers[idx] === q.correctIndex).length;
    const score = checks.length ? Math.round((correctCount / checks.length) * 100) : null;

    await onLessonCompleted(course.id, currentLesson.id, currentLesson.durationMinutes, score);
    const idx = allLessons.findIndex((l) => l.id === currentLesson.id);
    if (idx !== -1 && idx + 1 < allLessons.length) {
      onSelectLesson(allLessons[idx + 1].id);
    }
  }

  async function playTutorAudio(audioBase64, mimeType) {
    if (!audioBase64) {
      throw new Error('Voice synthesis returned empty audio.');
    }
    stopAllAudio();
    const { audio, url } = createAudioFromBase64(audioBase64, mimeType);
    tutorAudioRef.current = audio;
    setTutorMicState('speaking');

    audio.onended = () => {
      URL.revokeObjectURL(url);
      if (tutorAudioRef.current === audio) tutorAudioRef.current = null;
      setTutorMicState('idle');
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      if (tutorAudioRef.current === audio) tutorAudioRef.current = null;
      setTutorMicState('idle');
      setPendingReplyAudio({ audioBase64, mimeType });
      setTutorNotice('Audio playback failed for the tutor reply. Tap "Play reply" to try again.');
    };

    try {
      await audio.play();
      setPendingReplyAudio(null);
    } catch (playErr) {
      URL.revokeObjectURL(url);
      if (tutorAudioRef.current === audio) tutorAudioRef.current = null;
      setTutorMicState('idle');
      setPendingReplyAudio({ audioBase64, mimeType });
      if (playErr?.name === 'NotAllowedError') {
        setTutorNotice('Browser blocked autoplay. Tap "Play reply" below to listen.');
      } else {
        setTutorNotice(
          `Audio playback failed: ${playErr?.message || 'unable to play audio'}. Tap "Play reply" to try again.`
        );
      }
    }
  }

  async function handlePlayPendingReply() {
    if (!pendingReplyAudio) return;
    setTutorNotice('');
    await playTutorAudio(pendingReplyAudio.audioBase64, pendingReplyAudio.mimeType);
  }

  async function sendQuickTutor(text) {
    const clean = (text || tutorQuestion).trim();
    if (!clean || !course || tutorBusy) return;
    setTutorQuestion('');
    setTutorNotice('');
    setPendingReplyAudio(null);
    setStreamingQuickReply('');
    setTutorBusy(true);
    try {
      let acc = '';
      const res = await api.streamTutorMessage(
        {
          courseId: course.id,
          lessonId: currentLesson?.id || null,
          message: clean,
          language,
        },
        {
          onDelta: (chunk) => {
            acc += chunk;
            setStreamingQuickReply(acc);
          },
        }
      );
      setStreamingQuickReply('');
      if (res?.userMessage && res?.assistantMessage) {
        onNewTutorMessages(course.id, [res.userMessage, res.assistantMessage]);
      }

      if (sarvamConfigured && res?.assistantMessage?.content) {
        try {
          const tts = await api.synthesizeSpeech({
            text: res.assistantMessage.content,
            languageCode: language,
          });
          await playTutorAudio(tts.audioBase64, tts.mimeType);
        } catch (ttsErr) {
          setTutorMicState('idle');
          setTutorNotice(
            `Text-to-speech failed: ${ttsErr?.message || 'could not synthesize audio'}. You can still read the reply below.`
          );
        }
      }
    } catch (err) {
      setStreamingQuickReply('');
      setTutorNotice(`Tutor reply failed: ${err?.message || 'could not reach the tutor.'}`);
    } finally {
      setTutorBusy(false);
    }
  }

  async function handleTutorMic() {
    if (!sarvamConfigured) {
      setTutorNotice('Voice tutor mic uses Saaras STT and is disabled in Demo Mode. Add SARVAM_API_KEY in .env or type below.');
      return;
    }

    if (tutorMicState === 'speaking') {
      stopAllAudio();
      return;
    }

    if (tutorMicState === 'listening') {
      clearMicTimer();
      mediaRecorderRef.current?.stop();
      return;
    }

    if (tutorMicState === 'processing') return;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setTutorNotice('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      setTutorNotice('');
      setPendingReplyAudio(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onerror = (e) => {
        clearMicTimer();
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        setTutorMicState('idle');
        setTutorNotice(`Recording failed: ${e?.error?.message || 'microphone capture error'}.`);
      };

      recorder.onstop = async () => {
        clearMicTimer();
        stream.getTracks().forEach((t) => t.stop());
        if (mediaStreamRef.current === stream) mediaStreamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 400) {
          setTutorMicState('idle');
          setTutorNotice('Recording was too short or silent. Tap the mic, speak, then tap again to send.');
          return;
        }
        setTutorMicState('processing');
        try {
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (stt.transcript) {
            setTutorMicState('idle');
            await sendQuickTutor(stt.transcript);
          } else {
            setTutorMicState('idle');
            setTutorNotice('Could not detect speech in your recording. Try again.');
          }
        } catch (err) {
          setTutorMicState('idle');
          setTutorNotice(`Speech-to-text failed: ${err?.message || 'transcription error'}.`);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setTutorMicState('listening');
      clearMicTimer();
      micTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
          setTutorNotice('Stopped listening after 15 seconds — sending recording.');
          mediaRecorderRef.current.stop();
        }
      }, 15000);
    } catch (err) {
      clearMicTimer();
      setTutorMicState('idle');
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setTutorNotice('Microphone access denied. Please allow mic permission in your browser settings.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setTutorNotice('No microphone detected. Connect a microphone or type your question below.');
      } else {
        setTutorNotice(`Could not start recording: ${err?.message || 'microphone error'}.`);
      }
    }
  }

  if (!course) {
    return (
      <div className="tactile-card-lg bg-surface p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-3xl font-extrabold text-ink">No active quest yet</h1>
        <p className="text-sm font-medium text-muted">
          Pick a skill on Home or build a custom quest to unlock your interactive level path.
        </p>
        <button
          type="button"
          onClick={onCreateCourse}
          className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm font-extrabold cursor-pointer"
        >
          Start my quest
        </button>
      </div>
    );
  }

  const latestReply = [...tutorMessages].reverse().find((m) => m.role === 'assistant');
  const latestUserQ = [...tutorMessages].reverse().find((m) => m.role === 'user');
  const samplePrompt =
    latestUserQ?.content ||
    SAMPLE_QUESTIONS[language] ||
    SAMPLE_QUESTIONS['en-IN'];

  let flatIndex = 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pb-10 lg:pb-0 lg:h-[calc(100vh-6.25rem)]">
      {/* LEFT COLUMN: Sky Quest Level Path (stacks above lesson on mobile) */}
      <aside
        aria-label="Quest level path"
        className="lg:col-span-3 lg:h-full lg:overflow-y-auto tactile-card-lg bg-sky p-5 text-ink"
      >
        <h2 className="text-xl font-extrabold text-center text-ink mb-5">
          {course.skill} quest
        </h2>

        <div className="space-y-6">
          {course.modules.map((mod, mIdx) => (
            <div key={mod.id} className="space-y-4">
              {course.modules.length > 1 && (
                <div className="text-center text-xs font-extrabold text-ink/75 bg-white/60 border-2 border-ink rounded-full px-3 py-1">
                  Module {mIdx + 1}: {mod.title.replace(/^Module\s*\d+:\s*/i, '')}
                </div>
              )}

              <div className="flex flex-col items-center gap-5">
                {mod.lessons.map((lesson) => {
                  flatIndex += 1;
                  const nodeNum = flatIndex;
                  const isDone = Boolean(lessonProgress[lesson.id]?.completed);
                  const isCurrent = lesson.id === currentLesson?.id;
                  const offset = STAGGER_OFFSETS[(nodeNum - 1) % STAGGER_OFFSETS.length];

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => onSelectLesson(lesson.id)}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`group flex flex-col items-center text-center gap-1.5 cursor-pointer ${offset}`}
                    >
                      <span
                        className={`tactile-circle w-14 h-14 flex items-center justify-center text-lg font-extrabold ${
                          isDone
                            ? 'bg-green text-ink'
                            : isCurrent
                              ? 'bg-yellow text-ink ring-4 ring-white'
                              : 'bg-surface text-ink'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-6 h-6 stroke-[3]" />
                        ) : isCurrent ? (
                          <Play className="w-5 h-5 fill-ink ml-0.5" />
                        ) : (
                          nodeNum
                        )}
                      </span>
                      <span
                        className={`text-xs font-extrabold max-w-[140px] leading-snug ${
                          isCurrent ? 'underline decoration-2 underline-offset-2' : ''
                        }`}
                      >
                        {lesson.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* CENTER COLUMN: Lesson Card + Your Turn Exercise Card */}
      <section className="lg:col-span-6 lg:h-full lg:overflow-y-auto lg:pr-1 lg:pb-2 space-y-5 min-w-0">
        {currentLesson && (
          <>
            {/* Lesson Card */}
            <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="inline-block bg-sky text-ink border-2 border-ink rounded-full px-3 py-0.5 text-xs font-bold">
                    {course.level} • {currentLesson.durationMinutes} min
                  </span>
                  <h1 className="text-3xl sm:text-4xl font-extrabold text-ink leading-tight">
                    {currentLesson.title}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleListenLesson}
                    disabled={loadingLesson || !currentContent || ttsState === 'loading'}
                    aria-disabled={!sarvamConfigured}
                    className="tactile-btn bg-yellow text-ink px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {ttsState === 'loading' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : ttsState === 'playing' ? (
                      <Square className="w-3.5 h-3.5 fill-ink" />
                    ) : (
                      <Play className="w-3.5 h-3.5 fill-ink" />
                    )}
                    {ttsState === 'playing' ? 'Stop' : 'Listen'}
                  </button>

                  <div className="inline-flex items-center gap-0.5 bg-[#F2F3FA] border-2 border-ink rounded-xl p-0.5">
                    {[0.85, 1.0, 1.2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setTtsSpeed(spd)}
                        className={`px-1.5 py-0.5 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                          ttsSpeed === spd ? 'bg-ink text-white' : 'text-ink'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={openLessonVisualizer}
                    disabled={loadingLesson || !currentContent}
                    className="tactile-btn bg-sky text-ink px-3.5 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Visualize It
                  </button>

                  {onGenerateFlashcards && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!currentLesson || makingCards) return;
                        setMakingCards(true);
                        try {
                          const res = await onGenerateFlashcards(course.id, currentLesson.id);
                          setTtsNotice(`Created ${res?.cards?.length || 0} flashcards! Open Cards tab to review.`);
                        } catch (err) {
                          setTtsNotice(err.message);
                        } finally {
                          setMakingCards(false);
                        }
                      }}
                      disabled={loadingLesson || !currentContent || makingCards}
                      className="tactile-btn bg-surface text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {makingCards ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                      Flashcards
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => loadLesson(true)}
                    disabled={loadingLesson}
                    title="Regenerate lesson"
                    className="tactile-btn bg-surface text-ink px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLesson ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {ttsNotice && (
                <div className="rounded-xl bg-yellow/30 border-2 border-ink px-3 py-2 text-xs font-bold text-ink flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-pink shrink-0" />
                  <span>{ttsNotice}</span>
                </div>
              )}

              {loadingLesson && (
                <div className="py-10 text-center space-y-3">
                  <Loader2 className="w-7 h-7 animate-spin text-violet mx-auto" />
                  <p className="text-sm font-bold text-muted">
                    Writing your personalised lesson...
                  </p>
                </div>
              )}

              {lessonError && (
                <div className="rounded-2xl bg-pink/15 border-2 border-ink p-4 text-sm font-bold text-ink">
                  {lessonError}
                </div>
              )}

              {!loadingLesson && currentContent && (
                <div className="space-y-5">
                  {/* Concept Explanation */}
                  <div className="text-base font-medium text-ink leading-relaxed whitespace-pre-line max-w-[85ch]">
                    {currentContent.explanation}
                  </div>

                  {/* Practical Examples + Dark Ink Code Block */}
                  {(currentContent.examples || []).map((ex, idx) => (
                    <div key={idx} className="space-y-2 max-w-[85ch]">
                      <div className="text-sm font-extrabold text-ink">{ex.title}</div>
                      {ex.description && (
                        <p className="text-sm text-muted leading-relaxed">{ex.description}</p>
                      )}
                      {ex.code && (
                        <pre className="rounded-2xl bg-ink text-yellow border-3 border-ink p-4 text-xs sm:text-sm overflow-x-auto leading-relaxed">
                          <code>{ex.code}</code>
                        </pre>
                      )}
                    </div>
                  ))}

                  {/* Collapsible Objectives & Key Takeaways */}
                  <div className="pt-2 border-t-2 border-[#E9EBF6]">
                    <button
                      type="button"
                      onClick={() => setShowObjectives((v) => !v)}
                      className="text-xs font-extrabold text-violet inline-flex items-center gap-1 cursor-pointer"
                    >
                      {showObjectives ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                      {showObjectives ? 'Hide objectives & takeaways' : 'View objectives & key takeaways'}
                    </button>

                    {showObjectives && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-3.5 space-y-1.5">
                          <div className="font-extrabold text-ink">Objectives</div>
                          <ul className="space-y-1 text-muted list-disc pl-4">
                            {(currentContent.objectives || []).map((o, i) => (
                              <li key={i}>{o}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="rounded-2xl bg-sky/45 border-2 border-ink p-3.5 space-y-1.5">
                          <div className="font-extrabold text-ink">Key takeaways</div>
                          <ul className="space-y-1 text-ink list-disc pl-4">
                            {(currentContent.keyTakeaways || []).map((t, i) => (
                              <li key={i}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Your Turn Card */}
            {!loadingLesson && currentContent && (
              <div className="tactile-card-lg bg-surface p-6 sm:p-7 space-y-5">
                {currentContent.exercise && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-2xl font-extrabold text-ink">Your turn</h2>
                      {currentContent.exercise.hint && (
                        <button
                          type="button"
                          onClick={() => setShowHint((v) => !v)}
                          className="text-xs font-extrabold text-violet inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Lightbulb className="w-4 h-4" />
                          {showHint ? 'Hide hint' : 'Hint'}
                        </button>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-muted">
                      {currentContent.exercise.prompt}
                    </p>

                    {showHint && (
                      <div className="rounded-2xl bg-yellow/30 border-2 border-ink p-3 text-xs font-bold text-ink">
                        Hint: {currentContent.exercise.hint}
                      </div>
                    )}

                    <textarea
                      rows={3}
                      value={exerciseInput}
                      onChange={(e) => setExerciseInput(e.target.value)}
                      placeholder="Write your solution or answer here..."
                      className="focus-ink tactile-input w-full p-3.5 text-sm font-medium text-ink placeholder:text-muted/65"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={handleCheckExercise}
                        disabled={checkingExercise || !exerciseInput.trim()}
                        className="tactile-btn bg-green text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                      >
                        {checkingExercise && <Loader2 className="w-4 h-4 animate-spin" />}
                        Check my answer
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setAskModal({
                            kind: 'exercise',
                            problem: currentContent.exercise.prompt,
                            learnerAnswer: exerciseInput,
                            errorText: exerciseFeedback,
                            revealAnswerAllowed: true,
                          })
                        }
                        className="tactile-btn bg-sky text-ink px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <HelpCircle className="w-4 h-4" />
                        Ask Tutor
                      </button>
                    </div>

                    {exerciseFeedback && (
                      <div className="rounded-2xl bg-green/20 border-2 border-ink p-4 text-sm font-semibold text-ink space-y-2.5">
                        <div className="whitespace-pre-line">{exerciseFeedback}</div>
                        <button
                          type="button"
                          onClick={() =>
                            onVisualize?.({
                              sourceType: 'exercise',
                              sourceId: `ex_${currentLesson.id}`,
                              title: `Exercise: ${currentLesson.title}`,
                              skill: course.skill,
                              level: course.level,
                              content: `Prompt: ${currentContent.exercise.prompt}\nLearner Answer: ${exerciseInput}\nFeedback: ${exerciseFeedback}`,
                              targetLanguage: 'auto',
                            })
                          }
                          className="tactile-btn bg-sky text-ink px-3 py-1 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Visualize It
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Quick Knowledge Check */}
                {(currentContent.knowledgeCheck || []).length > 0 && (
                  <div className="pt-4 border-t-2 border-[#E9EBF6] space-y-4">
                    <h3 className="text-lg font-extrabold text-ink">Quick check</h3>
                    {currentContent.knowledgeCheck.map((q, qIdx) => {
                      const chosen = mcqAnswers[qIdx];
                      const answered = chosen !== undefined;
                      return (
                        <div key={qIdx} className="space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="text-sm font-bold text-ink">
                              {qIdx + 1}. {q.question}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setAskModal({
                                  kind: 'quiz',
                                  problem: `${q.question}\nOptions: ${q.options.join(' | ')}`,
                                  learnerAnswer: answered ? q.options[chosen] : '',
                                  errorText:
                                    answered && chosen !== q.correctIndex
                                      ? `Selected "${q.options[chosen]}" (incorrect)`
                                      : '',
                                  revealAnswerAllowed: answered,
                                })
                              }
                              className="tactile-btn bg-sky text-ink px-3 py-1 text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                              Ask Tutor
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isChosen = chosen === oIdx;
                              const isRight = oIdx === q.correctIndex;
                              let bg = 'bg-[#F6F7FC] text-ink';
                              if (answered) {
                                if (isRight) bg = 'bg-green text-ink';
                                else if (isChosen) bg = 'bg-pink/30 text-ink';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() =>
                                    setMcqAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                  }
                                  className={`tactile-btn text-left text-xs font-bold p-3 cursor-pointer ${bg}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <div className="space-y-1.5">
                              <p className="text-xs font-semibold text-muted">
                                {chosen === q.correctIndex ? 'Correct! ' : 'Explanation: '}
                                {q.explanation}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  onVisualize?.({
                                    sourceType: 'quiz',
                                    sourceId: `kc_${currentLesson.id}_${qIdx}`,
                                    title: q.question,
                                    skill: course.skill,
                                    level: course.level,
                                    content: `Question: ${q.question}\nCorrect Answer: ${q.options[q.correctIndex]}\nExplanation: ${q.explanation}`,
                                    targetLanguage: 'auto',
                                  })
                                }
                                className="tactile-btn bg-sky text-ink px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                Visualize It
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Mark Complete & Next */}
                <div className="pt-3 border-t-2 border-[#E9EBF6] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-bold text-muted">
                    {currentProgress?.completed
                      ? 'Completed! Jump to any node or continue.'
                      : 'Finish this lesson to unlock the next node.'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCompleteLesson}
                    className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {currentProgress?.completed ? 'Next lesson' : 'Mark complete & continue'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Teach-Back Voice Check */}
            {!loadingLesson && currentContent && (
              <TeachBackPanel
                courseId={course.id}
                lessonId={currentLesson.id}
                objectives={currentContent.objectives || []}
                language={language}
                sarvamConfigured={sarvamConfigured}
                onSubmitTeachBack={api.submitTeachBack}
                onAskFollowUp={(followUp) => {
                  sendQuickTutor(followUp);
                }}
              />
            )}
          </>
        )}
      </section>

      <AskTutorModal
        open={Boolean(askModal)}
        onClose={() => setAskModal(null)}
        courseId={course.id}
        lessonId={currentLesson?.id || null}
        kind={askModal?.kind || 'exercise'}
        problem={askModal?.problem || ''}
        learnerAnswer={askModal?.learnerAnswer || ''}
        errorText={askModal?.errorText || ''}
        revealAnswerAllowed={Boolean(askModal?.revealAnswerAllowed)}
        language={language}
        onFetchHint={api.askTutorHint}
      />

      {/* RIGHT COLUMN: Stuck? Just ask. Voice Tutor */}
      <aside
        aria-label="Voice tutor quick help"
        className="lg:col-span-3 lg:h-full lg:overflow-y-auto tactile-card-lg bg-surface p-5 sm:p-6 text-center space-y-5"
      >
        <h2 className="text-2xl font-extrabold text-ink">Stuck? Just ask.</h2>

        <div className="rounded-2xl bg-[#EEF0FF] px-4 py-2.5 text-xs font-bold text-ink leading-snug">
          {samplePrompt}
        </div>

        <div className="flex flex-col items-center gap-2">
          <div className="p-3 rounded-full bg-pink/25 inline-flex items-center justify-center">
            <button
              type="button"
              onClick={handleTutorMic}
              aria-label={
                tutorMicState === 'listening'
                  ? 'Stop listening'
                  : tutorMicState === 'speaking'
                    ? 'Stop tutor audio'
                    : 'Tap and speak to ask your tutor'
              }
              className={`tactile-circle w-20 h-20 bg-pink text-ink flex items-center justify-center cursor-pointer ${
                tutorMicState === 'listening' ? 'mic-listening' : ''
              }`}
            >
              {tutorMicState === 'processing' || tutorBusy ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : tutorMicState === 'listening' || tutorMicState === 'speaking' ? (
                <Square className="w-7 h-7 fill-ink" />
              ) : (
                <Mic className="w-8 h-8 stroke-[2.5]" />
              )}
            </button>
          </div>

          <div className="text-sm font-extrabold text-ink">
            {tutorMicState === 'listening'
              ? 'Listening... tap to send'
              : tutorMicState === 'processing'
                ? 'Processing...'
                : tutorMicState === 'speaking'
                  ? 'Speaking... tap to stop'
                  : 'Tap and speak'}
          </div>
        </div>

        {tutorNotice && (
          <div className="rounded-xl bg-yellow/35 border-2 border-ink p-2.5 text-xs font-bold text-ink text-left">
            {tutorNotice}
          </div>
        )}

        {pendingReplyAudio && (
          <button
            type="button"
            onClick={handlePlayPendingReply}
            className="tactile-btn bg-yellow text-ink w-full px-3.5 py-2 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            Play reply
          </button>
        )}

        {(streamingQuickReply || latestReply) && (
          <div className="rounded-2xl bg-[#F6F7FC] border-2 border-ink p-3.5 text-left text-xs font-semibold text-ink leading-relaxed max-h-56 overflow-y-auto space-y-2">
            <MarkdownText text={streamingQuickReply || latestReply.content} />
            {streamingQuickReply ? (
              <span className="inline-block w-1.5 h-3.5 bg-violet animate-pulse" aria-hidden="true" />
            ) : (
              <button
                type="button"
                onClick={() =>
                  onVisualize?.({
                    sourceType: 'tutor',
                    sourceId: latestReply.id || `tutor_${currentLesson?.id || 'reply'}`,
                    title: `Tutor: ${currentLesson?.title || course.skill}`,
                    skill: course.skill,
                    level: course.level,
                    content: latestReply.content,
                    targetLanguage: 'auto',
                  })
                }
                className="tactile-btn bg-sky text-ink px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye className="w-3 h-3" />
                Visualize It
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuickTutor();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={tutorQuestion}
            onChange={(e) => setTutorQuestion(e.target.value)}
            placeholder="or type a doubt..."
            className="focus-ink flex-1 min-w-0 rounded-xl border-2 border-ink px-3 py-2 text-xs font-bold text-ink"
          />
          <button
            type="submit"
            disabled={tutorBusy || !tutorQuestion.trim()}
            aria-label="Send question to tutor"
            className="tactile-btn bg-yellow text-ink p-2 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <button
          type="button"
          onClick={() => onAskTutor(currentLesson?.id)}
          className="text-xs font-extrabold text-violet underline underline-offset-2 cursor-pointer"
        >
          Open full Tutor chat
        </button>
      </aside>
    </div>
  );
}
