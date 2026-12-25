import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Loader2,
  ArrowRight,
  Flame,
  Clock,
  Target,
  Plus,
  BarChart3,
} from 'lucide-react';
import { api } from '../api/client.js';

const SCRIPT_BUBBLES = [
  { code: 'hi-IN', label: 'सीखो', name: 'Hindi', bg: 'bg-yellow', tilt: '-rotate-3' },
  { code: 'en-IN', label: 'Learn', name: 'English', bg: 'bg-sky', tilt: 'rotate-2' },
  { code: 'mr-IN', label: 'शिका', name: 'Marathi', bg: 'bg-green', tilt: '-rotate-2' },
  { code: 'ta-IN', label: 'கற்க', name: 'Tamil', bg: 'bg-pink', tilt: 'rotate-3' },
  { code: 'bn-IN', label: 'শেখো', name: 'Bengali', bg: 'bg-surface', tilt: '-rotate-2' },
];

const FEATURED_SKILLS = [
  { skill: 'Python', subtitle: 'Automate boring tasks', bg: 'bg-yellow' },
  { skill: 'SQL', subtitle: 'Ask your data questions', bg: 'bg-sky' },
  { skill: 'Web dev', subtitle: 'Ship your first site', bg: 'bg-green' },
  { skill: 'Money', subtitle: 'Budget with confidence', bg: 'bg-pink' },
];

