import { rateLimit } from 'express-rate-limit';

/**
 * DEPLOYMENT POLICY — rate limiting is process-local.
 *
 * express-rate-limit's default MemoryStore keeps counters in this Node
 * process only. That is correct for the FYP deployment model: a single
 * Node process behind trust-proxy (see app.js `trust proxy`). If ThermaX
 * is ever scaled to multiple processes/instances, replace the store with
 * a shared one (e.g. rate-limit-redis) — otherwise an attacker gets
 * max × Ninstances requests per window.
 */

// Fail closed: only explicit development relaxes limits. An unset
// NODE_ENV is production-like, never a silent dev downgrade.
const isDev = process.env.NODE_ENV === 'development';

const isLocalRequest = (req) => {
  const ip = req.ip || req.connection?.remoteAddress || '';
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === '::ffff:127.0.0.1' ||
    ip.includes('localhost')
  );
};


export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 500 : 30,
  skip: (req) => isDev && isLocalRequest(req),
  message: {
    error: 'Too Many Requests',
    message: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * General API Limiter
 * In dev: skipped for local requests (up to 50,000 for remote); In prod: 2,500 requests per 15 minutes
 */
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 50000 : 2500,
  skip: (req) => isDev && isLocalRequest(req),
  message: {
    error: 'Too Many Requests',
    message: 'Rate limit exceeded. Please slow down your requests.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * Strict rate limiter for sensitive state-changing operations
 * In dev: 1,000 requests; In prod: 100 requests per 15-minute window
 */
export const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 1000 : 100,
  skip: (req) => isDev && isLocalRequest(req),
  message: {
    error: 'Too Many Requests',
    message: 'Action rate limit exceeded. Please wait before retrying.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// IPv6-safe IP key: collapse an IPv6 address to its /64 prefix so one
// host cannot rotate through its allocation; unwrap IPv4-mapped forms.
function ipKey(req) {
  const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  if (ip.includes(':')) return ip.split(':').slice(0, 4).join(':') + '::/64';
  return ip;
}

/**
 * Report submission: strict and keyed per authenticated user, so one
 * account cannot flood the moderation queue from rotating IPs. Falls back
 * to IP when unauthenticated (the route still requires auth after this).
 */
export const reportSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isDev ? 1000 : 30,
  skip: (req) => isDev && isLocalRequest(req),
  keyGenerator: (req) => (req.user?._id ? `user:${req.user._id}` : ipKey(req)),
  message: {
    error: 'Too Many Requests',
    message: 'Too many report submissions. Please wait before submitting more.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

/** Geocode proxy: dedicated limiter so it cannot be used as a free
 * Nominatim relay at API-limiter volume. */
export const geocodeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isDev ? 1000 : 60,
  skip: (req) => isDev && isLocalRequest(req),
  message: {
    error: 'Too Many Requests',
    message: 'Too many geocoding requests. Please slow down.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
