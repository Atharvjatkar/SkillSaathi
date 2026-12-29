import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  Send,
  Volume2,
  VolumeX,
  Loader2,
  Camera,
  X,
  Wrench,
  Check,
  Award,
  Eye,
} from 'lucide-react';
import { api, createAudioFromBase64 } from '../api/client.js';
import MarkdownText from '../utils/markdown.jsx';

const QUICK_PROMPTS = [
  'Explain this in simple everyday words',
  'Give me a real-world example',
  'Check my weak topics in this course',
  'Create a quick practice quiz on my weak areas',
];

export default function TutorView({
  course,
  activeLessonId,
  messages,
  language,
  sarvamConfigured,
  onNewMessages,
  onRoadmapUpdated,
  onOpenCreatedQuiz,
  onVisualize,
  onCreateCourse,
}) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [pendingUserMsg, setPendingUserMsg] = useState(null);
  const [micState, setMicState] = useState('idle'); // idle | listening | processing | speaking
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [playingId, setPlayingId] = useState(null);
  const [notice, setNotice] = useState('');

  // Tool-calling UI state
  const [lastToolEvents, setLastToolEvents] = useState([]);
  const [generatedQuiz, setGeneratedQuiz] = useState(null);
  const [pendingRoadmap, setPendingRoadmap] = useState(null);
  const [applyingRoadmap, setApplyingRoadmap] = useState(false);

  // Snap Your Doubt (Sarvam Vision) state
  const [extractingVision, setExtractingVision] = useState(false);
  const [visionContext, setVisionContext] = useState('');
  const [visionFilename, setVisionFilename] = useState('');

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioRef = useRef(null);
  const endRef = useRef(null);
  const fileInputRef = useRef(null);

  const currentLesson = course
    ? course.modules.flatMap((m) => m.lessons).find((l) => l.id === activeLessonId)
    : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending, streamingText, pendingRoadmap, generatedQuiz]);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      if (audioRef.current) audioRef.current.pause();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  async function speakText(text, msgId) {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    if (playingId === msgId) {
      setPlayingId(null);
      setMicState('idle');
      return;
    }

    if (!sarvamConfigured) {
      setNotice('Bulbul voice playback is disabled in Demo Mode. Add SARVAM_API_KEY in .env.');
      return;
    }

    try {
      setPlayingId(msgId);
      setMicState('speaking');
      setNotice('');
      const res = await api.synthesizeSpeech({ text, languageCode: language });
      const { audio } = createAudioFromBase64(res.audioBase64, res.mimeType);
      audioRef.current = audio;
      audio.onended = () => {
        setPlayingId(null);
        setMicState('idle');
      };
      await audio.play();
    } catch (err) {
      setPlayingId(null);
      setMicState('idle');
      setNotice(err.message);
    }
  }

  async function handleSend(textToSend) {
    const clean = (textToSend ?? input).trim();
    if ((!clean && !visionContext) || !course || sending) return;

    const finalMsg = clean || 'Please help me understand this problem from the uploaded image.';
    setInput('');
    setNotice('');
    setSending(true);
    setStreamingText('');
    setPendingUserMsg({
      id: `temp_${Date.now()}`,
      role: 'user',
      content: finalMsg,
    });
    try {
      let acc = '';
      const res = await api.streamTutorMessage(
        {
          courseId: course.id,
          lessonId: currentLesson?.id || null,
          message: finalMsg,
          language,
          visionContext,
        },
        {
          onMeta: ({ userMessage }) => {
            if (userMessage) setPendingUserMsg(userMessage);
          },
          onDelta: (chunk) => {
            acc += chunk;
            setStreamingText(acc);
          },
        }
      );
      setVisionContext('');
      setVisionFilename('');
      setPendingUserMsg(null);
      setStreamingText('');
      if (res?.userMessage && res?.assistantMessage) {
        onNewMessages(course.id, [res.userMessage, res.assistantMessage]);
      }
      if (Array.isArray(res?.toolEvents) && res.toolEvents.length > 0) {
        setLastToolEvents(res.toolEvents);
      }
      if (res?.createdQuiz) {
        setGeneratedQuiz(res.createdQuiz);
      }
      if (res?.pendingRoadmapUpdate) {
        setPendingRoadmap(res.pendingRoadmapUpdate);
      }
      if (autoSpeak && sarvamConfigured && res?.assistantMessage?.content) {
        speakText(res.assistantMessage.content, res.assistantMessage.id);
      }
    } catch (err) {
      setPendingUserMsg(null);
      setStreamingText('');
      setNotice(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleVisionSelect(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!sarvamConfigured) {
      setNotice('Snap Your Doubt uses Sarvam Vision (Document AI) and requires SARVAM_API_KEY in .env.');
      return;
    }

    setExtractingVision(true);
    setNotice('');
    try {
      const res = await api.extractVisionText(file, language);
      if (res.text) {
        setVisionContext(res.text);
        setVisionFilename(file.name);
        if (!input.trim()) {
          setInput('Help me solve or understand this image.');
        }
      } else {
        setNotice('No readable text was detected in the uploaded image.');
      }
    } catch (err) {
      setNotice(err.message);
    } finally {
      setExtractingVision(false);
    }
  }

  async function handleConfirmRoadmap() {
    if (!pendingRoadmap || applyingRoadmap) return;
    setApplyingRoadmap(true);
    setNotice('');
    try {
      const res = await api.applyRoadmapUpdate(pendingRoadmap.courseId, pendingRoadmap.modules);
      onRoadmapUpdated?.(res.state);
      setPendingRoadmap(null);
      setNotice('Roadmap updated! Open Learn to see your new quest path.');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setApplyingRoadmap(false);
    }
  }

  async function handleMicToggle() {
    if (!sarvamConfigured) {
      setNotice(
        'Saaras Speech-to-Text is disabled in Demo Mode. Add SARVAM_API_KEY in .env, or type your question.'
      );
      return;
    }

    if (micState === 'speaking') {
      audioRef.current?.pause();
      setPlayingId(null);
      setMicState('idle');
      return;
    }

    if (micState === 'listening') {
      mediaRecorderRef.current?.stop();
      return;
    }

    if (micState === 'processing') return;

    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      setNotice('');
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
          const stt = await api.transcribeAudio(blob, language, 'transcribe');
          if (stt.transcript) {
            setMicState('idle');
            await handleSend(stt.transcript);
          } else {
            setMicState('idle');
            setNotice('Could not detect speech. Try speaking closer to the mic.');
          }
        } catch (err) {
          setMicState('idle');
          setNotice(err.message);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setMicState('listening');
      setRecordSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 29) {
            recorder.stop();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setMicState('idle');
      setNotice('Microphone access denied. Allow mic permission or type below.');
    }
  }

  if (!course) {
    return (
      <div className="tactile-card-lg bg-surface p-8 sm:p-10 text-center max-w-xl mx-auto space-y-4">
        <h1 className="text-3xl font-extrabold text-ink">Pick a quest first</h1>
        <p className="text-sm font-medium text-muted">
          Your voice tutor adapts to your active quest and lesson.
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

  const micLabel =
    micState === 'listening'
      ? `Listening (${recordSeconds}s / 30s) — tap to stop`
      : micState === 'processing'
        ? 'Transcribing with Saaras...'
        : micState === 'speaking'
          ? 'Speaking reply — tap to stop'
          : sarvamConfigured
            ? 'Tap mic and ask in your language'
            : 'Voice mic disabled in Demo Mode';

  return (
    <div className="space-y-5 pb-10">
      {/* Header + Central Voice Control */}
      <div className="tactile-card-lg bg-surface p-5 sm:p-6 flex flex-col md:flex-row items-center justify-between gap-5">
        <div className="text-center md:text-left space-y-1">
          <span className="inline-block bg-sky text-ink border-3 border-ink rounded-full px-3 py-0.5 text-xs font-extrabold">
            {course.skill} • {course.level}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {currentLesson ? currentLesson.title : 'Voice AI Tutor'}
          </h1>
          <p className="text-xs font-semibold text-muted">{micLabel}</p>
        </div>

        <div className="flex items-center gap-4">
          <div className="p-2.5 rounded-full bg-pink/25 inline-flex">
            <button
              type="button"
              onClick={handleMicToggle}
              aria-label={micLabel}
              className={`tactile-circle w-20 h-20 bg-pink text-ink flex items-center justify-center cursor-pointer ${
                micState === 'listening' ? 'mic-listening' : ''
              }`}
            >
              {micState === 'processing' ? (
                <Loader2 className="w-8 h-8 animate-spin" />
              ) : micState === 'listening' || micState === 'speaking' ? (
                <Square className="w-7 h-7 fill-ink" />
              ) : (
                <Mic className="w-8 h-8 stroke-[2.5]" />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className={`tactile-btn px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              autoSpeak ? 'bg-yellow text-ink' : 'bg-[#F6F7FC] text-ink'
            }`}
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            Auto-speak {autoSpeak ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Chat Transcript Card */}
      <div className="tactile-card-lg bg-surface flex flex-col h-[540px] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {messages.length === 0 && (
            <div className="text-center max-w-lg mx-auto py-6 space-y-4">
              <h2 className="text-xl font-extrabold text-ink">
                Ask anything — by voice, text, or image
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => handleSend(p)}
                    className="tactile-btn bg-[#F6F7FC] text-ink p-3 text-xs font-bold text-left cursor-pointer"
                  >
                    “{p}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl border-3 border-ink px-4 py-3 text-sm font-medium leading-relaxed shadow-[0_4px_0_#17123A] ${
                    isUser ? 'bg-sky text-ink' : 'bg-[#F6F7FC] text-ink'
                  }`}
                >
                  {isUser ? msg.content : <MarkdownText text={msg.content} />}
                  {!isUser && (
                    <div className="mt-2 pt-2 border-t border-ink/15 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-muted">
                        {msg.isDemo ? 'Demo response' : 'Sarvam Tutor'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onVisualize?.({
                              sourceType: 'tutor',
                              sourceId: msg.id,
                              title: `Tutor: ${currentLesson?.title || course?.skill || 'Concept'}`,
                              skill: course?.skill || '',
                              level: course?.level || 'Beginner',
                              content: msg.content,
                              targetLanguage: 'auto',
                            })
                          }
                          className="tactile-btn inline-flex items-center gap-1 text-xs font-extrabold text-ink bg-sky px-3 py-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Visualize It
                        </button>
                        <button
                          type="button"
                          onClick={() => speakText(msg.content, msg.id)}
                          className="tactile-btn inline-flex items-center gap-1 text-xs font-extrabold text-ink bg-yellow px-3 py-1 cursor-pointer"
                        >
                          {playingId === msg.id ? (
                            <>
                              <Square className="w-3 h-3 fill-ink" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" /> Play
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {lastToolEvents.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {lastToolEvents.map((ev, i) => (
                <span
                  key={i}
                  className="inline-flex items-center gap-1.5 rounded-full bg-yellow/35 border-2 border-ink px-3 py-1 text-xs font-extrabold text-ink"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  {ev.name}: {ev.summary}
                </span>
              ))}
            </div>
          )}

          {generatedQuiz && (
            <div className="rounded-2xl border-3 border-ink bg-green/20 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold text-ink flex items-center gap-1.5">
                  <Award className="w-4 h-4" />
                  Quiz Ready: {generatedQuiz.title}
                </div>
                <div className="text-xs font-semibold text-muted">
                  {generatedQuiz.questions?.length} questions targeting your focus topics
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenCreatedQuiz?.(generatedQuiz)}
                className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Open Quiz
              </button>
            </div>
          )}

          {pendingRoadmap && (
            <div className="rounded-2xl border-3 border-ink bg-sky/45 p-4 space-y-3">
              <div className="text-sm font-extrabold text-ink">
                Confirm Roadmap Update?
              </div>
              <p className="text-xs font-semibold text-ink">{pendingRoadmap.summary}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleConfirmRoadmap}
                  disabled={applyingRoadmap}
                  className="tactile-btn bg-green text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {applyingRoadmap ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  )}
                  Confirm & Update Roadmap
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRoadmap(null)}
                  className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {pendingUserMsg && (
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl border-3 border-ink px-4 py-3 text-sm font-medium leading-relaxed shadow-[0_4px_0_#17123A] bg-sky text-ink">
                {pendingUserMsg.content}
              </div>
            </div>
          )}

          {streamingText && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl border-3 border-ink px-4 py-3 text-sm font-medium leading-relaxed shadow-[0_4px_0_#17123A] bg-[#F6F7FC] text-ink">
                <MarkdownText text={streamingText} />
                <span className="inline-block w-2 h-4 ml-1 align-middle bg-violet animate-pulse" aria-hidden="true" />
              </div>
            </div>
          )}

          {sending && !streamingText && (
            <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-ink bg-yellow/30 px-4 py-2.5 text-xs font-extrabold text-ink">
              <Loader2 className="w-4 h-4 animate-spin" />
              Thinking...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <div className="p-4 border-t-3 border-ink bg-[#F6F7FC] space-y-2">
          {notice && (
            <div className="rounded-xl bg-yellow/40 border-2 border-ink px-3 py-2 text-xs font-bold text-ink">
              {notice}
            </div>
          )}

          {visionContext && (
            <div className="rounded-2xl bg-sky/45 border-2 border-ink px-3 py-2 flex items-start justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-extrabold text-ink">
                  Attached from {visionFilename || 'image'} (Sarvam Vision):
                </div>
                <div className="text-muted font-medium truncate">{visionContext}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVisionContext('');
                  setVisionFilename('');
                }}
                aria-label="Remove extracted image text"
                className="p-1 rounded-lg hover:bg-surface cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              onChange={handleVisionSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={extractingVision}
              title="Snap your doubt (upload image for Sarvam Vision OCR)"
              aria-label="Upload image to extract text with Sarvam Vision"
              className="tactile-btn bg-sky text-ink px-3 py-3 text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {extractingVision ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Snap Doubt</span>
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a follow-up question..."
              className="focus-ink tactile-input flex-1 min-w-0 px-4 py-3 text-sm font-bold text-ink"
            />
            <button
              type="submit"
              disabled={sending || (!input.trim() && !visionContext)}
              className="tactile-btn bg-yellow text-ink px-5 py-3 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