export default function HomeView({
  state,
  activeCourse,
  language,
  onChangeLanguage,
  onStartQuest,
  onContinueLesson,
  onSelectCourse,
  onOpenProgress,
}) {
  const [skillQuery, setSkillQuery] = useState('');
  const [micState, setMicState] = useState('idle'); // idle | listening | processing | speaking
  const [micNotice, setMicNotice] = useState('');
  const [recordSeconds, setRecordSeconds] = useState(0);

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function handleMicClick() {
    if (!state.sarvamConfigured) {
      setMicNotice('Voice input uses Saaras STT and is disabled in Demo Mode. Add SARVAM_API_KEY in .env, or type your skill below.');
      return;
    }

    if (micState === 'listening') {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (micState === 'processing') return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicNotice('Microphone access is not supported in this browser. Type your skill below.');
      return;
    }

    try {
      setMicNotice('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        clearInterval(timerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordSeconds(0);
        if (blob.size < 400) {
          setMicState('idle');
          return;
        }

        setMicState('processing');
        try {
          const res = await api.transcribeAudio(blob, language, 'transcribe');
          if (res.transcript) {
            setSkillQuery(res.transcript);
            setMicNotice(`Heard: "${res.transcript}" — click Start my quest to continue.`);
          } else {
            setMicNotice('Could not hear speech clearly. Try speaking closer to the mic.');
          }
        } catch (err) {
          setMicNotice(err.message);
        } finally {
          setMicState('idle');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('listening');
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 14) {
            recorder.stop();
            return 15;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMicState('idle');
      setMicNotice('Microphone permission was denied. Allow mic access or type a skill below.');
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const cleaned = skillQuery.trim();
    if (!cleaned) return;
    onStartQuest(cleaned);
  }

  const hasCourses = state.courses.length > 0 && activeCourse;
  const { stats, lessonProgress } = state;

  let nextLesson = null;
  let doneCount = 0;
  let totalCount = 0;
  if (hasCourses) {
    const allLessons = activeCourse.modules.flatMap((m) => m.lessons);
    totalCount = allLessons.length;
    doneCount = allLessons.filter((l) => lessonProgress[l.id]?.completed).length;
    nextLesson = allLessons.find((l) => !lessonProgress[l.id]?.completed) || allLessons[0];
  }
  const coursePct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-14 space-y-10">
      {/* Returning User Priority Section */}
      {hasCourses && (
        <section aria-label="Continue learning" className="space-y-4">
          <div className="tactile-card-lg bg-surface p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block bg-sky text-ink border-2 border-ink rounded-full px-3 py-0.5 text-xs font-bold">
                  {activeCourse.skill} • {activeCourse.level}
                </span>
                <span className="text-xs font-bold text-muted">
                  {doneCount} of {totalCount} lessons done ({coursePct}%)
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-ink leading-tight">
                {nextLesson ? nextLesson.title : activeCourse.title}
              </h1>
              <p className="text-sm text-muted">
                {nextLesson?.summary || activeCourse.goal}
              </p>

              <div className="w-full max-w-md h-4 bg-[#ECEEF8] border-3 border-ink rounded-full overflow-hidden mt-2">
                <div
                  className="h-full bg-green transition-all duration-300"
                  style={{ width: `${coursePct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onContinueLesson(activeCourse.id, nextLesson?.id)}
                className="tactile-btn bg-yellow text-ink px-6 py-3.5 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Continue lesson
                <ArrowRight className="w-5 h-5" />
              </button>

              {state.courses.length > 1 && (
                <select
                  aria-label="Switch active quest"
                  value={activeCourse.id}
                  onChange={(e) => onSelectCourse(e.target.value)}
                  className="tactile-input px-3 py-2 text-xs font-bold text-ink cursor-pointer"
                >
                  {state.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      Quest: {c.skill} ({c.level})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Streak, Daily Goal & Quiz Accuracy Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="tactile-card px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-yellow border-2 border-ink flex items-center justify-center">
                  <Flame className="w-5 h-5 text-ink" />
                </span>
                <div>
                  <div className="text-xs font-bold text-muted">Learning streak</div>
                  <div className="text-xl font-extrabold text-ink">
                    {stats.streak} {stats.streak === 1 ? 'day' : 'days'}
                  </div>
                </div>
              </div>
            </div>

            <div className="tactile-card px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-sky border-2 border-ink flex items-center justify-center">
                  <Clock className="w-5 h-5 text-ink" />
                </span>
                <div>
                  <div className="text-xs font-bold text-muted">Today’s goal</div>
                  <div className="text-xl font-extrabold text-ink">
                    {stats.todayMinutes} / {stats.dailyGoalMinutes} min
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenProgress}
              className="tactile-card px-4 py-3.5 flex items-center justify-between text-left hover:bg-[#F9FAFF] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-green border-2 border-ink flex items-center justify-center">
                  <Target className="w-5 h-5 text-ink" />
                </span>
                <div>
                  <div className="text-xs font-bold text-muted">Quiz accuracy</div>
                  <div className="text-xl font-extrabold text-ink">
                    {stats.quizzesTaken > 0 ? `${stats.avgQuizScore}%` : 'No quizzes yet'}
                  </div>
                </div>
              </div>
              <BarChart3 className="w-4 h-4 text-muted shrink-0" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Hero Section (Mockup 1 Source of Truth) */}
      <section className="text-center space-y-6 pt-2">
        {hasCourses && (
          <div className="inline-flex items-center gap-1.5 bg-white/15 text-white px-3.5 py-1 rounded-full text-xs font-bold">
            <Plus className="w-3.5 h-3.5 text-yellow" />
            Start a new quest anytime
          </div>
        )}

        {/* Script Bubbles */}
        <div
          role="group"
          aria-label="Choose learning language"
          className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 pb-2"
        >
          {SCRIPT_BUBBLES.map((b) => {
            const isActive = language === b.code;
            return (
              <button
                key={b.code}
                type="button"
                onClick={() => onChangeLanguage(b.code)}
                aria-pressed={isActive}
                title={`Learn in ${b.name}`}
                className={`script-bubble ${b.bg} ${b.tilt} text-ink px-4 sm:px-5 py-2 text-base sm:text-lg font-extrabold cursor-pointer ${
                  isActive ? 'ring-4 ring-white scale-105' : 'hover:-translate-y-0.5'
                }`}
              >
                {b.label}
              </button>
            );
          })}
        </div>

        {/* Headline */}
        <div className="space-y-2.5">
          <h1 className="text-4xl sm:text-6xl font-extrabold text-white tracking-tight leading-[1.05]">
            Bolo. Seekho.
            <br />
            Level up.
          </h1>
          <p className="text-base sm:text-lg font-semibold text-white/95 max-w-md mx-auto">
            Say what you want to learn, in your own language.
          </p>
        </div>

        {/* Centerpiece Pink Voice Mic */}
        <div className="flex flex-col items-center gap-2.5 pt-1">
          <div className="p-3 rounded-full bg-white/18 inline-flex items-center justify-center">
            <button
              type="button"
              onClick={handleMicClick}
              aria-label={
                micState === 'listening'
                  ? 'Stop listening'
                  : micState === 'processing'
                    ? 'Processing speech'
                    : 'Speak what you want to learn'
              }
              className={`tactile-circle w-22 h-22 sm:w-24 sm:h-24 bg-pink text-ink flex items-center justify-center cursor-pointer ${
                micState === 'listening' ? 'mic-listening' : ''
              }`}
            >
              {micState === 'processing' ? (
                <Loader2 className="w-9 h-9 animate-spin" />
              ) : micState === 'listening' ? (
                <Square className="w-8 h-8 fill-ink" />
              ) : (
                <Mic className="w-9 h-9 stroke-[2.5]" />
              )}
            </button>
          </div>

          <div className="text-xs font-bold text-white/90 min-h-[1.25rem]">
            {micState === 'listening' && `Listening... (${recordSeconds}s / 15s) — tap to stop`}
            {micState === 'processing' && 'Transcribing your voice with Saaras...'}
            {micState === 'idle' && !state.sarvamConfigured && (
              <span className="text-yellow">Voice disabled in Demo Mode (add SARVAM_API_KEY)</span>
            )}
          </div>

          {micNotice && (
            <div className="max-w-md rounded-2xl bg-surface border-2 border-ink px-4 py-2 text-xs font-bold text-ink shadow-[0_3px_0_#17123A]">
              {micNotice}
            </div>
          )}
        </div>

        {/* Skill Input + Start CTA */}
        <form
          onSubmit={handleSubmit}
          className="max-w-xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1"
        >
          <input
            type="text"
            value={skillQuery}
            onChange={(e) => setSkillQuery(e.target.value)}
            placeholder="or type a skill..."
            aria-label="Type a skill you want to learn"
            className="tactile-input focus-ink flex-1 px-5 py-3.5 text-base font-semibold text-ink placeholder:text-muted/70"
          />
          <button
            type="submit"
            disabled={!skillQuery.trim()}
            className="tactile-btn bg-yellow text-ink px-6 py-3.5 text-base font-extrabold whitespace-nowrap cursor-pointer"
          >
            Start my quest
          </button>
        </form>

        {/* 4 Skill Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 text-left">
          {FEATURED_SKILLS.map((item) => (
            <button
              key={item.skill}
              type="button"
              onClick={() => onStartQuest(item.skill)}
              className={`tactile-btn ${item.bg} text-ink p-5 text-left cursor-pointer flex flex-col justify-between min-h-[104px]`}
            >
              <div className="text-xl font-extrabold leading-snug">{item.skill}</div>
              <div className="text-sm font-semibold text-ink/85 mt-1">{item.subtitle}</div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
