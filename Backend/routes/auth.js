import express from 'express';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import {
  generateAccessToken,
  generateRefreshTokenString,
  hashToken,
  verifyAccessToken,
} from '../utils/jwt.js';
import { validate, schemas } from '../middleware/validation.js';
import { authLimiter } from '../middleware/rateLimiters.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/emailService.js';
import { isProductionLike } from '../config/env.js';
import { tokenPredatesPasswordChange } from '../middleware/auth.js';
import crypto from 'crypto';

const router = express.Router();

/**
 * ─── Session policy (single source of truth) ────────────────────────────────
 * - No usable session is issued until the email address is verified.
 * - POST /signup creates the account and sends an OTP; it returns NO tokens.
 * - POST /login rejects unverified accounts with 403 EMAIL_NOT_VERIFIED.
 * - POST /verify-email is the only place (besides /refresh) that mints tokens.
 * - Re-registering an unverified email only resends the OTP: credentials are
 *   never overwritten and no tokens are issued (account-takeover fix).
 * ────────────────────────────────────────────────────────────────────────────
 */

// Evaluated per request. Unset NODE_ENV is production-like (fail closed):
// secure + SameSite=strict. Note the frontend/backend are cross-site
// (Vercel/Render), so this cookie is not the session carrier there; the
// localStorage refresh token is, an accepted documented risk.
function cookieOptions() {
  const prodLike = isProductionLike();
  return {
    httpOnly: true,
    secure: prodLike,
    sameSite: prodLike ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  };
}


const OTP_SELECT =
  '+emailOtp +emailOtpExpiry +emailOtpAttempts +emailOtpSentAt +emailOtpPurpose +emailOtpTotalAttempts +emailOtpWindowStartedAt';
const OTP_COOLDOWN_MS = 60 * 1000;
const EMAIL_SEND_FAILED =
  'We could not send the verification email. Please try again.';

// Seconds until another OTP may be sent to this account, 0 if allowed now.
function otpCooldownSeconds(user) {
  if (!user.emailOtpSentAt) return 0;
  const elapsed = Date.now() - new Date(user.emailOtpSentAt).getTime();
  if (elapsed >= OTP_COOLDOWN_MS) return 0;
  return Math.ceil((OTP_COOLDOWN_MS - elapsed) / 1000);
}

