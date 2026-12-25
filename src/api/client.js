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
