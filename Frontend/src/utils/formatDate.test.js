import { describe, expect, it } from 'vitest';
import { formatAdminDate, formatAdminDateTime } from './formatDate.js';

describe('formatAdminDate', () => {
  it('formats as day, short month, year in Pakistan time', () => {
    expect(formatAdminDate('2026-12-20T10:00:00Z')).toBe('20 Dec 2026');
  });

  it('states missing and invalid dates instead of inventing one', () => {
    expect(formatAdminDate(null)).toBe('Date not recorded');
    expect(formatAdminDate('not-a-date')).toBe('Date not recorded');
  });

  it('adds a short PKT time for detail views', () => {
    expect(formatAdminDateTime('2026-12-20T10:00:00Z')).toBe(
      '20 Dec 2026, 3:00 pm PKT'
    );
  });
});
