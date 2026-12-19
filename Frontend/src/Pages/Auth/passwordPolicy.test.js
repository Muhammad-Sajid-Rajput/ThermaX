import { describe, expect, it } from 'vitest';
import {
  getMissingPasswordRequirements,
  getPasswordChecks,
  getPasswordStrength,
  getPasswordStrengthLabel,
  validatePassword,
} from './passwordPolicy';

describe('passwordPolicy', () => {
  it('accepts a password meeting every backend rule', () => {
    expect(validatePassword('HeatMap9!x')).toBe('');
    expect(getMissingPasswordRequirements('HeatMap9!x')).toEqual([]);
  });

  it('rejects the old 6-character signup minimum', () => {
    expect(validatePassword('Abc12!')).toContain('at least 8 characters');
  });

  it('names each missing requirement', () => {
    const missing = getMissingPasswordRequirements('abcdefgh').map((c) => c.id);
    expect(missing).toEqual(['uppercase', 'digit', 'special']);
    expect(validatePassword('abcdefgh')).toContain('an uppercase letter');
    expect(validatePassword('abcdefgh')).toContain('a number');
    expect(validatePassword('abcdefgh')).toContain('a special character');
  });

  it('requires a password', () => {
    expect(validatePassword('')).toBe('Password is required');
  });

  it('only counts special characters the backend accepts', () => {
    const special = (pw) => getPasswordChecks(pw).find((c) => c.id === 'special').met;
    expect(special('Abcdef1!')).toBe(true);
    expect(special('Abcdef1#')).toBe(true);
    expect(special('Abcdef1 ')).toBe(false);
    expect(special('Abcdef12')).toBe(false);
  });

  it('scores strength from requirements met, with guidance labels', () => {
    expect(getPasswordStrength('')).toBe(0);
    expect(getPasswordStrength('abc')).toBe(1);
    expect(getPasswordStrengthLabel(getPasswordStrength('abc'))).toBe('Weak');
    expect(getPasswordStrength('HeatMap9!x')).toBe(4);
    expect(getPasswordStrength('HeatMap9!xyz')).toBe(5);
    expect(getPasswordStrengthLabel(5)).toBe('Strong');
  });
});
