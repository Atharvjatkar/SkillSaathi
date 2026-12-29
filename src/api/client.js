async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = data.code;
    err.isDemo = Boolean(data.isDemo);
    throw err;
  }
  return data;
}

export const api = {
  getState: () => request('/state'),
  getHealth: () => request('/health'),

  generateCourse: (payload) =>
    request('/courses/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateCourseFromNotes: ({ notes = '', pdfFile = null, title = '', level = 'Beginner', dailyMinutes = 30, language = 'en-IN' }) => {
    if (pdfFile) {
      const form = new FormData();
      form.append('file', pdfFile, pdfFile.name || 'notes.pdf');
      if (notes) form.append('notes', notes);
      if (title) form.append('title', title);
      form.append('level', level);
      form.append('dailyMinutes', String(dailyMinutes));
      form.append('language', language);
      return request('/courses/from-notes', {
        method: 'POST',
        body: form,
      });
    }
    return request('/courses/from-notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes, title, level, dailyMinutes, language }),
    });
  },

  deleteCourse: (courseId) =>
    request(`/courses/${courseId}`, { method: 'DELETE' }),

  generateLesson: (courseId, lessonId, payload = {}) =>
    request(`/courses/${courseId}/lessons/${lessonId}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  completeLesson: (lessonId, payload) =>
    request(`/lessons/${lessonId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  checkExercise: (lessonId, payload) =>
    request(`/lessons/${lessonId}/exercise/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  sendTutorMessage: (payload) =>
    request('/tutor/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  streamTutorMessage: async (payload, { onMeta, onDelta, onDone } = {}) => {
    const res = await fetch('/api/tutor/chat/stream', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.body) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || `Tutor stream failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalResult = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        let eventName = 'message';
        const dataLines = [];
        for (const line of block.split(/\r?\n/)) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length === 0) continue;
        const parsed = JSON.parse(dataLines.join('\n'));
        if (eventName === 'meta') onMeta?.(parsed);
        else if (eventName === 'delta') onDelta?.(parsed.text || '');
        else if (eventName === 'done') {
          finalResult = parsed;
          onDone?.(parsed);
        } else if (eventName === 'error') {
          throw new Error(parsed.error || 'Tutor stream error');
        }
      }
    }

    return finalResult;
  },

  generateQuiz: (payload) =>
    request('/quiz/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitQuiz: (payload) =>
    request('/quiz/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  transcribeAudio: (audioBlob, languageCode = 'unknown', mode = 'transcribe') => {
    const form = new FormData();
    form.append('audio', audioBlob, 'voice-question.webm');
    form.append('languageCode', languageCode);
    form.append('mode', mode);
    return request('/voice/stt', {
      method: 'POST',
      body: form,
    });
  },

  synthesizeSpeech: (payload) =>
    request('/voice/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  askTutorHint: (payload) =>
    request('/tutor/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateVisualization: (payload) =>
    request('/visualize', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  planVisualizationOutline: (payload) =>
    request('/visualize/outline', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  generateVisualizationSection: (payload) =>
    request('/visualize/section', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitTeachBack: ({ courseId, lessonId, audioBlob, transcriptText, language = 'en-IN' }) => {
    if (audioBlob) {
      const form = new FormData();
      form.append('audio', audioBlob, 'teachback.webm');
      form.append('courseId', courseId);
      form.append('language', language);
      return request(`/lessons/${lessonId}/teachback`, {
        method: 'POST',
        body: form,
      });
    }
    return request(`/lessons/${lessonId}/teachback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ courseId, transcript: transcriptText, language }),
    });
  },

  applyRoadmapUpdate: (courseId, modules) =>
    request(`/courses/${courseId}/roadmap/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modules }),
    }),

  extractVisionText: (file, languageCode = 'en-IN') => {
    const form = new FormData();
    form.append('image', file);
    form.append('languageCode', languageCode);
    return request('/vision/extract', {
      method: 'POST',
      body: form,
    });
  },

  listFlashcards: () => request('/flashcards'),

  generateLessonFlashcards: (payload) =>
    request('/flashcards/generate-lesson', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  createManualFlashcard: (payload) =>
    request('/flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  reviewFlashcard: (cardId, rating) =>
    request(`/flashcards/${cardId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rating }),
    }),

  deleteFlashcard: (cardId) =>
    request(`/flashcards/${cardId}`, { method: 'DELETE' }),

  saveCodingSubmission: (payload) =>
    request('/coding/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  askCodingHint: (payload) =>
    request('/coding/hint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  startMockInterview: (payload) =>
    request('/interview/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  submitInterviewAnswer: (interviewId, payload) =>
    request(`/interview/${interviewId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  finishMockInterview: (interviewId, payload = {}) =>
    request(`/interview/${interviewId}/finish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  signup: (payload) =>
    request('/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  login: (payload) =>
    request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  logout: () => request('/auth/logout', { method: 'POST' }),

  exportAccountData: async () => {
    const res = await fetch('/api/account/export', { credentials: 'same-origin' });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to export data.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'skillsaathi-export.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  deleteAccount: (confirm = 'DELETE') =>
    request('/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirm }),
    }),
};

export function createAudioFromBase64(base64, mimeType = 'audio/wav') {
  const byteChars = atob(base64);
  const byteNumbers = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i += 1) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNumbers)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.addEventListener('ended', () => URL.revokeObjectURL(url), { once: true });
  return { audio, url };
}