function sendCooldown(res, retryAfterSeconds) {
  res.set('Retry-After', String(retryAfterSeconds));
  return res.status(429).json({
    error: 'Too many code requests',
    code: 'OTP_COOLDOWN',
    message: `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
    retryAfterSeconds,
  });
}

// Issue a fresh OTP and email it. Returns one of:
//   { status: 'sent' }                        email accepted by provider
//   { status: 'cooldown', retryAfterSeconds } too soon, code NOT rotated
//   { status: 'send-failed', error }          provider failed; the previous
//                                             code (if any) is restored and
//                                             stays valid, so no one is left
//                                             with a dead code and no email.
async function issueOtp(user, sendEmail, purpose = 'verification') {
  const retryAfterSeconds = otpCooldownSeconds(user);
  if (retryAfterSeconds > 0) return { status: 'cooldown', retryAfterSeconds };
  // Total attempt budget: resending never refills it inside the window.
  const windowStart = user.emailOtpWindowStartedAt
    ? new Date(user.emailOtpWindowStartedAt).getTime()
    : 0;
  if (
    (user.emailOtpTotalAttempts || 0) >= 15 &&
    windowStart &&
    Date.now() - windowStart < 60 * 60 * 1000
  ) {
    return { status: 'locked' };
  }

  const previous = {
    emailOtp: user.emailOtp,
    emailOtpExpiry: user.emailOtpExpiry,
    emailOtpAttempts: user.emailOtpAttempts,
    emailOtpSentAt: user.emailOtpSentAt,
    emailOtpPurpose: user.emailOtpPurpose,
    emailOtpTotalAttempts: user.emailOtpTotalAttempts,
    emailOtpWindowStartedAt: user.emailOtpWindowStartedAt,
  };
  const otp = await user.generateOtp(purpose);
  await user.save();
  try {
    await sendEmail(user.email, user.name, otp);
    return { status: 'sent' };
  } catch (error) {
    console.error('[OTP Email Error]:', error.message);
    Object.assign(user, previous);
    await user.save();
    return { status: 'send-failed', error };
  }
}

function sendOtpLocked(res) {
  return res.status(429).json({
    error: 'Too many incorrect attempts',
    code: 'OTP_LOCKED',
    message: 'Too many incorrect attempts. Please try again later.',
  });
}

function sendEmailFailure(res) {
  return res.status(502).json({
    error: 'Email delivery failed',
    code: 'EMAIL_SEND_FAILED',
    message: EMAIL_SEND_FAILED,
  });
}

async function createAndAttachRefreshToken(user, req, res, familyId) {
  const rawRefreshToken = generateRefreshTokenString();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const deviceInfo = req.headers['user-agent'] || 'Unknown Device';

  await RefreshToken.create({
    user: user._id,
    tokenHash,
    deviceInfo,
    expiresAt,
    familyId: familyId || crypto.randomUUID(),
  });

  res.cookie('refreshToken', rawRefreshToken, cookieOptions());
  return rawRefreshToken;
}

// User signup (NovaMind auth pattern with Resend OTP email verification)
router.post(
  '/signup',
  authLimiter,
  validate(schemas.signup),
  async (req, res) => {
    try {
      const { name, email, password, phone, organization } = req.body;
      const normalizedEmail = email.toLowerCase().trim();

      const existingUser = await User.findOne({ email: normalizedEmail }).select(OTP_SELECT);
      if (existingUser) {
        if (existingUser.isEmailVerified) {
          return res.status(409).json({
            error: 'Registration failed',
            message: 'An account with this email already exists. Please log in instead.',
          });
        }
        // Unverified re-registration: resend the OTP only. Never overwrite
        // credentials and never issue tokens (account-takeover fix).
        const issued = await issueOtp(existingUser, sendVerificationEmail);
        if (issued.status === 'cooldown') return sendCooldown(res, issued.retryAfterSeconds);
        if (issued.status === 'locked') return sendOtpLocked(res);
        if (issued.status === 'send-failed') return sendEmailFailure(res);
        return res.status(200).json({
          message: 'Account already registered. Verification code resent to email.',
          email: normalizedEmail,
          isEmailVerified: false,
        });
      }

      const user = new User({
        name,
        email: normalizedEmail,
        password,
        phone,
        organization,
      });

      await user.save();
      const issued = await issueOtp(user, sendVerificationEmail);
      if (issued.status === 'locked') return sendOtpLocked(res);
      if (issued.status === 'send-failed') {
        // Account exists but no code was delivered. Say so honestly; the
        // user can retry signup or resend, neither is blocked by cooldown
        // because the failed send restored the empty OTP state.
        return sendEmailFailure(res);
      }

      // No tokens here: the session is only issued after email verification.
      res.status(201).json({
        message: 'Account created successfully. Verification code sent to email.',
        user: {
          id: user._id,
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          isEmailVerified: user.isEmailVerified,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Signup error:', error.message);
      res.status(500).json({
        error: 'Registration failed',
        message: 'Internal server error',
      });
    }
  }
);

// User login
router.post(
  '/login',
  authLimiter,
  validate(schemas.login),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      const user = await User.findByEmailWithPassword(email);

      if (!user || !(await user.comparePassword(password))) {
        return res.status(401).json({
          error: 'Login failed',
          message: 'Invalid email or password',
        });
      }

      if (!user.isActive) {
        return res.status(401).json({
          error: 'Login failed',
          message: 'Account is deactivated',
        });
      }

      if (!user.isEmailVerified) {
        return res.status(403).json({
          error: 'Email not verified',
          code: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address before logging in.',
        });
      }

      const accessToken = generateAccessToken(user._id, user.role);
      const rawRefreshToken = await createAndAttachRefreshToken(user, req, res);

      user.lastLoginAt = new Date();
      await user.save();

      res.json({
        message: 'Login successful',
        token: accessToken,
        accessToken,
        refreshToken: rawRefreshToken,
        user: {
          id: user._id,
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          lastLoginAt: user.lastLoginAt,
          createdAt: user.createdAt,
        },
      });
    } catch (error) {
      console.error('Login error:', error.message);
      res.status(500).json({
        error: 'Login failed',
        message: 'Internal server error',
      });
    }
  }
);

// Token Refresh (Token Rotation)
router.post('/refresh', authLimiter, async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!rawToken || typeof rawToken !== 'string') {
      return res.status(401).json({
        error: 'Refresh failed',
        message: 'No refresh token provided',
      });
    }

    const tokenHash = hashToken(rawToken);
    const now = new Date();

    let storedTokenDoc = await RefreshToken.findOneAndUpdate(
      {
        tokenHash,
        revoked: false,
        expiresAt: { $gt: now },
      },
      { $set: { revoked: true, revokedReason: 'rotation', revokedAt: now } }
    ).populate('user');

    if (!storedTokenDoc) {
      const revokedDoc = await RefreshToken.findOne({
        tokenHash,
        revoked: true,
        expiresAt: { $gt: now },
      }).populate('user');

      // One-time grace for a concurrent refresh that raced the rotation:
      // only for rotation revocations, only within 60 seconds, and the
      // grace claim itself is atomic so it can be spent exactly once.
      // Logout revocations (and legacy rows with no reason) get no grace.
      if (
        revokedDoc &&
        revokedDoc.revokedReason === 'rotation' &&
        revokedDoc.revokedAt &&
        revokedDoc.revokedAt.getTime() > Date.now() - 60 * 1000 &&
        !revokedDoc.graceUsedAt &&
        revokedDoc.user &&
        revokedDoc.user.isActive
      ) {
        const claimed = await RefreshToken.findOneAndUpdate(
          { _id: revokedDoc._id, graceUsedAt: { $exists: false } },
          { $set: { graceUsedAt: now } }
        );
        if (claimed) {
          if (!revokedDoc.user.isEmailVerified) {
            return res.status(403).json({
              error: 'Email not verified',
              code: 'EMAIL_NOT_VERIFIED',
              message: 'Please verify your email address before refreshing your session.',
            });
          }
          const user = revokedDoc.user;
          const newAccessToken = generateAccessToken(user._id, user.role);
          return res.json({
            message: 'Token rotated successfully',
            accessToken: newAccessToken,
          });
        }
      }

      // Reuse of a rotated token after its one grace (or after the grace
      // window) is treated as token theft: revoke the whole family, and
      // every other live token for the user, then refuse.
      if (revokedDoc && revokedDoc.revokedReason === 'rotation' && revokedDoc.user) {
        await RefreshToken.updateMany(
          { user: revokedDoc.user._id, revoked: false },
          { $set: { revoked: true, revokedReason: 'reuse', revokedAt: now } }
        );
        await RefreshToken.updateOne(
          { _id: revokedDoc._id },
          { $set: { revokedReason: 'reuse' } }
        );
      }

      return res.status(401).json({
        error: 'Refresh failed',
        message: 'Invalid or revoked refresh token',
      });
    }

    if (!storedTokenDoc.user || !storedTokenDoc.user.isActive) {
      return res.status(401).json({
        error: 'Refresh failed',
        message: 'Invalid or revoked refresh token',
      });
    }

    // Defense in depth: a legacy unverified account holding a refresh token
    // must not be able to mint fresh sessions.
    if (!storedTokenDoc.user.isEmailVerified) {
      return res.status(403).json({
        error: 'Email not verified',
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before refreshing your session.',
      });
    }

    const user = storedTokenDoc.user;
    const newAccessToken = generateAccessToken(user._id, user.role);
    const newRefreshToken = await createAndAttachRefreshToken(
      user,
      req,
      res,
      storedTokenDoc.familyId
    );

    res.json({
      message: 'Token rotated successfully',
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    });
  } catch (error) {
    console.error('Refresh token error:', error.message);
    res.status(500).json({
      error: 'Refresh failed',
      message: 'Internal server error',
    });
  }
});

// Logout
router.post('/logout', optionalAuth, async (req, res) => {
  try {
    const rawToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (rawToken && typeof rawToken === 'string') {
      const tokenHash = hashToken(rawToken);
      // Logout revocation gets no refresh grace, even if this token had
      // just been rotated by a concurrent request.
      await RefreshToken.updateOne(
        { tokenHash, revokedReason: { $ne: 'reuse' } },
        { $set: { revoked: true, revokedReason: 'logout', revokedAt: new Date() } }
      );
    }

    res.clearCookie('refreshToken', cookieOptions());
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Logout failed', message: 'Internal server error' });
  }
});

// Verify Access Token
router.get('/verify', authLimiter, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.replace('Bearer ', '') || req.cookies?.accessToken;

    if (!token) {
      return res.status(401).json({ error: 'Verification failed', message: 'No token provided' });
    }

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.userId);

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Verification failed', message: 'User inactive or not found' });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        error: 'Email not verified',
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address first.',
      });
    }

    if (tokenPredatesPasswordChange(decoded, user)) {
      return res.status(401).json({ error: 'Verification failed', message: 'Password was changed. Please log in again.' });
    }

    res.json({
      message: 'Token is valid',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    res.status(401).json({ error: 'Verification failed', message: 'Invalid or expired token' });
  }
});

// Verify Email OTP (NovaMind auth pattern)
router.post('/verify-email', authLimiter, validate(schemas.verifyEmail), async (req, res) => {
  try {
    const { email, code } = req.body;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(OTP_SELECT);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (!user.isActive) {
      return res.status(401).json({ error: 'Account is deactivated.' });
    }

    const result = await user.verifyOtp(code.trim(), 'verification');
    if (!result.valid) {
      return res.status(400).json({
        error: result.locked
          ? 'Too many incorrect attempts. Please request a new code.'
          : 'Invalid or expired OTP code.',
        ...(result.locked ? { code: 'OTP_LOCKED' } : {}),
      });
    }

    await user.save();

    const accessToken = generateAccessToken(user._id, user.role);
    const rawRefreshToken = await createAndAttachRefreshToken(user, req, res);

    res.json({
      message: 'Email verified successfully.',
      token: accessToken,
      accessToken,
      refreshToken: rawRefreshToken,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isEmailVerified: user.isEmailVerified,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Verification failed', message: 'Internal server error' });
  }
});

// Forgot Password (Sends Resend OTP email)
router.post('/forgot-password', authLimiter, validate(schemas.forgotPassword), async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(OTP_SELECT);
    if (!user) {
      // Security: return success even if user not found
      return res.json({ message: 'If an account exists, a 6-digit password reset code has been sent.' });
    }

    // For an existing account, cooldown and delivery failure are reported
    // honestly instead of a false "code sent". Tradeoff: those two
    // responses reveal the account exists, unlike the generic response
    // above. Accepted so users are never stranded waiting for an email
    // that was never sent.
    const issued = await issueOtp(user, sendPasswordResetEmail, 'password_reset');
    if (issued.status === 'cooldown') return sendCooldown(res, issued.retryAfterSeconds);
        if (issued.status === 'locked') return sendOtpLocked(res);
    if (issued.status === 'send-failed') return sendEmailFailure(res);

    res.json({ message: 'If an account exists, a 6-digit password reset code has been sent.' });
  } catch (error) {
    res.status(500).json({ error: 'Forgot password failed', message: 'Internal server error' });
  }
});

// Reset Password (Verifies OTP & updates password with strong password policy)
router.post('/reset-password', authLimiter, validate(schemas.resetPassword), async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(OTP_SELECT);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    if (!user.isActive) {
      return res.status(401).json({ error: 'Account is deactivated.' });
    }

    const result = await user.verifyOtp(code.trim(), 'password_reset');
    if (!result.valid) {
      return res.status(400).json({
        error: result.locked
          ? 'Too many incorrect attempts. Please request a new code.'
          : 'Invalid or expired OTP code.',
        ...(result.locked ? { code: 'OTP_LOCKED' } : {}),
      });
    }

    user.password = newPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    // Revoke every session: refresh tokens issued before the reset must die
    // with the old password.
    await RefreshToken.deleteMany({ user: user._id });

    res.json({ message: 'Password reset successfully. You can now log in with your new password.' });
  } catch (error) {
    res.status(500).json({ error: 'Reset password failed', message: 'Internal server error' });
  }
});

// Resend OTP Code
router.post('/resend-otp', authLimiter, validate(schemas.resendOtp), async (req, res) => {
  try {
    const { email, type = 'verification' } = req.body;

    const user = await User.findOne({ email: email.toLowerCase().trim() }).select(OTP_SELECT);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isReset = type === 'reset' || type === 'password_reset';
    const sendEmail = isReset ? sendPasswordResetEmail : sendVerificationEmail;
    const issued = await issueOtp(user, sendEmail, isReset ? 'password_reset' : 'verification');
    if (issued.status === 'cooldown') return sendCooldown(res, issued.retryAfterSeconds);
        if (issued.status === 'locked') return sendOtpLocked(res);
    if (issued.status === 'send-failed') return sendEmailFailure(res);

    res.json({ message: 'Verification code resent successfully.' });
  } catch (error) {
    res.status(500).json({ error: 'Resend OTP failed', message: 'Internal server error' });
  }
});

// Get Current User (/me)
router.get('/me', authenticate, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      phone: req.user.phone,
      organization: req.user.organization,
      isEmailVerified: req.user.isEmailVerified,
      createdAt: req.user.createdAt,
    },
  });
});

export { router as authRoutes };
export default router;
