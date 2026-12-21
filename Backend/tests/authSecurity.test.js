import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../services/emailService.js', () => ({
  sendVerificationEmail: vi.fn(async () => ({ id: 'test-email' })),
  sendPasswordResetEmail: vi.fn(async () => ({ id: 'test-email' })),
}));
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../app.js';
import { User } from '../models/User.js';
import { getJwtSecret } from '../config/env.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/emailService.js';

const EMAIL = 'security@example.com';
const PASSWORD = 'Str0ng!Passw0rd';

const otpLog = [];
const _origGenerateOtp = User.prototype.generateOtp;
User.prototype.generateOtp = async function (...args) {
  const otp = await _origGenerateOtp.apply(this, args);
  otpLog.push({ email: this.email, otp, purpose: args[0] || 'verification' });
  return otp;
};
const otpFor = (purpose) =>
  otpLog.filter((e) => e.email === EMAIL && e.purpose === purpose).pop()?.otp;

let ipCounter = 10;
const post = (path) =>
  request(app).post(path).set('X-Forwarded-For', `203.0.113.${ipCounter}`);
const signup = () =>
  post('/api/v1/auth/signup').send({ name: 'Sec User', email: EMAIL, password: PASSWORD });
const verify = (code) => post('/api/v1/auth/verify-email').send({ email: EMAIL, code });
const login = () => post('/api/v1/auth/login').send({ email: EMAIL, password: PASSWORD });
async function verifiedLogin() {
  await signup();
  await verify(otpFor('verification'));
  const res = await login();
  expect(res.status).toBe(200);
  return res.body;
}
async function expireCooldown() {
  await User.updateOne(
    { email: EMAIL },
    { $set: { emailOtpSentAt: new Date(Date.now() - 61 * 1000) } }
  );
}

