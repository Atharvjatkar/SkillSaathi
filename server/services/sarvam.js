import { config, getLanguageMeta, isSarvamConfigured } from '../config.js';

export class SarvamConfigError extends Error {
  constructor(message = 'SARVAM_API_KEY is not configured') {
    super(message);
    this.name = 'SarvamConfigError';
    this.status = 503;
  }
}

export class SarvamApiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'SarvamApiError';
    this.status = status;
  }
}

function requireKey() {
  if (!isSarvamConfigured()) {
    throw new SarvamConfigError();
  }
  return config.sarvamApiKey;
}

/**
 * Call Sarvam LLM Chat Completions API (v1/chat/completions).
 * Uses `sarvam-105b` for structured generation and `sarvam-105b-conversations` for tutoring.
 */
export async function generateChatCompletion({
  messages,
  model = config.models.curriculum,
  temperature = 0.5,
  maxTokens = 2600,
  reasoningEffort = model === 'sarvam-105b' ? null : undefined,
}) {
  const apiKey = requireKey();

  const body = {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
  };
  if (reasoningEffort !== undefined) {
    body.reasoning_effort = reasoningEffort;
  }

  const response = await fetch(`${config.sarvamBaseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Sarvam Chat API failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    throw new SarvamApiError('Sarvam Chat API returned an empty response', 502, payload);
  }

  return {
    content,
    model: payload.model || model,
    usage: payload.usage || null,
  };
}

/**
 * Stream Sarvam LLM Chat Completions (`stream: true`) via Server-Sent Events.
 */
export async function streamChatCompletion({
  messages,
  model = config.models.tutor,
  temperature = 0.55,
  maxTokens = 1100,
  onDelta,
  signal,
}) {
  const apiKey = requireKey();

  const response = await fetch(`${config.sarvamBaseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      stream: true,
    }),
    signal,
  });

  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => ({}));
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Sarvam Stream API failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || !line.startsWith('data:')) continue;
      const dataStr = line.slice(5).trim();
      if (dataStr === '[DONE]') continue;
      try {
        const chunk = JSON.parse(dataStr);
        const delta = chunk?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          fullText += delta;
          onDelta?.(delta);
        }
      } catch {
        // Ignore partial or heartbeat lines
      }
    }
  }

  if (!fullText.trim()) {
    throw new SarvamApiError('Sarvam Stream API returned an empty response', 502);
  }

  return { content: fullText, model };
}

/**
 * Call Sarvam Chat Completions with OpenAI-compatible tool definitions.
 */
