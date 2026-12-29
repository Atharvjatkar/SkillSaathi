import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { api } from './api/client.js';
import { ensureScriptFont } from './utils/fonts.js';
import TopNav from './components/TopNav.jsx';
import HomeView from './components/HomeView.jsx';
import CourseBuilderView from './components/CourseBuilderView.jsx';
import LessonStudioView from './components/LessonStudioView.jsx';
import TutorView from './components/TutorView.jsx';
import QuizArenaView from './components/QuizArenaView.jsx';
import FlashcardsView from './components/FlashcardsView.jsx';
import CodingPracticeView from './components/CodingPracticeView.jsx';
import MockInterviewView from './components/MockInterviewView.jsx';
import AuthView from './components/AuthView.jsx';
import MobileBottomNav from './components/MobileBottomNav.jsx';
import VisualizerModal, { unlockAudioEl } from './components/VisualizerModal.jsx';

export default function App() {
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeTab, setActiveTab] = useState('home'); // home | learn | tutor | quiz | builder
  const [activeCourseId, setActiveCourseId] = useState(null);
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [language, setLanguage] = useState('en-IN');
  const [prefilledSkill, setPrefilledSkill] = useState('');
  const [isGeneratingCourse, setIsGeneratingCourse] = useState(false);
  const [builderError, setBuilderError] = useState('');
  const [externalQuiz, setExternalQuiz] = useState(null);
  const [visualizerRequest, setVisualizerRequest] = useState(null);
  const sharedVisualizerAudioRef = useRef(null);

  function handleOpenVisualizer(req) {
    if (!sharedVisualizerAudioRef.current && typeof Audio !== 'undefined') {
      sharedVisualizerAudioRef.current = new Audio();
    }
    unlockAudioEl(sharedVisualizerAudioRef.current);
    setVisualizerRequest(req);
  }

  useEffect(() => {
    refreshState();
  }, []);

  useEffect(() => {
    ensureScriptFont(language);
  }, [language]);

  async function refreshState() {
    try {
      const data = await api.getState();
      setState(data);
      if (data.courses.length > 0 && !activeCourseId) {
        const first = data.courses[0];
        setActiveCourseId(first.id);
        setLanguage(first.language || 'en-IN');
        const firstLesson = first.modules?.[0]?.lessons?.[0]?.id || null;
        setActiveLessonId(firstLesson);
      }
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function handleChangeLanguage(code) {
    setLanguage(code);
    ensureScriptFont(code);
  }

  function handleStartQuest(skillName) {
    setPrefilledSkill(skillName || '');
    setBuilderError('');
    setActiveTab('builder');
  }

  async function handleGenerateCourse(payload) {
    setIsGeneratingCourse(true);
    setBuilderError('');
    try {
      const res = await api.generateCourse(payload);
      await refreshState();
      setActiveCourseId(res.course.id);
      setLanguage(res.course.language);
      const firstLesson = res.course.modules?.[0]?.lessons?.[0]?.id || null;
      setActiveLessonId(firstLesson);
      setActiveTab('learn');
    } catch (err) {
      setBuilderError(err.message);
    } finally {
      setIsGeneratingCourse(false);
    }
  }

  async function handleGenerateCourseFromNotes(payload) {
    setIsGeneratingCourse(true);
    setBuilderError('');
    try {
      const res = await api.generateCourseFromNotes(payload);
      await refreshState();
      setActiveCourseId(res.course.id);
      setLanguage(res.course.language);
      const firstLesson = res.course.modules?.[0]?.lessons?.[0]?.id || null;
      setActiveLessonId(firstLesson);
      setActiveTab('learn');
    } catch (err) {
      setBuilderError(err.message);
    } finally {
      setIsGeneratingCourse(false);
    }
  }

  async function handleDeleteCourse(courseId) {
    await api.deleteCourse(courseId);
    const updated = await api.getState();
    setState(updated);
    if (activeCourseId === courseId) {
      const next = updated.courses[0] || null;
      setActiveCourseId(next?.id || null);
      setActiveLessonId(next?.modules?.[0]?.lessons?.[0]?.id || null);
    }
  }

  function handleSelectCourse(courseId) {
    setActiveCourseId(courseId);
    const found = state?.courses.find((c) => c.id === courseId);
    if (found) {
      setLanguage(found.language || 'en-IN');
      setActiveLessonId(found.modules?.[0]?.lessons?.[0]?.id || null);
    }
  }

  function handleOpenCourse(courseId, lessonId) {
    setActiveCourseId(courseId);
    const found = state?.courses.find((c) => c.id === courseId);
    if (found) {
      setLanguage(found.language || 'en-IN');
      setActiveLessonId(lessonId || found.modules?.[0]?.lessons?.[0]?.id || null);
    }
    setActiveTab('learn');
  }

  function handleLessonContentLoaded(lessonId, content) {
    setState((prev) => ({
      ...prev,
      lessonContents: { ...prev.lessonContents, [lessonId]: content },
    }));
  }

  function mergeAppState(nextState) {
    if (!nextState) return;
    setState((prev) => ({ ...(prev || {}), ...nextState }));
  }

  async function handleLessonCompleted(courseId, lessonId, durationMinutes, knowledgeScore) {
    const res = await api.completeLesson(lessonId, {
      courseId,
      durationMinutes,
      knowledgeScore,
    });
    mergeAppState(res.state);
  }

  function handleNewTutorMessages(courseId, newMsgs) {
    setState((prev) => ({
      ...prev,
      tutorByCourse: {
        ...prev.tutorByCourse,
        [courseId]: [...(prev.tutorByCourse?.[courseId] || []), ...newMsgs],
      },
    }));
  }

  async function handleGenerateFlashcardsFromLesson(courseId, lessonId) {
    const res = await api.generateLessonFlashcards({ courseId, lessonId, language });
    mergeAppState(res.state);
    return res;
  }

  async function handleReviewFlashcard(cardId, rating) {
    const res = await api.reviewFlashcard(cardId, rating);
    mergeAppState(res.state);
    return res;
  }

  async function handleCreateManualFlashcard(payload) {
    const res = await api.createManualFlashcard({ ...payload, language });
    mergeAppState(res.state);
    return res;
  }

  async function handleDeleteFlashcard(cardId) {
    const res = await api.deleteFlashcard(cardId);
    mergeAppState(res.state);
    return res;
  }

  function handleAuthSuccess(res) {
    if (res?.state) {
      mergeAppState(res.state);
      const nextCourses = res.state.courses || [];
      const stillExists = nextCourses.some((c) => c.id === activeCourseId);
      if (!stillExists) {
        const first = nextCourses[0] || null;
        setActiveCourseId(first?.id || null);
        setActiveLessonId(first?.modules?.[0]?.lessons?.[0]?.id || null);
        if (first?.language) setLanguage(first.language);
      }
    }
    if (res?.user) {
      setActiveTab('home');
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-violet text-white">
        <div className="tactile-card px-8 py-6 text-center space-y-3 text-ink">
          <Loader2 className="w-8 h-8 animate-spin text-violet mx-auto" />
          <p className="text-sm font-bold">Loading SkillSaathi...</p>
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-violet p-6">
        <div className="tactile-card p-8 max-w-md text-center space-y-4">
          <AlertCircle className="w-9 h-9 text-pink mx-auto" />
          <h1 className="text-2xl font-extrabold text-ink">Backend connection issue</h1>
          <p className="text-sm text-muted">{loadError || 'Unable to reach SkillSaathi API.'}</p>
          <button
            type="button"
            onClick={refreshState}
            className="tactile-btn bg-yellow text-ink px-6 py-2.5 text-sm font-extrabold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const activeCourse = state.courses.find((c) => c.id === activeCourseId) || null;
  const tutorMessages = activeCourse ? state.tutorByCourse?.[activeCourse.id] || [] : [];

  return (
    <div className="min-h-screen bg-violet flex flex-col">
      <TopNav
        activeTab={activeTab === 'builder' ? 'home' : activeTab}
        onSelectTab={setActiveTab}
        languages={state.languages}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        sarvamConfigured={state.sarvamConfigured}
        user={state.user || null}
      />

      <main className="flex-1 w-full pb-24 desk:pb-0">
        {activeTab === 'home' && (
          <HomeView
            state={state}
            activeCourse={activeCourse}
            language={language}
            onChangeLanguage={handleChangeLanguage}
            onStartQuest={handleStartQuest}
            onContinueLesson={handleOpenCourse}
            onSelectCourse={handleSelectCourse}
            onOpenProgress={() => setActiveTab('quiz')}
          />
        )}

        {activeTab === 'builder' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <CourseBuilderView
              languages={state.languages}
              defaultLanguage={language}
              initialSkill={prefilledSkill}
              onGenerate={handleGenerateCourse}
              onGenerateFromNotes={handleGenerateCourseFromNotes}
              isGenerating={isGeneratingCourse}
              error={builderError}
            />
          </div>
        )}

        {activeTab === 'learn' && (
          <div className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-4">
            <LessonStudioView
              course={activeCourse}
              activeLessonId={activeLessonId}
              onSelectLesson={setActiveLessonId}
              lessonContents={state.lessonContents}
              lessonProgress={state.lessonProgress}
              tutorMessages={tutorMessages}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onLessonContentLoaded={handleLessonContentLoaded}
              onLessonCompleted={handleLessonCompleted}
              onNewTutorMessages={handleNewTutorMessages}
              onAskTutor={(lessonId) => {
                setActiveLessonId(lessonId);
                setActiveTab('tutor');
              }}
              onVisualize={handleOpenVisualizer}
              onGenerateFlashcards={handleGenerateFlashcardsFromLesson}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'tutor' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <TutorView
              course={activeCourse}
              activeLessonId={activeLessonId}
              messages={tutorMessages}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onNewMessages={handleNewTutorMessages}
              onRoadmapUpdated={mergeAppState}
              onOpenCreatedQuiz={(quizObj) => {
                setExternalQuiz(quizObj);
                setActiveTab('quiz');
              }}
              onVisualize={handleOpenVisualizer}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'quiz' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <QuizArenaView
              course={activeCourse}
              courses={state.courses}
              lessonProgress={state.lessonProgress}
              quizAttempts={state.quizAttempts}
              stats={state.stats}
              achievements={state.achievements}
              language={language}
              externalQuiz={externalQuiz}
              onClearExternalQuiz={() => setExternalQuiz(null)}
              onQuizSubmitted={mergeAppState}
              onDeleteCourse={handleDeleteCourse}
              onOpenCourse={handleOpenCourse}
              onVisualize={handleOpenVisualizer}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'cards' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <FlashcardsView
              course={activeCourse}
              courses={state.courses}
              lessonProgress={state.lessonProgress}
              flashcards={(state.flashcards || []).map((c) => c)}
              language={language}
              onRefreshFlashcards={refreshState}
              onReviewCard={handleReviewFlashcard}
              onGenerateFromLesson={handleGenerateFlashcardsFromLesson}
              onCreateManualCard={handleCreateManualFlashcard}
              onDeleteCard={handleDeleteFlashcard}
              onCreateCourse={() => setActiveTab('builder')}
            />
          </div>
        )}

        {activeTab === 'code' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
            <CodingPracticeView
              codingSubmissions={state.codingSubmissions || []}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onSubmissionSaved={mergeAppState}
            />
          </div>
        )}

        {activeTab === 'interview' && (
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
            <MockInterviewView
              course={activeCourse}
              mockInterviews={state.mockInterviews || []}
              language={language}
              sarvamConfigured={state.sarvamConfigured}
              onStateUpdated={mergeAppState}
            />
          </div>
        )}

        {activeTab === 'auth' && (
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
            <AuthView
              user={state.user || null}
              stats={state.stats}
              onAuthSuccess={handleAuthSuccess}
              onContinueGuest={() => setActiveTab('home')}
            />
          </div>
        )}
      </main>

      <MobileBottomNav
        activeTab={activeTab === 'builder' ? 'home' : activeTab}
        onSelectTab={setActiveTab}
        items={[
          { id: 'home', label: 'Home' },
          { id: 'learn', label: 'Learn' },
          { id: 'tutor', label: 'Tutor' },
          { id: 'quiz', label: 'Quiz' },
          { id: 'cards', label: 'Cards' },
          { id: 'code', label: 'Code' },
          { id: 'interview', label: 'Interview' },
        ]}
      />

      <VisualizerModal
        open={Boolean(visualizerRequest)}
        onClose={() => setVisualizerRequest(null)}
        request={visualizerRequest}
        learnerLanguage={language}
        languages={state.languages}
        sarvamConfigured={state.sarvamConfigured}
        sharedAudio={sharedVisualizerAudioRef.current}
      />
    </div>
  );
}
