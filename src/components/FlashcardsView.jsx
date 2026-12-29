import React, { useEffect, useMemo, useState } from 'react';
import {
  Layers,
  RotateCw,
  Sparkles,
  Trash2,
  Plus,
  CheckCircle2,
  HelpCircle,
  Clock,
} from 'lucide-react';

const SOURCE_FILTERS = ['All', 'Lesson', 'Quiz Mistake', 'Manual'];

const SM2_RATINGS = [
  { key: 'again', label: 'Again', btnClass: 'bg-pink text-white' },
  { key: 'hard', label: 'Hard', btnClass: 'bg-yellow text-ink' },
  { key: 'good', label: 'Good', btnClass: 'bg-sky text-ink' },
  { key: 'easy', label: 'Easy', btnClass: 'bg-green text-ink' },
];

function isCardDue(card, now = new Date()) {
  if (!card?.dueAt) return true;
  const dueDate = new Date(card.dueAt);
  if (Number.isNaN(dueDate.getTime())) return true;
  return dueDate <= now;
}

function isCardMastered(card) {
  return (card?.repetitions ?? 0) >= 2 && (card?.intervalDays ?? 0) >= 4;
}

function normalizeSource(source) {
  const raw = String(source || '').trim().toLowerCase();
  if (raw.includes('quiz') || raw.includes('mistake')) return 'Quiz Mistake';
  if (raw === 'manual' || raw === 'custom') return 'Manual';
  if (raw === 'lesson' || raw === 'ai') return 'Lesson';
  return source ? String(source) : 'Manual';
}

function getSourceBadgeClass(sourceLabel) {
  if (sourceLabel === 'Quiz Mistake') return 'bg-pink text-white';
  if (sourceLabel === 'Lesson') return 'bg-sky text-ink';
  return 'bg-yellow text-ink';
}

function formatDueBadge(card, now = new Date()) {
  if (isCardDue(card, now)) return 'Due now';
  const dueDate = new Date(card.dueAt);
  const diffDays = Math.max(1, Math.ceil((dueDate.getTime() - now.getTime()) / 86400000));
  if (diffDays === 1) return 'Tomorrow';
  return `In ${diffDays}d`;
}

