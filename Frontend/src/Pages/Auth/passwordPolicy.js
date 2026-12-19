// Single frontend password policy, aligned with the backend schema
// (Backend/middleware/validation.js): 8+ characters with uppercase,
// lowercase, a digit and a special character, plus a zxcvbn score of
// at least 2 on the server. The same rules apply to signup and reset.
// The zxcvbn check cannot be reproduced here, so the UI also warns
// against common or predictable passwords before submission.

export const PASSWORD_POLICY_TEXT =
  'Use at least 8 characters with an uppercase letter, a lowercase letter, a number and a special character. Avoid common words or repeated patterns, as very common passwords are rejected.';

// Same special-character set the backend pattern accepts.
const SPECIAL_CHARACTER = /[@$!%*?&^#()[\]{}_\-+=~|:<>,./]/;

export const PASSWORD_REQUIREMENTS = [
  {
    id: 'length',
    label: 'At least 8 characters',
    test: (password) => password.length >= 8,
  },
  {
    id: 'uppercase',
    label: 'An uppercase letter',
    test: (password) => /[A-Z]/.test(password),
  },
  {
    id: 'lowercase',
    label: 'A lowercase letter',
    test: (password) => /[a-z]/.test(password),
  },
  {
    id: 'digit',
    label: 'A number',
    test: (password) => /\d/.test(password),
  },
  {
    id: 'special',
    label: 'A special character (for example !, @ or #)',
    test: (password) => SPECIAL_CHARACTER.test(password),
  },
];

export const getPasswordChecks = (password = '') =>
  PASSWORD_REQUIREMENTS.map(({ id, label, test }) => ({
    id,
    label,
    met: test(password),
  }));

export const getMissingPasswordRequirements = (password = '') =>
  getPasswordChecks(password).filter((check) => !check.met);

// Returns an error message, or '' when the password meets the policy.
export const validatePassword = (password = '') => {
  if (!password) return 'Password is required';
  const missing = getMissingPasswordRequirements(password);
  if (missing.length === 0) return '';
  const list = missing.map((check) => check.label.toLowerCase()).join(', ');
  return `Password still needs: ${list}.`;
};

// 0 to 5, one point per requirement met, with a bonus point for a
// longer password that already meets every requirement.
export const getPasswordStrength = (password = '') => {
  if (!password) return 0;
  const met = getPasswordChecks(password).filter((check) => check.met).length;
  if (met === PASSWORD_REQUIREMENTS.length && password.length >= 12) return 5;
  return Math.min(met, 4);
};

export const getPasswordStrengthLabel = (strength) => {
  if (strength <= 1) return 'Weak';
  if (strength === 2) return 'Fair';
  if (strength === 3) return 'Good';
  return 'Strong';
};
