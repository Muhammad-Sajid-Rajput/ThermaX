import { describe, it, expect } from 'vitest';
import {
  isAllZero,
  summariseTrend,
  temperatureAxisDomain,
  summariseTemperature,
  barWidthPct,
} from './chartHelpers.js';

describe('isAllZero', () => {
  it('treats empty and all-zero series as nothing to plot', () => {
    expect(isAllZero([])).toBe(true);
    expect(isAllZero([0, 0, 0])).toBe(true);
    expect(isAllZero(null)).toBe(true);
    expect(isAllZero([0, 2])).toBe(false);
  });
});

describe('summariseTrend', () => {
  it('totals reports and names the peak day', () => {
    expect(
      summariseTrend([
        { date: 'Mon', reports: 2 },
        { date: 'Tue', reports: 5 },
        { date: 'Wed', reports: 1 },
      ])
    ).toEqual({ total: 8, peakDate: 'Tue', peakValue: 5, points: 3 });
  });

  it('returns null for an all-zero trend instead of inventing a peak', () => {
    expect(summariseTrend([{ date: 'Mon', reports: 0 }])).toBeNull();
    expect(summariseTrend([])).toBeNull();
  });
});

describe('temperatureAxisDomain', () => {
  it('starts at zero so the axis is not truncated', () => {
    expect(temperatureAxisDomain([{ avgTemp: 32 }, { avgTemp: 41 }])).toEqual([0, 45]);
  });

  it('ignores missing days and handles no readings', () => {
    expect(temperatureAxisDomain([{ avgTemp: null }, { avgTemp: 38 }])).toEqual([0, 40]);
    expect(temperatureAxisDomain([{ avgTemp: null }])).toEqual([0, 10]);
    expect(temperatureAxisDomain([])).toEqual([0, 10]);
  });
});

describe('summariseTemperature', () => {
  it('names the range and counts gap days', () => {
    const text = summariseTemperature([
      { date: '2026-12-01', avgTemp: 30 },
      { date: '2026-12-02', avgTemp: null },
      { date: '2026-12-03', avgTemp: 36.5 },
    ]);
    expect(text).toContain('30.0°C on 2026-12-01');
    expect(text).toContain('36.5°C on 2026-12-03');
    expect(text).toContain('1 day has no reading');
    expect(text).toContain('gap');
  });

  it('returns null when there are no readings', () => {
    expect(summariseTemperature([{ date: 'x', avgTemp: null }])).toBeNull();
  });
});

describe('barWidthPct', () => {
  it('is exact, with no minimum-width exaggeration', () => {
    expect(barWidthPct(1)).toBe(1);
    expect(barWidthPct(0)).toBe(0);
    expect(barWidthPct(140)).toBe(100);
    expect(barWidthPct('nope')).toBe(0);
  });
});
