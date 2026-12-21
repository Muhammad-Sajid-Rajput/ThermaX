import { describe, it, expect } from 'vitest';
import { sendVerificationEmail } from '../services/emailService.js';

describe('email service fail-closed', () => {
  it('refuses to fake success when NODE_ENV is unset and no key is set', async () => {
    const savedEnv = process.env.NODE_ENV;
    const savedKey = process.env.RESEND_API_KEY;
    try {
      delete process.env.NODE_ENV;
      delete process.env.RESEND_API_KEY;
      await expect(
        sendVerificationEmail('user@example.com', 'User', '123456')
      ).rejects.toThrow(/not configured/);
    } finally {
      process.env.NODE_ENV = savedEnv;
      if (savedKey !== undefined) process.env.RESEND_API_KEY = savedKey;
    }
  });

  it('explicit test environment uses the preview path without exposing the code', async () => {
    const savedKey = process.env.RESEND_API_KEY;
    try {
      process.env.NODE_ENV = 'test';
      delete process.env.RESEND_API_KEY;
      const result = await sendVerificationEmail('user@example.com', 'User', '123456');
      expect(result.id).toBe('dev-preview-id');
      expect(JSON.stringify(result)).not.toContain('123456');
    } finally {
      if (savedKey !== undefined) process.env.RESEND_API_KEY = savedKey;
    }
  });
});