export async function generateToolChatCompletion({
  messages,
  tools,
  toolChoice = 'auto',
  model = config.models.tutor,
  temperature = 0.5,
  maxTokens = 1200,
}) {
  const apiKey = requireKey();

  const response = await fetch(`${config.sarvamBaseUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      model,
      messages,
      tools,
      tool_choice: toolChoice,
      temperature,
      max_tokens: maxTokens,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Sarvam Chat API failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status);
  }

  const message = payload?.choices?.[0]?.message;
  if (!message) {
    throw new SarvamApiError('Sarvam Chat API returned no choice message', 502);
  }

  return {
    message,
    finishReason: payload?.choices?.[0]?.finish_reason || 'stop',
    model: payload.model || model,
  };
}

/**
 * Extract text from an image or PDF using Sarvam Vision (Document AI /doc-ai/v1/job/parse).
 */
export async function extractTextWithVision({
  buffer,
  mimetype = 'image/png',
  filename = 'doubt.png',
  languageCode = 'en-IN',
}) {
  const apiKey = requireKey();
  const langMeta = getLanguageMeta(languageCode);

  const form = new FormData();
  const blob = new Blob([buffer], { type: mimetype || 'image/png' });
  form.append('file', blob, filename || 'doubt.png');
  form.append('language', langMeta.code);
  form.append('output_format', 'json');
  form.append('model', 'sarvam-vision-v1');

  const startRes = await fetch(`${config.sarvamBaseUrl}/doc-ai/v1/job/parse`, {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
    },
    body: form,
  });

  const startPayload = await startRes.json().catch(() => ({}));
  if (!startRes.ok || !startPayload?.job_id) {
    const errMsg =
      startPayload?.error?.message ||
      startPayload?.detail ||
      startPayload?.message ||
      `Sarvam Vision parse failed with status ${startRes.status}`;
    throw new SarvamApiError(errMsg, startRes.status || 502);
  }

  const jobId = startPayload.job_id;
  const terminalStatuses = new Set(['completed', 'partially_completed', 'failed', 'rejected']);
  let finalStatus = startPayload.status || 'pending';

  // Poll up to ~30 seconds (25 attempts x 1200ms)
  for (let i = 0; i < 25; i += 1) {
    if (terminalStatuses.has(finalStatus)) break;
    await new Promise((r) => setTimeout(r, 1200));

    const statusRes = await fetch(
      `${config.sarvamBaseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      { headers: { 'api-subscription-key': apiKey } }
    );
    const statusData = await statusRes.json().catch(() => ({}));
    if (statusRes.ok && statusData?.status) {
      finalStatus = statusData.status;
    }
  }

  if (finalStatus !== 'completed' && finalStatus !== 'partially_completed') {
    throw new SarvamApiError(`Sarvam Vision job ended with status: ${finalStatus}`, 502);
  }

  const resultsRes = await fetch(
    `${config.sarvamBaseUrl}/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
    { headers: { 'api-subscription-key': apiKey } }
  );
  const resultsPayload = await resultsRes.json().catch(() => ({}));
  if (!resultsRes.ok) {
    throw new SarvamApiError(`Failed to fetch Sarvam Vision results (${resultsRes.status})`, 502);
  }

  const docs = resultsPayload?.documents || [];
  const extractedLines = [];
  for (const doc of docs) {
    for (const page of doc?.pages || []) {
      const blocks = [...(page?.blocks || [])].sort(
        (a, b) => (a?.reading_order || 0) - (b?.reading_order || 0)
      );
      for (const blk of blocks) {
        if (blk?.text && typeof blk.text === 'string') {
          extractedLines.push(blk.text.trim());
        }
      }
    }
  }

  return {
    text: extractedLines.join('\n').trim(),
    jobId,
    status: finalStatus,
    model: 'sarvam-vision-v1',
  };
}

/**
 * Parse JSON reliably from LLM output (handles markdown code fences or leading/trailing text).
 */
export function extractJson(rawText) {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new SarvamApiError('Could not parse structured JSON from Sarvam LLM output', 502);
  }
}

/**
 * Call Saaras Speech-to-Text API (`POST /speech-to-text`, model `saaras:v4`).
 */
export async function transcribeAudio({
  buffer,
  mimetype = 'audio/webm',
  filename = 'question.webm',
  languageCode = 'unknown',
  mode = 'transcribe',
}) {
  const apiKey = requireKey();

  const form = new FormData();
  const blob = new Blob([buffer], { type: mimetype || 'audio/webm' });
  form.append('file', blob, filename || 'question.webm');
  form.append('model', config.models.stt);
  form.append('mode', mode);
  if (languageCode) {
    form.append('language_code', languageCode);
  }

  const response = await fetch(`${config.sarvamBaseUrl}/speech-to-text`, {
    method: 'POST',
    headers: {
      'api-subscription-key': apiKey,
    },
    body: form,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Saaras STT failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  return {
    transcript: payload.transcript || '',
    languageCode: payload.language_code || languageCode,
    requestId: payload.request_id || null,
  };
}

/**
 * Prepare text under Bulbul's 2,500-character limit without cutting mid-sentence where possible.
 */
function prepareTtsText(text, maxChars = 2400) {
  const clean = String(text || '')
    .replace(/```[\s\S]*?```/g, ' Code example shown on screen. ')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('। '), slice.lastIndexOf('? '));
  return lastBreak > maxChars * 0.5 ? slice.slice(0, lastBreak + 1) : slice;
}

/**
 * Call Bulbul Text-to-Speech API (`POST /text-to-speech`, model `bulbul:v4-flash`).
 */
export async function synthesizeSpeech({
  text,
  languageCode = 'en-IN',
  speaker,
  pace = 1.0,
}) {
  const apiKey = requireKey();
  const langMeta = getLanguageMeta(languageCode);
  const safeText = prepareTtsText(text);

  if (!safeText) {
    throw new SarvamApiError('Text for speech synthesis is empty', 400);
  }

  const chosenSpeaker = speaker || langMeta.defaultSpeaker;
  const safePace = Math.min(2.0, Math.max(0.5, Number(pace) || 1.0));

  const response = await fetch(`${config.sarvamBaseUrl}/text-to-speech`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-subscription-key': apiKey,
    },
    body: JSON.stringify({
      text: safeText,
      language_code: langMeta.code,
      model: config.models.tts,
      speaker: chosenSpeaker,
      pace: safePace,
      speech_sample_rate: 22050,
      enable_preprocessing: true,
    }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.detail ||
      payload?.message ||
      `Bulbul TTS failed with status ${response.status}`;
    throw new SarvamApiError(errMsg, response.status, payload);
  }

  const audioBase64 = payload?.audios?.[0];
  if (!audioBase64) {
    throw new SarvamApiError('Bulbul TTS returned no audio data', 502, payload);
  }

  return {
    audioBase64,
    mimeType: 'audio/wav',
    speaker: chosenSpeaker,
    languageCode: langMeta.code,
    model: config.models.tts,
    requestId: payload.request_id || null,
  };
}
