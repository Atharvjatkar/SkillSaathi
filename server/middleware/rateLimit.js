/**
 * In-memory sliding-window rate limiter keyed by IP and session ID.
 * Prevents single visitors or cookie-rotating clients from exhausting AI quotas.
 */
export function createRateLimiter({
  windowMs = 60_000,
  maxPerSession = 15,
  maxPerIp = 25,
  name = 'api',
} = {}) {
  const buckets = new Map();

  // Periodic cleanup of expired buckets to keep memory bounded
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.min(windowMs, 60_000));
  cleanupTimer.unref?.();

  function checkAndRecord(key, limit, now) {
    const existing = buckets.get(key) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);
    if (recent.length >= limit) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }
    recent.push(now);
    buckets.set(key, recent);
    return { allowed: true, remaining: Math.max(0, limit - recent.length), retryAfterSec: 0 };
  }

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const ipKey = `${name}:ip:${ip}`;
    const ipResult = checkAndRecord(ipKey, maxPerIp, now);

    if (!ipResult.allowed) {
      res.setHeader('Retry-After', String(ipResult.retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(maxPerIp));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: `Too many requests. Please wait ${ipResult.retryAfterSec}s before trying again.`,
        code: 'RateLimitExceeded',
      });
    }

    if (req.sessionId) {
      const sidKey = `${name}:sid:${req.sessionId}`;
      const sidResult = checkAndRecord(sidKey, maxPerSession, now);
      res.setHeader('X-RateLimit-Limit', String(maxPerSession));
      res.setHeader('X-RateLimit-Remaining', String(sidResult.remaining));

      if (!sidResult.allowed) {
        res.setHeader('Retry-After', String(sidResult.retryAfterSec));
        return res.status(429).json({
          error: `Rate limit reached for this action. Please wait ${sidResult.retryAfterSec}s.`,
          code: 'RateLimitExceeded',
        });
      }
    }

    return next();
  };
}