export default function FlashcardsView({
  course = null,
  courses = [],
  lessonProgress = {},
  flashcards = [],
  language = 'en-IN',
  onRefreshFlashcards,
  onReviewCard,
  onGenerateFromLesson,
  onCreateManualCard,
  onDeleteCard,
  onCreateCourse,
}) {
  const [mode, setMode] = useState('due'); // 'due' | 'all' | 'generate'
  const [dueIndex, setDueIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState('All');
  const [courseFilter, setCourseFilter] = useState('all');
  const [deletingId, setDeletingId] = useState(null);

  const [selectedLessonId, setSelectedLessonId] = useState('');
  const [generatingLesson, setGeneratingLesson] = useState(false);

  const [manualCourseId, setManualCourseId] = useState(course?.id || courses[0]?.id || '');
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualHint, setManualHint] = useState('');
  const [creatingManual, setCreatingManual] = useState(false);

  const [notice, setNotice] = useState(null);

  const courseLessons = useMemo(() => {
    if (!course?.modules?.length) return [];
    return course.modules.flatMap((mod) =>
      (mod.lessons || []).map((lesson) => ({
        ...lesson,
        moduleTitle: mod.title || '',
      }))
    );
  }, [course]);

  const courseMap = useMemo(() => {
    const map = new Map();
    for (const c of courses) {
      if (c?.id) map.set(c.id, c);
    }
    if (course?.id) map.set(course.id, course);
    return map;
  }, [courses, course]);

  useEffect(() => {
    if (!courseLessons.length) {
      setSelectedLessonId('');
      return;
    }
    setSelectedLessonId((prev) =>
      courseLessons.some((l) => l.id === prev) ? prev : courseLessons[0].id
    );
  }, [courseLessons]);

  useEffect(() => {
    if (course?.id) {
      setManualCourseId((prev) => prev || course.id);
    } else if (courses[0]?.id) {
      setManualCourseId((prev) => prev || courses[0].id);
    }
  }, [course, courses]);

  const now = new Date();
  const dueCards = useMemo(() => flashcards.filter((c) => isCardDue(c, now)), [flashcards]);
  const masteredCount = useMemo(
    () => flashcards.filter((c) => isCardMastered(c)).length,
    [flashcards]
  );

  const safeDueIndex = dueCards.length ? Math.min(dueIndex, dueCards.length - 1) : 0;
  const activeDueCard = dueCards[safeDueIndex] || null;

  useEffect(() => {
    setFlipped(false);
    setShowHint(false);
  }, [activeDueCard?.id]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flashcards.filter((card) => {
      const sourceLabel = normalizeSource(card.source);
      if (sourceFilter !== 'All' && sourceLabel !== sourceFilter) return false;
      if (courseFilter !== 'all' && card.courseId !== courseFilter) return false;
      if (!q) return true;
      return (
        String(card.front || '').toLowerCase().includes(q) ||
        String(card.back || '').toLowerCase().includes(q) ||
        String(card.hint || '').toLowerCase().includes(q) ||
        sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [flashcards, searchQuery, sourceFilter, courseFilter]);

  async function handleRefresh() {
    if (!onRefreshFlashcards || refreshing) return;
    setRefreshing(true);
    setNotice(null);
    try {
      await onRefreshFlashcards();
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Could not refresh flashcards.' });
    } finally {
      setRefreshing(false);
    }
  }

  async function handleRateCard(ratingKey) {
    if (!activeDueCard || !onReviewCard || reviewing) return;
    const reviewedId = activeDueCard.id;
    setReviewing(true);
    setNotice(null);
    try {
      await onReviewCard(reviewedId, ratingKey);
      setFlipped(false);
      setShowHint(false);
      setDueIndex((prev) => (dueCards.length > 1 ? prev % dueCards.length : 0));
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Could not save your review.' });
    } finally {
      setReviewing(false);
    }
  }

  async function handleDelete(cardId) {
    if (!onDeleteCard || deletingId) return;
    setDeletingId(cardId);
    setNotice(null);
    try {
      await onDeleteCard(cardId);
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Could not delete flashcard.' });
    } finally {
      setDeletingId(null);
    }
  }

  async function handleGenerateFromLesson() {
    if (!course?.id || !selectedLessonId || !onGenerateFromLesson || generatingLesson) return;
    setGeneratingLesson(true);
    setNotice(null);
    try {
      await onGenerateFromLesson(course.id, selectedLessonId);
      const lessonTitle =
        courseLessons.find((l) => l.id === selectedLessonId)?.title || 'the lesson';
      setNotice({
        type: 'success',
        text: `Flashcards generated from "${lessonTitle}"! Ready to review.`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Failed to generate flashcards.' });
    } finally {
      setGeneratingLesson(false);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!onCreateManualCard || creatingManual) return;
    const front = manualFront.trim();
    const back = manualBack.trim();
    const hint = manualHint.trim();
    if (!front || !back) {
      setNotice({ type: 'error', text: 'Please enter both a front prompt and a back answer.' });
      return;
    }

    setCreatingManual(true);
    setNotice(null);
    try {
      await onCreateManualCard({
        courseId: manualCourseId || course?.id || null,
        front,
        back,
        hint,
      });
      setManualFront('');
      setManualBack('');
      setManualHint('');
      setNotice({ type: 'success', text: 'Custom flashcard added to your deck!' });
    } catch (err) {
      setNotice({ type: 'error', text: err?.message || 'Could not create flashcard.' });
    } finally {
      setCreatingManual(false);
    }
  }

  const activeDueSource = activeDueCard ? normalizeSource(activeDueCard.source) : 'Manual';
  const activeDueCourseTitle = activeDueCard?.courseId
    ? courseMap.get(activeDueCard.courseId)?.title
    : '';

  return (
    <section aria-label="Spaced Repetition Flashcards" className="max-w-5xl mx-auto space-y-5">
      {/* Header + Summary Strip */}
      <div className="tactile-card-lg bg-surface p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="tactile-btn bg-violet text-white p-2.5 shrink-0" aria-hidden="true">
              <Layers className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-ink truncate">
                Flashcards Deck
              </h1>
              <p className="text-xs sm:text-sm font-medium text-muted truncate">
                {course?.title ? `Active quest: ${course.title}` : 'Spaced repetition review'}
                {language ? ` · ${language}` : ''}
              </p>
            </div>
          </div>

          {onRefreshFlashcards && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="tactile-btn bg-surface text-ink px-3.5 py-2 text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          )}
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-3">
          <div className="tactile-card bg-sky px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink/75">
                Total Cards
              </p>
              <p className="text-2xl font-extrabold text-ink leading-tight">{flashcards.length}</p>
            </div>
            <Layers className="w-6 h-6 text-ink shrink-0" aria-hidden="true" />
          </div>

          <div className="tactile-card bg-yellow px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink/75">
                Due Today
              </p>
              <p className="text-2xl font-extrabold text-ink leading-tight">{dueCards.length}</p>
            </div>
            <Clock className="w-6 h-6 text-ink shrink-0" aria-hidden="true" />
          </div>

          <div className="tactile-card bg-green px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wide text-ink/80">
                Mastered
              </p>
              <p className="text-2xl font-extrabold text-ink leading-tight">{masteredCount}</p>
            </div>
            <CheckCircle2 className="w-6 h-6 text-ink shrink-0" aria-hidden="true" />
          </div>
        </div>
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Flashcard workspace modes"
        className="flex flex-wrap items-center gap-2.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'due'}
          onClick={() => setMode('due')}
          className={`tactile-btn px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer ${
            mode === 'due' ? 'bg-yellow text-ink' : 'bg-surface text-ink'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Due Today</span>
          <span className="px-2 py-0.5 rounded-full text-xs bg-ink text-white">
            {dueCards.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'all'}
          onClick={() => setMode('all')}
          className={`tactile-btn px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer ${
            mode === 'all' ? 'bg-sky text-ink' : 'bg-surface text-ink'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>All Cards</span>
          <span className="px-2 py-0.5 rounded-full text-xs bg-ink text-white">
            {flashcards.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'generate'}
          onClick={() => setMode('generate')}
          className={`tactile-btn px-4 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer ${
            mode === 'generate' ? 'bg-green text-ink' : 'bg-surface text-ink'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Generate</span>
        </button>
      </div>

      {/* Inline Notice */}
      {notice && (
        <div
          role={notice.type === 'error' ? 'alert' : 'status'}
          className={`tactile-card px-4 py-3 flex items-center justify-between gap-3 text-sm font-bold ${
            notice.type === 'error' ? 'bg-pink text-white' : 'bg-green text-ink'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="underline text-xs font-extrabold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: DUE TODAY (SPACED REVIEW DECK) */}
      {mode === 'due' && (
        <div>
          {!activeDueCard ? (
            <div className="tactile-card-lg bg-surface p-6 sm:p-10 text-center space-y-4">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full border-3 border-ink bg-green shadow-[0_4px_0_#17123A] mx-auto">
                <CheckCircle2 className="w-8 h-8 text-ink" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-ink">
                All caught up! 0 cards due right now
              </h2>
              <p className="text-sm font-medium text-muted max-w-md mx-auto">
                {flashcards.length === 0
                  ? 'Generate AI flashcards from any lesson or add a custom card to start building long-term memory.'
                  : 'Great streak! Come back later when your next cards become due, or generate fresh cards now.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setMode('generate')}
                  className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Generate Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('all')}
                  className="tactile-btn bg-sky text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Layers className="w-4 h-4" />
                  <span>All Cards ({flashcards.length})</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Deck Progress Bar */}
              <div className="tactile-card bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-extrabold text-ink">
                  Card {safeDueIndex + 1} of {dueCards.length} due
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full border-2 border-ink text-xs font-extrabold ${getSourceBadgeClass(
                      activeDueSource
                    )}`}
                  >
                    {activeDueSource}
                  </span>
                  {activeDueCourseTitle && (
                    <span className="text-xs font-bold text-muted truncate max-w-[180px]">
                      {activeDueCourseTitle}
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Card */}
              <div className="tactile-card-lg bg-surface p-5 sm:p-8 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full border-2 border-ink bg-violet text-white text-xs font-extrabold uppercase tracking-wide">
                    {flipped ? 'Answer' : 'Prompt'}
                  </span>
                  {activeDueCard.hint && !flipped && (
                    <button
                      type="button"
                      onClick={() => setShowHint((v) => !v)}
                      aria-expanded={showHint}
                      className="tactile-btn bg-surface text-ink px-3 py-1.5 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <HelpCircle className="w-4 h-4" />
                      <span>{showHint ? 'Hide hint' : 'Show hint'}</span>
                    </button>
                  )}
                </div>

                {!flipped ? (
                  <div className="space-y-4">
                    <div
                      onClick={() => setFlipped(true)}
                      className="rounded-2xl border-3 border-ink bg-sky/20 p-5 sm:p-7 min-h-[150px] flex items-center justify-center text-center cursor-pointer transition-colors hover:bg-sky/35"
                    >
                      <p className="text-lg sm:text-2xl font-extrabold text-ink whitespace-pre-wrap break-words">
                        {activeDueCard.front}
                      </p>
                    </div>

                    {showHint && activeDueCard.hint && (
                      <div className="rounded-2xl border-2 border-ink bg-yellow/30 px-4 py-3 text-sm font-bold text-ink">
                        <span className="font-extrabold">Hint: </span>
                        <span className="whitespace-pre-wrap break-words">
                          {activeDueCard.hint}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-center pt-1">
                      <button
                        type="button"
                        onClick={() => setFlipped(true)}
                        className="tactile-btn bg-yellow text-ink px-6 py-3 text-sm sm:text-base font-extrabold inline-flex items-center gap-2 cursor-pointer w-full sm:w-auto justify-center"
                      >
                        <RotateCw className="w-4 h-4" />
                        <span>Flip Card · Show Answer</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="rounded-2xl border-2 border-ink/25 bg-surface px-4 py-3">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-muted mb-1">
                        Question
                      </p>
                      <p className="text-sm sm:text-base font-bold text-ink whitespace-pre-wrap break-words">
                        {activeDueCard.front}
                      </p>
                    </div>

                    <div className="rounded-2xl border-3 border-ink bg-green/20 p-5 sm:p-6">
                      <p className="text-xs font-extrabold uppercase tracking-wide text-ink/75 mb-1.5">
                        Answer
                      </p>
                      <p className="text-base sm:text-xl font-extrabold text-ink whitespace-pre-wrap break-words">
                        {activeDueCard.back}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-extrabold text-muted">
                        How well did you recall this?
                      </p>
                      <button
                        type="button"
                        onClick={() => setFlipped(false)}
                        className="text-xs font-extrabold text-violet underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                        <span>Flip back</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {SM2_RATINGS.map((rating) => {
                        const previewText =
                          activeDueCard.previews?.[rating.key] ??
                          activeDueCard.previews?.[rating.label];
                        return (
                          <button
                            key={rating.key}
                            type="button"
                            disabled={reviewing}
                            onClick={() => handleRateCard(rating.key)}
                            className={`tactile-btn ${rating.btnClass} px-3 py-3 text-sm font-extrabold flex flex-col items-center justify-center gap-0.5 cursor-pointer`}
                          >
                            <span>{rating.label}</span>
                            {previewText && (
                              <span className="text-[11px] font-bold opacity-85">
                                {previewText}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ALL CARDS */}
      {mode === 'all' && (
        <div className="space-y-4">
          <div className="tactile-card bg-surface p-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1">
                <label htmlFor="flashcard-search" className="sr-only">
                  Search flashcards
                </label>
                <input
                  id="flashcard-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search front, back, or hint..."
                  className="tactile-input w-full px-4 py-2.5 text-sm font-bold text-ink placeholder:text-muted/70"
                />
              </div>

              {courses.length > 0 && (
                <div className="sm:w-56">
                  <label htmlFor="flashcard-course-filter" className="sr-only">
                    Filter by quest
                  </label>
                  <select
                    id="flashcard-course-filter"
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                    className="tactile-input w-full px-3 py-2.5 text-sm font-bold text-ink cursor-pointer"
                  >
                    <option value="all">All quests</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {SOURCE_FILTERS.map((src) => {
                const active = sourceFilter === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    aria-pressed={active}
                    className={`tactile-btn px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                      active ? 'bg-yellow text-ink' : 'bg-surface text-ink'
                    }`}
                  >
                    {src}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredCards.length === 0 ? (
            <div className="tactile-card bg-surface p-8 text-center space-y-3">
              <p className="text-lg font-extrabold text-ink">
                {flashcards.length === 0
                  ? 'No flashcards yet'
                  : 'No flashcards match your filters'}
              </p>
              <p className="text-sm font-medium text-muted">
                {flashcards.length === 0
                  ? 'Head to Generate to create cards from a lesson or add your own.'
                  : 'Try clearing your search text or switching source filters.'}
              </p>
              {flashcards.length === 0 && (
                <button
                  type="button"
                  onClick={() => setMode('generate')}
                  className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Go to Generate</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredCards.map((card) => {
                const sourceLabel = normalizeSource(card.source);
                const mastered = isCardMastered(card);
                const due = isCardDue(card, now);
                const cardCourse = card.courseId ? courseMap.get(card.courseId)?.title : '';

                return (
                  <article
                    key={card.id}
                    className="tactile-card bg-surface p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full border-2 border-ink text-[11px] font-extrabold ${getSourceBadgeClass(
                              sourceLabel
                            )}`}
                          >
                            {sourceLabel}
                          </span>

                          {mastered && (
                            <span className="px-2 py-0.5 rounded-full border-2 border-ink bg-green text-ink text-[11px] font-extrabold inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Mastered</span>
                            </span>
                          )}

                          <span
                            className={`px-2 py-0.5 rounded-full border-2 border-ink text-[11px] font-extrabold inline-flex items-center gap-1 ${
                              due ? 'bg-yellow text-ink' : 'bg-surface text-muted'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>{formatDueBadge(card, now)}</span>
                          </span>
                        </div>

                        {onDeleteCard && (
                          <button
                            type="button"
                            onClick={() => handleDelete(card.id)}
                            disabled={deletingId === card.id}
                            aria-label="Delete flashcard"
                            title="Delete flashcard"
                            className="tactile-btn bg-pink text-white p-1.5 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-extrabold text-ink whitespace-pre-wrap break-words">
                          {card.front}
                        </p>
                        <p className="text-xs sm:text-sm font-medium text-muted mt-1 whitespace-pre-wrap break-words">
                          {card.back}
                        </p>
                        {card.hint && (
                          <p className="text-xs font-bold text-violet mt-1.5 whitespace-pre-wrap break-words">
                            Hint: {card.hint}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t-2 border-ink/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-muted">
                      <span className="truncate max-w-[190px]">
                        {cardCourse || 'General deck'}
                      </span>
                      <span>
                        {card.repetitions || 0} reps · {card.intervalDays || 0}d interval
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GENERATE & ADD CUSTOM CARD */}
      {mode === 'generate' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* AI Lesson Generator */}
          <div className="tactile-card-lg bg-surface p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="tactile-btn bg-yellow text-ink p-2" aria-hidden="true">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-ink">
                  Generate from Lesson
                </h2>
                <p className="text-xs font-medium text-muted">
                  Pick a lesson to auto-create active-recall cards
                </p>
              </div>
            </div>

            {!course ? (
              <div className="rounded-2xl border-3 border-ink bg-sky/25 p-5 text-center space-y-3">
                <p className="text-sm font-bold text-ink">
                  No active quest selected yet. Start a quest to unlock AI lesson flashcards.
                </p>
                {onCreateCourse && (
                  <button
                    type="button"
                    onClick={onCreateCourse}
                    className="tactile-btn bg-yellow text-ink px-5 py-2.5 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Start my quest</span>
                  </button>
                )}
              </div>
            ) : courseLessons.length === 0 ? (
              <p className="text-sm font-medium text-muted">
                This quest does not have any lessons yet.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="max-h-72 overflow-y-auto pr-1 space-y-2">
                  {courseLessons.map((lesson, idx) => {
                    const selected = selectedLessonId === lesson.id;
                    const completed = Boolean(lessonProgress?.[lesson.id]?.completed);
                    return (
                      <button
                        key={lesson.id}
                        type="button"
                        onClick={() => setSelectedLessonId(lesson.id)}
                        aria-pressed={selected}
                        className={`w-full text-left tactile-btn px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer ${
                          selected ? 'bg-sky text-ink' : 'bg-surface text-ink'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-[11px] font-extrabold uppercase tracking-wide text-muted truncate">
                            {lesson.moduleTitle || `Lesson ${idx + 1}`}
                          </p>
                          <p className="text-sm font-extrabold text-ink truncate">
                            {lesson.title}
                          </p>
                        </div>
                        {completed && (
                          <span className="px-2 py-0.5 rounded-full border-2 border-ink bg-green text-ink text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Done</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={handleGenerateFromLesson}
                  disabled={!selectedLessonId || generatingLesson}
                  className="tactile-btn bg-yellow text-ink w-full px-5 py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className={`w-4 h-4 ${generatingLesson ? 'animate-pulse' : ''}`} />
                  <span>
                    {generatingLesson ? 'Generating flashcards...' : 'Generate AI Flashcards'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Manual Custom Card Form */}
          <form
            onSubmit={handleManualSubmit}
            className="tactile-card-lg bg-surface p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="tactile-btn bg-green text-ink p-2" aria-hidden="true">
                <Plus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-ink">Add Custom Card</h2>
                <p className="text-xs font-medium text-muted">
                  Create your own prompt, answer, and optional hint
                </p>
              </div>
            </div>

            {courses.length > 0 && (
              <div>
                <label
                  htmlFor="manual-card-course"
                  className="block text-xs font-extrabold uppercase tracking-wide text-ink mb-1"
                >
                  Quest
                </label>
                <select
                  id="manual-card-course"
                  value={manualCourseId}
                  onChange={(e) => setManualCourseId(e.target.value)}
                  className="tactile-input w-full px-3.5 py-2.5 text-sm font-bold text-ink cursor-pointer"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="manual-card-front"
                className="block text-xs font-extrabold uppercase tracking-wide text-ink mb-1"
              >
                Front (Question)
              </label>
              <textarea
                id="manual-card-front"
                rows={2}
                required
                value={manualFront}
                onChange={(e) => setManualFront(e.target.value)}
                placeholder="e.g., What does a Python list comprehension do?"
                className="tactile-input w-full px-3.5 py-2.5 text-sm font-bold text-ink placeholder:text-muted/70 resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="manual-card-back"
                className="block text-xs font-extrabold uppercase tracking-wide text-ink mb-1"
              >
                Back (Answer)
              </label>
              <textarea
                id="manual-card-back"
                rows={3}
                required
                value={manualBack}
                onChange={(e) => setManualBack(e.target.value)}
                placeholder="e.g., Builds a new list concisely by applying an expression to each item in an iterable."
                className="tactile-input w-full px-3.5 py-2.5 text-sm font-bold text-ink placeholder:text-muted/70 resize-y"
              />
            </div>

            <div>
              <label
                htmlFor="manual-card-hint"
                className="block text-xs font-extrabold uppercase tracking-wide text-ink mb-1"
              >
                Hint (Optional)
              </label>
              <input
                id="manual-card-hint"
                type="text"
                value={manualHint}
                onChange={(e) => setManualHint(e.target.value)}
                placeholder="e.g., Uses square brackets [x for x in ...]"
                className="tactile-input w-full px-3.5 py-2.5 text-sm font-bold text-ink placeholder:text-muted/70"
              />
            </div>

            <button
              type="submit"
              disabled={creatingManual || !manualFront.trim() || !manualBack.trim()}
              className="tactile-btn bg-green text-ink w-full px-5 py-3 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{creatingManual ? 'Adding card...' : 'Add Custom Card'}</span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
