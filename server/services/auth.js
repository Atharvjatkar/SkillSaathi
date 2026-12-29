import crypto from 'node:crypto';
import { config } from '../config.js';

const COOKIE_NAME = 'skillsaathi_sid';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validationError(message) {
  const err = new Error(message);
  err.status = 400;
  err.name = 'ValidationError';
  return err;
}

/**
 * Hashes a plaintext password using scrypt with a random 16-byte salt.
 */
export function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw validationError('Password must be between 8 and 128 characters.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored `scrypt:salt:hash` string.
 */
export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, hashHex] = parts;
  if (!salt || !hashHex || !/^[0-9a-f]+$/i.test(hashHex)) return false;

  try {
    const expectedBuf = Buffer.from(hashHex, 'hex');
    const derivedBuf = crypto.scryptSync(String(password || ''), salt, 64);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Signs a session ID with HMAC-SHA256 and sets the `skillsaathi_sid` cookie.
 */
export function signAndSetSessionCookie(res, req, sessionId) {
  const sig = crypto
    .createHmac('sha256', config.sessionSecret)
    .update(sessionId)
    .digest('base64url');

  const secure =
    Boolean(req?.secure) ||
    String(req?.headers?.['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim()
      .toLowerCase() === 'https';

  res.cookie(COOKIE_NAME, `${sessionId}.${sig}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

/**
 * Generates a fresh UUID guest session ID, sets its signed cookie, and returns it.
 */
export function mintFreshGuestSession(res, req) {
  const sid = crypto.randomUUID();
  signAndSetSessionCookie(res, req, sid);
  return sid;
}

/**
 * Trims, lowercases, and validates an email address.
 */
export function normalizeEmail(email) {
  if (typeof email !== 'string') {
    throw validationError('Please enter a valid email address.');
  }
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    throw validationError('Please enter a valid email address.');
  }
  return normalized;
}
