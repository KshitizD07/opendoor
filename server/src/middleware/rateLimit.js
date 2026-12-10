import AppError from '../utils/AppError.js';

/**
 * In-memory fixed/sliding window rate limiter middleware factory.
 * Sets standard X-RateLimit-* headers and returns 429 on limit breach.
 */
export function createRateLimiter({
  windowMs = 60_000,
  max = 60,
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  message = 'Too many requests, please try again later.',
} = {}) {
  const buckets = new Map();

  // Periodic cleanup of expired buckets to prevent unbounded memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(windowMs, 30_000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  const middleware = (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();
    let entry = buckets.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, max - entry.count);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > max) {
      return next(new AppError(message, 429));
    }

    return next();
  };

  middleware.reset = () => buckets.clear();
  return middleware;
}

// Presets per DOCS/BACKEND_DESIGN.md Section 8
export const loginRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 5,
  keyGenerator: (req) => `login:${req.ip || req.socket?.remoteAddress || 'unknown'}`,
  message: 'Too many login attempts from this IP. Please try again in a minute.',
});

export const scanSyncRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 60,
  keyGenerator: (req) => `scan:${req.body?.deviceId || req.headers['x-device-id'] || req.ip || 'unknown'}`,
  message: 'Scan sync rate limit exceeded for this device.',
});

export const bookingRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  keyGenerator: (req) => `booking:${req.user?.id || req.ip || 'unknown'}`,
  message: 'Too many booking requests. Please slow down.',
});

export default createRateLimiter;
