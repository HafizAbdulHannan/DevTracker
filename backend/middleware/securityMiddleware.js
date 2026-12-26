/**
 * Standard HTTP security headers (defense-in-depth without extra dependencies).
 */
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
}

/**
 * Sliding-window in-memory rate limiter for authentication endpoints.
 */
export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 15, message } = {}) {
  const buckets = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const cleanup = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) buckets.delete(key);
      else buckets.set(key, fresh);
    }
  }, Math.min(windowMs, 5 * 60 * 1000));
  if (typeof cleanup.unref === 'function') cleanup.unref();

  return function rateLimitMiddleware(req, res, next) {
    const ip =
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      'unknown';
    const emailHint = String(req.body?.email || '').trim().toLowerCase();
    const key = emailHint ? `${ip}:${emailHint}` : ip;

    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(key) || []).filter((t) => t > cutoff);

    if (recent.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        message:
          message ||
          `Too many attempts. Please wait ${Math.ceil(retryAfterSec / 60)} minute(s) and try again.`,
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    next();
  };
}
