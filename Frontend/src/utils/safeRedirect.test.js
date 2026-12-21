import { describe, it, expect } from 'vitest';
import { safeRedirectPath } from './safeRedirect';

describe('safeRedirectPath', () => {
  it('accepts a single-slash internal path', () => {
    expect(safeRedirectPath('/report?x=1')).toBe('/report?x=1');
  });
  it.each(['//evil.example', '/\\evil.example', 'https://evil.example', '\\evil', 'dashboard', '', null, 42])(
    'rejects %s',
    (value) => expect(safeRedirectPath(value)).toBe('/dashboard')
  );
});
