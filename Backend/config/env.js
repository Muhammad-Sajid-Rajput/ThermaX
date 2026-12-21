/**
 * Strict environment access.
 *
 * Secrets must never have fallback defaults: a missing secret is a fatal
 * boot error, not a silent downgrade to a well-known value.
 *
 * Fail-closed environment: an unset NODE_ENV is treated as production-like
 * for rate limits, cookies and email. Only an explicit "development" (or
 * "test") relaxes those. Secret strength is enforced when NODE_ENV is
 * explicitly "production", so a local .env with a short dev secret still
 * boots for development while a real production deploy cannot.
 */

export function isProductionLike() {
  const env = process.env.NODE_ENV;
  return !env || env === 'production';
}

export function isExplicitDevOrTest() {
  return process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';
}

const PLACEHOLDER_SECRET = /(your[-_ ]|change[-_ ]?me|placeholder|example|test[-_ ]?secret|secret123|default[-_ ]?secret)/i;

function assertSecretStrength(secret, name) {
  if (process.env.NODE_ENV !== 'production') return;
  if (secret.length < 32 || PLACEHOLDER_SECRET.test(secret)) {
    throw new Error(
      `FATAL: ${name} is too weak for production. ` +
        'Use a random secret of at least 32 characters and restart.'
    );
  }
}

export function getJwtSecret() {
  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error(
      'FATAL: JWT signing secret is not set. ' +
        'Set JWT_ACCESS_SECRET (or JWT_SECRET) and restart. ' +
        'Refusing to run without a signing secret.'
    );
  }
  assertSecretStrength(secret, 'JWT signing secret');
  return secret;
}

/** HMAC key for OTP hashes: dedicated secret when set, else the JWT secret. */
export function getOtpSecret() {
  const secret = process.env.OTP_HMAC_SECRET;
  if (secret) {
    assertSecretStrength(secret, 'OTP_HMAC_SECRET');
    return secret;
  }
  return getJwtSecret();
}

/** Call once at boot; throws if required secrets are missing or weak. */
export function assertRequiredEnv() {
  getJwtSecret();
  getOtpSecret();
}
