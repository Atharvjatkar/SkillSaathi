import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Sparkles,
  Loader2,
  AlertCircle,
  Maximize2,
  Minimize2,
  Captions,
  RefreshCw,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api/client.js';
import { buildCumulativeFrames } from '../utils/visualizerLayout.js';
import VisualizerStage from './VisualizerStage.jsx';

const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

const SPEED_OPTIONS = [0.85, 1.0, 1.25, 1.5];

function base64ToBlobUrl(audioBase64, mimeType = 'audio/wav') {
  const bytes = atob(audioBase64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i += 1) {
    arr[i] = bytes.charCodeAt(i);
  }
  const blob = new Blob([arr], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function unlockAudioEl(el) {
  if (!el) return;
  try {
    el.onended = null;
    el.onerror = null;
    el.muted = true;
    el.src = SILENT_WAV_DATA_URI;
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        if (el.src === SILENT_WAV_DATA_URI) {
          el.pause();
        }
        el.muted = false;
      }).catch(() => {
        el.muted = false;
      });
    } else {
      el.muted = false;
    }
  } catch {
    // Ignore environments without HTMLAudioElement playback
  }
}

export default function VisualizerModal({
  open,
  onClose,
  request,
  learnerLanguage = 'en-IN',
  languages = [],
  sarvamConfigured = false,
  sharedAudio,
}) {
  const [selectedLearnerLang, setSelectedLearnerLang] = useState(learnerLanguage);
  const [selectedTargetLang, setSelectedTargetLang] = useState('auto');
  const [customTargetLang, setCustomTargetLang] = useState('');

  const [outline, setOutline] = useState(null);
  const [cacheKey, setCacheKey] = useState('');
  const [sectionStatus, setSectionStatus] = useState({}); // { key: 'pending'|'generating'|'ready'|'failed' }
  const [scenes, setScenes] = useState([]);
  const [isCachedResult, setIsCachedResult] = useState(false);

  const [planning, setPlanning] = useState(false);
  const [fatalError, setFatalError] = useState('');
  const [failedSection, setFailedSection] = useState(null); // { section, error }

  // Player state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [showCaptions, setShowCaptions] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [ttsStatus, setTtsStatus] = useState('idle'); // idle | loading | playing
  const [audioNotice, setAudioNotice] = useState('');
  const [activeSpeechPartIdx, setActiveSpeechPartIdx] = useState(0);
  const [sceneProgress, setSceneProgress] = useState(1);
  const [isCompactViewport, setIsCompactViewport] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const modalCardRef = useRef(null);
  const fallbackAudioRef = useRef(null);
  const currentBlobUrlRef = useRef(null);
  const timerRef = useRef(null);
  const playbackTokenRef = useRef(0);
  const genSeqRef = useRef(0);
  const ttsCacheRef = useRef(new Map());
  const scenesRef = useRef(scenes);
  const sectionStatusRef = useRef(sectionStatus);
  const waitingForNextSectionRef = useRef(false);

  useEffect(() => {
    scenesRef.current = scenes;
  }, [scenes]);

  useEffect(() => {
    sectionStatusRef.current = sectionStatus;
  }, [sectionStatus]);

  const getAudioEl = useCallback(() => {
    if (sharedAudio) return sharedAudio;
    if (!fallbackAudioRef.current) fallbackAudioRef.current = new Audio();
    return fallbackAudioRef.current;
  }, [sharedAudio]);

  const stopPlaybackResources = useCallback(() => {
    playbackTokenRef.current += 1;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    const el = sharedAudio || fallbackAudioRef.current;
    if (el) {
      el.ontimeupdate = null;
      el.onended = null;
      el.onerror = null;
      el.pause();
    }
    if (currentBlobUrlRef.current) {
      URL.revokeObjectURL(currentBlobUrlRef.current);
      currentBlobUrlRef.current = null;
    }
    setTtsStatus('idle');
    setActiveSpeechPartIdx(0);
  }, [sharedAudio]);

  const preloadSceneAudio = useCallback((scene) => {
    if (!sarvamConfigured || !scene?.speechParts) return;
    for (const part of scene.speechParts) {
      if (!part?.ttsSupported || !part.text) continue;
      const key = `${part.languageCode}::${part.text}`;
      if (!ttsCacheRef.current.has(key)) {
        const promise = api
          .synthesizeSpeech({
            text: part.text,
            languageCode: part.languageCode,
            pace: 1.0,
          })
          .catch((err) => {
            ttsCacheRef.current.delete(key);
            throw err;
          });
        ttsCacheRef.current.set(key, promise);
      }
    }
  }, [sarvamConfigured]);

  const fetchAudioPart = useCallback(
    (part) => {
      const key = `${part.languageCode}::${part.text}`;
      if (ttsCacheRef.current.has(key)) {
        return ttsCacheRef.current.get(key);
      }
      const promise = api
        .synthesizeSpeech({
          text: part.text,
          languageCode: part.languageCode,
          pace: 1.0,
        })
        .catch((err) => {
          ttsCacheRef.current.delete(key);
          throw err;
        });
      ttsCacheRef.current.set(key, promise);
      return promise;
    },
    []
  );

  // Sync learnerLanguage + targetLanguage defaults when modal opens on a new request
  useEffect(() => {
    if (!open) return;
    setSelectedLearnerLang(learnerLanguage);
    setSelectedTargetLang(request?.targetLanguage || 'auto');
    setCustomTargetLang('');
  }, [open, learnerLanguage, request?.sourceId, request?.title, request?.targetLanguage]);

  const runRemainingSections = useCallback(
    async ({
      seq,
      activeKey,
      activeOutline,
      startIdx,
      initialScenes,
      reqContext,
      forceFlag,
    }) => {
      let accumulatedScenes = [...initialScenes];
      const existingIds = new Set();
      accumulatedScenes.forEach((sc) =>
        (sc.elements || []).forEach((el) => existingIds.add(el.id))
      );

      for (let idx = startIdx; idx < activeOutline.sections.length; idx += 1) {
        if (genSeqRef.current !== seq) return;
        const sec = activeOutline.sections[idx];
        setSectionStatus((prev) => ({ ...prev, [sec.key]: 'generating' }));
        setFailedSection(null);

        const priorSummary = accumulatedScenes
          .slice(-3)
          .map((s) => `${s.sectionTitle}: ${s.title}`)
          .join(' | ');

        try {
          const secRes = await api.generateVisualizationSection({
            cacheKey: activeKey,
            sectionKey: sec.key,
            force: forceFlag,
            outline: activeOutline,
            context: reqContext,
            priorSummary,
            existingElementIds: [...existingIds].slice(-12),
          });
          if (genSeqRef.current !== seq) return;

          const newScenes = secRes.scenes || [];
          newScenes.forEach((sc) => {
            (sc.elements || []).forEach((el) => existingIds.add(el.id));
            preloadSceneAudio(sc);
          });

          accumulatedScenes = [...accumulatedScenes, ...newScenes];
          setScenes(accumulatedScenes);
          setSectionStatus((prev) => ({ ...prev, [sec.key]: 'ready' }));

          // Start playback immediately once the very first section is ready
          if (idx === 0 && newScenes.length > 0) {
            setCurrentIndex(0);
            setIsPlaying(true);
          }
        } catch (err) {
          if (genSeqRef.current !== seq) return;
          setSectionStatus((prev) => ({ ...prev, [sec.key]: 'failed' }));
          setFailedSection({
            section: sec,
            index: idx,
            error: err?.message || `Could not generate "${sec.title}".`,
            outline: activeOutline,
            cacheKey: activeKey,
            context: reqContext,
            accumulatedScenes,
          });
          return;
        }
      }
    },
    [preloadSceneAudio]
  );

  const startExplainerPipeline = useCallback(
    async ({ force = false, langOverride, targetOverride } = {}) => {
      if (!open || !request) return;
      const seq = ++genSeqRef.current;
      stopPlaybackResources();
      setIsPlaying(false);
      setFatalError('');
      setFailedSection(null);
      setAudioNotice('');
      setScenes([]);
      setCurrentIndex(0);
      setOutline(null);
      setSectionStatus({});
      setIsCachedResult(false);

      if (!sarvamConfigured) {
        return;
      }

      const effectiveLearnerLang = langOverride || selectedLearnerLang;
      const effectiveTarget =
        (targetOverride ?? selectedTargetLang) === 'custom'
          ? customTargetLang.trim() || 'auto'
          : targetOverride ?? selectedTargetLang;

      const reqContext = {
        sourceType: request.sourceType || 'lesson',
        sourceId: request.sourceId || request.title || 'viz',
        title: request.title || 'Concept Explainer',
        skill: request.skill || '',
        level: request.level || 'Beginner',
        content: request.content || request.title || '',
      };

      setPlanning(true);
      try {
        const planRes = await api.planVisualizationOutline({
          ...reqContext,
          learnerLanguage: effectiveLearnerLang,
          targetLanguage: effectiveTarget,
          force,
        });
        if (genSeqRef.current !== seq) return;

        const nextOutline = planRes.outline;
        const nextKey = planRes.cacheKey;
        setOutline(nextOutline);
        setCacheKey(nextKey);
        setPlanning(false);

        const initialStatuses = {};
        nextOutline.sections.forEach((s) => {
          initialStatuses[s.key] = 'pending';
        });

        // If full explainer was cached in SQLite, hydrate all sections immediately
        if (planRes.cached && planRes.cachedSections) {
          const allScenes = [];
          nextOutline.sections.forEach((s) => {
            const arr = planRes.cachedSections[s.key] || [];
            allScenes.push(...arr);
            initialStatuses[s.key] = arr.length > 0 ? 'ready' : 'pending';
          });
          setSectionStatus(initialStatuses);
          setScenes(allScenes);
          setIsCachedResult(true);
          if (allScenes.length > 0) {
            preloadSceneAudio(allScenes[0]);
            if (allScenes[1]) preloadSceneAudio(allScenes[1]);
            setCurrentIndex(0);
            setIsPlaying(true);
          }
          return;
        }

        setSectionStatus(initialStatuses);

        // Generate Section 1 first, start playback, then generate 2..5 in background
        await runRemainingSections({
          seq,
          activeKey: nextKey,
          activeOutline: nextOutline,
          startIdx: 0,
          initialScenes: [],
          reqContext,
          forceFlag: force,
        });
      } catch (err) {
        if (genSeqRef.current !== seq) return;
        setPlanning(false);
        setFatalError(err?.message || 'Could not start explainer generation.');
      }
    },
    [
      open,
      request,
      sarvamConfigured,
      selectedLearnerLang,
      selectedTargetLang,
      customTargetLang,
      stopPlaybackResources,
      preloadSceneAudio,
      runRemainingSections,
    ]
  );

  // Trigger fresh load when opened or request switches
  useEffect(() => {
    if (!open || !request) {
      genSeqRef.current += 1;
      stopPlaybackResources();
      setIsPlaying(false);
      return;
    }
    startExplainerPipeline({
      force: false,
      langOverride: learnerLanguage,
      targetOverride: request.targetLanguage || 'auto',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request?.sourceId, request?.title, request?.content]);

  // Track viewport width for compact 360px SVG layout + Escape/Fullscreen listeners
  useEffect(() => {
    const onResize = () => {
      setIsCompactViewport(window.innerWidth < 640);
    };
    window.addEventListener('resize', onResize);
    if (!open) return () => window.removeEventListener('resize', onResize);

    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        onClose?.();
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => () => stopPlaybackResources(), [stopPlaybackResources]);

  const frames = useMemo(() => buildCumulativeFrames(scenes), [scenes]);
  const activeFrame = frames[currentIndex] || null;
  const activeScene = scenes[currentIndex] || null;

  // If playback caught up to the end of loaded sections while waiting on background generation,
  // resume advancing without interrupting currently playing scenes.
  useEffect(() => {
    if (waitingForNextSectionRef.current && isPlaying && scenes.length - 1 > currentIndex) {
      waitingForNextSectionRef.current = false;
      setCurrentIndex((i) => i + 1);
    }
  }, [scenes.length, isPlaying, currentIndex]);

  // Preload next scene's audio whenever currentIndex moves
  useEffect(() => {
    if (!open || !scenes.length) return;
    if (scenes[currentIndex]) preloadSceneAudio(scenes[currentIndex]);
    if (scenes[currentIndex + 1]) preloadSceneAudio(scenes[currentIndex + 1]);
  }, [open, currentIndex, scenes, preloadSceneAudio]);

  // Audio playback engine synced across each scene's speechParts
  useEffect(() => {
    if (!open || !activeScene) return undefined;
    if (!isPlaying) {
      setSceneProgress(1);
      return undefined;
    }

    stopPlaybackResources();
    setSceneProgress(0.05);
    const token = playbackTokenRef.current;

    const advanceToNext = () => {
      if (playbackTokenRef.current !== token) return;
      const totalNow = scenesRef.current.length;
      if (currentIndex < totalNow - 1) {
        waitingForNextSectionRef.current = false;
        setCurrentIndex((i) => i + 1);
      } else {
        const stillWorking = Object.values(sectionStatusRef.current).some(
          (st) => st === 'generating' || st === 'pending'
        );
        if (stillWorking) {
          waitingForNextSectionRef.current = true;
        } else {
          waitingForNextSectionRef.current = false;
          setIsPlaying(false);
        }
      }
    };

    const waitTimerWithProgress = (ms, baseFrac, spanFrac) =>
      new Promise((resolve) => {
        const dur = Math.max(1200, ms);
        const start = performance.now();
        const tick = () => {
          if (playbackTokenRef.current !== token) return resolve();
          const p = Math.min(1, (performance.now() - start) / dur);
          setSceneProgress(baseFrac + p * spanFrac);
          if (p >= 1) resolve();
          else timerRef.current = setTimeout(tick, 90);
        };
        timerRef.current = setTimeout(tick, 90);
      });

    (async () => {
      const parts = activeScene.speechParts?.length
        ? activeScene.speechParts
        : [
            {
              text: activeScene.caption,
              languageCode: outline?.learnerLanguage?.code || selectedLearnerLang,
              languageName: outline?.learnerLanguage?.name || 'Selected language',
              ttsSupported: true,
            },
          ];

      for (let pIdx = 0; pIdx < parts.length; pIdx += 1) {
        if (playbackTokenRef.current !== token) return;
        const part = parts[pIdx];
        const baseFrac = pIdx / parts.length;
        const spanFrac = 1 / parts.length;
        setActiveSpeechPartIdx(pIdx);
        setSceneProgress(Math.max(0.05, baseFrac));

        if (!sarvamConfigured || !part.ttsSupported) {
          setTtsStatus('idle');
          setAudioNotice(
            !sarvamConfigured
              ? 'Needs Sarvam API for voice narration.'
              : `Audio isn't available for ${part.languageName || part.languageCode} — showing text captions.`
          );
          await waitTimerWithProgress(
            (Math.max(2000, part.text.length * 52)) / playbackSpeed,
            baseFrac,
            spanFrac
          );
          continue;
        }

        try {
          setTtsStatus('loading');
          const res = await fetchAudioPart(part);
          if (playbackTokenRef.current !== token) return;
          if (!res?.audioBase64) throw new Error('Empty Bulbul audio returned');

          const url = base64ToBlobUrl(res.audioBase64, res.mimeType || 'audio/wav');
          if (playbackTokenRef.current !== token) {
            URL.revokeObjectURL(url);
            return;
          }

          const audio = getAudioEl();
          audio.ontimeupdate = null;
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.muted = false;
          audio.playbackRate = playbackSpeed;
          audio.src = url;
          currentBlobUrlRef.current = url;
          setTtsStatus('playing');
          setAudioNotice('');

          await new Promise((resolve, reject) => {
            audio.ontimeupdate = () => {
              if (playbackTokenRef.current !== token) return;
              if (audio.duration > 0) {
                const frac = Math.min(1, audio.currentTime / audio.duration);
                setSceneProgress(baseFrac + frac * spanFrac);
              }
            };
            audio.onended = () => {
              setSceneProgress(baseFrac + spanFrac);
              resolve();
            };
            audio.onerror = () => reject(new Error('Audio element decode error'));
            const playPromise = audio.play();
            if (playPromise && typeof playPromise.catch === 'function') {
              playPromise.catch(reject);
            }
          });

          audio.ontimeupdate = null;
          if (currentBlobUrlRef.current === url) {
            URL.revokeObjectURL(url);
            currentBlobUrlRef.current = null;
          }
        } catch (err) {
          if (playbackTokenRef.current !== token) return;
          setTtsStatus('idle');
          setAudioNotice(
            `${err?.message || 'Voice playback unavailable'} — continuing with timed captions.`
          );
          await waitTimerWithProgress(
            (Math.max(2200, part.text.length * 50)) / playbackSpeed,
            baseFrac,
            spanFrac
          );
        }
      }

      if (playbackTokenRef.current === token) {
        setSceneProgress(1);
        setTtsStatus('idle');
        advanceToNext();
      }
    })();

    return () => {
      stopPlaybackResources();
    };
  }, [
    open,
    isPlaying,
    currentIndex,
    activeScene?.id,
    playbackSpeed,
    sarvamConfigured,
    selectedLearnerLang,
    fetchAudioPart,
    getAudioEl,
    stopPlaybackResources,
  ]);

  if (!open) return null;

  function handleRetryFailedSection() {
    if (!failedSection) return;
    const seq = ++genSeqRef.current;
    const { index, outline: savedOutline, cacheKey: savedKey, context, accumulatedScenes } = failedSection;
    runRemainingSections({
      seq,
      activeKey: savedKey,
      activeOutline: savedOutline,
      startIdx: index,
      initialScenes: accumulatedScenes,
      reqContext: context,
      forceFlag: true,
    });
  }

  function handlePlayPause() {
    if (isPlaying) {
      setIsPlaying(false);
      stopPlaybackResources();
    } else {
      unlockAudioEl(getAudioEl());
      if (currentIndex >= scenes.length - 1 && scenes.length > 0) {
        setCurrentIndex(0);
      }
      setIsPlaying(true);
    }
  }

  async function handleToggleFullscreen() {
    try {
      if (!document.fullscreenElement && modalCardRef.current?.requestFullscreen) {
        await modalCardRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  }

  const generatingCount = outline
    ? outline.sections.filter((s) => sectionStatus[s.key] === 'ready').length
    : 0;
  const isGeneratingRemaining =
    planning || Object.values(sectionStatus).some((s) => s === 'generating' || s === 'pending');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-1.5 sm:p-3 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visualizer-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={modalCardRef}
        className={`tactile-card-lg bg-surface w-full flex flex-col gap-2 sm:gap-2.5 overflow-hidden ${
          isFullscreen
            ? 'max-w-none h-full p-3 sm:p-5'
            : 'max-w-5xl h-[min(94dvh,712px)] p-2.5 sm:p-4'
        }`}
      >
        {/* Slim Responsive Header (clean 2-row on 360px mobile, single-row on desktop) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0">
          <div className="flex items-center justify-between gap-2 min-w-0 sm:flex-1">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-yellow border-3 border-ink flex items-center justify-center text-ink shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 id="visualizer-modal-title" className="text-sm sm:text-base font-extrabold text-ink truncate">
                    {outline?.title || request?.title || 'Visual Explainer'}
                  </h2>
                  {isCachedResult && (
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-green/30 border-2 border-ink text-[10px] font-extrabold text-ink shrink-0">
                      Cached
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-muted truncate">
                  {outline?.targetLanguage && outline.targetLanguage.code !== outline.learnerLanguage.code
                    ? `Explain: ${outline.learnerLanguage.name} • Target: ${outline.targetLanguage.name}`
                    : outline?.visualStyles?.length
                      ? `${outline.visualStyles.slice(0, 2).map((s) => s.replace('_', ' ')).join(' • ')}`
                      : 'Animated explainer'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Visualizer modal mobile"
              className="sm:hidden tactile-btn bg-surface hover:bg-sky/30 text-ink p-1.5 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
            <label className="text-[11px] font-extrabold text-ink flex items-center gap-1">
              <span className="hidden sm:inline">Explain:</span>
              <select
                aria-label="Explanation language"
                value={selectedLearnerLang}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setSelectedLearnerLang(nextLang);
                  startExplainerPipeline({ force: false, langOverride: nextLang });
                }}
                className="tactile-input px-1.5 py-0.5 text-[11px] font-bold text-ink max-w-[96px]"
              >
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-[11px] font-extrabold text-ink flex items-center gap-1">
              <span className="hidden sm:inline">Learn:</span>
              <select
                aria-label="Target language being learned"
                value={selectedTargetLang}
                onChange={(e) => {
                  const nextT = e.target.value;
                  setSelectedTargetLang(nextT);
                  if (nextT !== 'custom') {
                    startExplainerPipeline({ force: false, targetOverride: nextT });
                  }
                }}
                className="tactile-input px-1.5 py-0.5 text-[11px] font-bold text-ink max-w-[92px]"
              >
                <option value="auto">Auto</option>
                {languages.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
                <option value="custom">Other...</option>
              </select>
            </label>

            {selectedTargetLang === 'custom' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  startExplainerPipeline({ force: false, targetOverride: customTargetLang || 'auto' });
                }}
                className="inline-flex items-center gap-1"
              >
                <input
                  type="text"
                  value={customTargetLang}
                  onChange={(e) => setCustomTargetLang(e.target.value)}
                  placeholder="French"
                  className="tactile-input px-1.5 py-0.5 text-[11px] font-bold w-16"
                />
                <button
                  type="submit"
                  className="tactile-btn bg-yellow text-ink px-1.5 py-0.5 text-[11px] font-extrabold cursor-pointer"
                >
                  Go
                </button>
              </form>
            )}

            {sarvamConfigured && (
              <button
                type="button"
                onClick={() => startExplainerPipeline({ force: true })}
                title="Regenerate explainer"
                className="tactile-btn bg-surface text-ink p-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${planning ? 'animate-spin' : ''}`} />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="Toggle fullscreen"
              className="tactile-btn bg-surface text-ink p-1.5 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Visualizer modal"
              className="hidden sm:inline-flex tactile-btn bg-surface hover:bg-sky/30 text-ink p-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Demo Mode State */}
        {!sarvamConfigured && (
          <div className="rounded-2xl border-3 border-ink bg-yellow/30 p-5 space-y-2 my-auto">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 text-ink shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-ink">Needs Sarvam API</h3>
                <p className="text-sm font-semibold text-ink leading-relaxed">
                  Multi-scene narrated explainers use <strong>sarvam-105b</strong> for scene
                  planning and <strong>bulbul:v4-flash</strong> for voice narration. Add your{' '}
                  <code>SARVAM_API_KEY</code> in <code>.env</code> to enable Visualize It.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Slim 5-Section Progress Bar Strip */}
        {sarvamConfigured && outline && (
          <div className="shrink-0 space-y-1">
            <div className="grid grid-cols-5 gap-1.5">
              {outline.sections.map((sec) => {
                const st = sectionStatus[sec.key] || 'pending';
                const firstSceneIdx = scenes.findIndex((sc) => sc.sectionKey === sec.key);
                const barCls =
                  st === 'ready'
                    ? 'bg-green'
                    : st === 'generating'
                      ? 'bg-yellow animate-pulse'
                      : st === 'failed'
                        ? 'bg-pink'
                        : 'bg-[#E6E8F4]';
                return (
                  <button
                    key={sec.key}
                    type="button"
                    disabled={firstSceneIdx < 0}
                    title={sec.title}
                    onClick={() => {
                      if (firstSceneIdx >= 0) setCurrentIndex(firstSceneIdx);
                    }}
                    className={`h-2 rounded-full border border-ink transition-colors ${barCls} ${
                      firstSceneIdx >= 0 ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  />
                );
              })}
            </div>
            {(isGeneratingRemaining || failedSection) && (
              <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold px-0.5">
                {failedSection ? (
                  <span className="text-ink truncate">
                    Failed: “{failedSection.section.title}” — finished scenes still playable.
                  </span>
                ) : (
                  <span className="text-violet truncate">
                    {planning
                      ? 'Planning outline...'
                      : `Building sections (${generatingCount}/${outline.sections.length})...`}
                  </span>
                )}
                {failedSection && (
                  <button
                    type="button"
                    onClick={handleRetryFailedSection}
                    className="tactile-btn bg-pink text-white px-2.5 py-0.5 text-[11px] font-extrabold shrink-0 cursor-pointer"
                  >
                    Retry {failedSection.section.title}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Fatal Error Banner */}
        {fatalError && (
          <div className="rounded-2xl border-3 border-ink bg-pink/20 p-4 flex flex-wrap items-center justify-between gap-3 my-auto">
            <div className="text-xs font-extrabold text-ink">{fatalError}</div>
            <button
              type="button"
              onClick={() => startExplainerPipeline({ force: true })}
              className="tactile-btn bg-yellow text-ink px-3.5 py-1.5 text-xs font-extrabold cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Initial Section Loading State */}
        {sarvamConfigured && !fatalError && scenes.length === 0 && (
          <div className="flex-1 min-h-0 rounded-2xl border-3 border-ink bg-[#F6F7FC] p-6 flex flex-col items-center justify-center text-center gap-2.5">
            <Loader2 className="w-8 h-8 animate-spin text-violet" />
            <div className="text-sm font-extrabold text-ink">
              {planning
                ? 'Reading content & designing visuals...'
                : 'Building opening scenes so playback starts immediately...'}
            </div>
          </div>
        )}

        {/* Animated Flex Stage (scales cleanly to fit 1366x768 & 360x800 without scroll) */}
        {activeFrame && (
          <VisualizerStage
            frame={activeFrame}
            sceneCount={scenes.length}
            currentIndex={currentIndex}
            sceneProgress={sceneProgress}
            isPlaying={isPlaying}
            compact={isCompactViewport}
          />
        )}

        {/* Compact Subtitle Caption Bar */}
        {activeScene && showCaptions && (
          <div className="shrink-0 rounded-2xl border-2 border-ink bg-surface px-3 py-1.5 space-y-0.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold text-violet">
              <span className="inline-flex items-center gap-1 truncate">
                {ttsStatus === 'playing' ? (
                  <Volume2 className="w-3 h-3 text-pink shrink-0" />
                ) : ttsStatus === 'loading' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-violet shrink-0" />
                ) : (
                  <VolumeX className="w-3 h-3 text-muted shrink-0" />
                )}
                {activeScene.speechParts?.[activeSpeechPartIdx]?.languageName || 'Caption'}
              </span>
              {audioNotice && (
                <span className="text-[10px] font-bold text-ink bg-yellow/35 border border-ink rounded-full px-2 py-0.5 truncate max-w-[65%]">
                  {audioNotice}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-ink leading-snug line-clamp-2">
              {activeScene.caption}
            </p>
          </div>
        )}

        {/* Compact YouTube-Style Control Bar */}
        {scenes.length > 0 && (
          <div className="shrink-0 space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] font-mono font-extrabold text-ink shrink-0">
                {currentIndex + 1}/{scenes.length}
              </span>
              <input
                type="range"
                aria-label="Seek explainer scene"
                min={0}
                max={Math.max(0, scenes.length - 1)}
                value={currentIndex}
                onChange={(e) => setCurrentIndex(Number(e.target.value))}
                className="flex-1 accent-[#5B2EE5] cursor-pointer h-2"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="tactile-btn bg-green text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    stopPlaybackResources();
                    unlockAudioEl(getAudioEl());
                    setCurrentIndex(0);
                    setIsPlaying(true);
                  }}
                  aria-label="Replay explainer"
                  className="tactile-btn bg-sky text-ink p-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Previous scene"
                  disabled={currentIndex <= 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="tactile-btn bg-surface text-ink p-1.5 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  aria-label="Next scene"
                  disabled={currentIndex >= scenes.length - 1}
                  onClick={() => setCurrentIndex((i) => Math.min(scenes.length - 1, i + 1))}
                  className="tactile-btn bg-yellow text-ink p-1.5 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 bg-[#F2F3FA] border-2 border-ink rounded-xl p-0.5">
                  {SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`px-1.5 py-0.5 rounded-lg text-[10.5px] font-extrabold cursor-pointer ${
                        playbackSpeed === spd ? 'bg-ink text-white' : 'text-ink'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowCaptions((v) => !v)}
                  aria-pressed={showCaptions}
                  className={`tactile-btn px-2.5 py-1 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                    showCaptions ? 'bg-yellow text-ink' : 'bg-surface text-ink'
                  }`}
                >
                  <Captions className="w-3.5 h-3.5" />
                  CC
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