describe('auth security hardening', () => {
  beforeEach(() => {
    ipCounter += 1;
    sendVerificationEmail.mockReset().mockResolvedValue({ id: 'test-email' });
    sendPasswordResetEmail.mockReset().mockResolvedValue({ id: 'test-email' });
  });

  it('binds OTPs to their purpose', async () => {
    await signup();
    const verificationCode = otpFor('verification');
    const reset = await post('/api/v1/auth/reset-password').send({
      email: EMAIL,
      code: verificationCode,
      newPassword: 'NewStr0ng!Pass1',
    });
    expect(reset.status).toBe(400);
    // The same code still works for its own purpose.
    expect((await verify(verificationCode)).status).toBe(200);

    await expireCooldown();
    await post('/api/v1/auth/forgot-password').send({ email: EMAIL });
    const resetCode = otpFor('password_reset');
    expect((await verify(resetCode)).status).toBe(400);
    const ok = await post('/api/v1/auth/reset-password').send({
      email: EMAIL,
      code: resetCode,
      newPassword: 'NewStr0ng!Pass1',
    });
    expect(ok.status).toBe(200);
  });

  it('caps parallel wrong OTP attempts atomically at 5', async () => {
    await signup();
    const correct = otpFor('verification');
    const wrong = correct === '000000' ? '111111' : '000000';
    await Promise.all(Array.from({ length: 10 }, () => verify(wrong)));
    const user = await User.findOne({ email: EMAIL }).select(
      '+emailOtp +emailOtpAttempts +emailOtpTotalAttempts'
    );
    expect(user.emailOtpAttempts).toBeLessThanOrEqual(5);
    expect(user.emailOtpTotalAttempts).toBeLessThanOrEqual(5);
    expect(user.emailOtp).toBeUndefined();
    expect((await verify(correct)).status).toBe(400);
  });

  it('resend does not refill the total attempt budget', async () => {
    await signup();
    for (let round = 0; round < 3; round += 1) {
      const correct = otpFor('verification');
      const wrong = correct === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i += 1) await verify(wrong);
      await expireCooldown();
      const resend = await post('/api/v1/auth/resend-otp').send({
        email: EMAIL,
        type: 'verification',
      });
      if (round < 2) {
        expect(resend.status).toBe(200);
      } else {
        // 15 total wrong attempts inside the window: no new code.
        expect(resend.status).toBe(429);
        expect(resend.body.code).toBe('OTP_LOCKED');
      }
    }
  });

  it('verify-email refuses a deactivated account without consuming the code', async () => {
    await signup();
    await User.updateOne({ email: EMAIL }, { $set: { isActive: false } });
    const res = await verify(otpFor('verification'));
    expect(res.status).toBe(401);
    await User.updateOne({ email: EMAIL }, { $set: { isActive: true } });
    expect((await verify(otpFor('verification'))).status).toBe(200);
  });

  it('refresh grace is spent once; reuse after grace revokes the family', async () => {
    const { refreshToken: first } = await verifiedLogin();
    const rotated = await post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(rotated.status).toBe(200);
    const second = rotated.body.refreshToken;
    expect(second).toBeTruthy();

    const grace = await post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(grace.status).toBe(200);
    expect(grace.body.accessToken).toBeTruthy();
    expect(grace.body.refreshToken).toBeUndefined();

    const reuse = await post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(reuse.status).toBe(401);
    // Family revoked: the legitimately rotated token is dead too.
    const family = await post('/api/v1/auth/refresh').send({ refreshToken: second });
    expect(family.status).toBe(401);
  });

  it('logout revocation gets no grace', async () => {
    const { refreshToken: first } = await verifiedLogin();
    const rotated = await post('/api/v1/auth/refresh').send({ refreshToken: first });
    const second = rotated.body.refreshToken;
    await post('/api/v1/auth/logout').send({ refreshToken: first });
    const graceAttempt = await post('/api/v1/auth/refresh').send({ refreshToken: first });
    expect(graceAttempt.status).toBe(401);
    // The current token was not the one logged out, so it still rotates.
    const stillValid = await post('/api/v1/auth/refresh').send({ refreshToken: second });
    expect(stillValid.status).toBe(200);
  });

  it('access tokens minted before a password change are rejected', async () => {
    const { accessToken } = await verifiedLogin();
    const me = () =>
      request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('X-Forwarded-For', `203.0.113.${ipCounter}`);
    expect((await me()).status).toBe(200);
    await User.updateOne(
      { email: EMAIL },
      { $set: { passwordChangedAt: new Date(Date.now() + 5) } }
    );
    expect((await me()).status).toBe(401);
  });

  it('rejects JWTs signed with a different algorithm', async () => {
    const { accessToken } = await verifiedLogin();
    const user = await User.findOne({ email: EMAIL });
    const foreign = jwt.sign({ userId: user._id, role: user.role }, getJwtSecret(), {
      algorithm: 'HS384',
      expiresIn: '15m',
    });
    expect(foreign).not.toBe(accessToken);
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${foreign}`);
    expect(res.status).toBe(401);
  });

  it('production rejects a short or placeholder JWT secret', () => {
    const savedEnv = process.env.NODE_ENV;
    const savedSecret = process.env.JWT_SECRET;
    const savedAccess = process.env.JWT_ACCESS_SECRET;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.JWT_ACCESS_SECRET;
      process.env.JWT_SECRET = 'short';
      expect(() => getJwtSecret()).toThrow(/too weak/);
      process.env.JWT_SECRET = 'your-secret-here-please-change-this-value-now';
      expect(() => getJwtSecret()).toThrow(/too weak/);
      process.env.JWT_SECRET = 'a'.repeat(48);
      expect(getJwtSecret()).toHaveLength(48);
    } finally {
      process.env.NODE_ENV = savedEnv;
      if (savedSecret !== undefined) process.env.JWT_SECRET = savedSecret;
      if (savedAccess !== undefined) process.env.JWT_ACCESS_SECRET = savedAccess;
    }
  });
});
