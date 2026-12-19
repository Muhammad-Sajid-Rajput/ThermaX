import { describe, it, expect } from 'vitest';
import {
  canonicalStatus,
  statusLabel,
  severityWord,
  severityLabel,
  humaniseCategory,
  isSyntheticReport,
  SEVERITY_COLORS,
  severityColor,
} from './reportLabels.js';

describe('status labels', () => {
  it('maps the lifecycle vocabulary to one label each', () => {
    expect(statusLabel('pending')).toBe('Pending');
    expect(statusLabel('verified')).toBe('Verified');
    expect(statusLabel('flagged')).toBe('Flagged');
    expect(statusLabel('rejected')).toBe('Rejected');
  });

  it('normalises case and legacy aliases', () => {
    expect(canonicalStatus('Validated')).toBe('verified');
    expect(statusLabel('anomaly')).toBe('Flagged');
    expect(statusLabel(' VERIFIED ')).toBe('Verified');
  });

  it('never guesses a status for unknown or missing values', () => {
    expect(statusLabel('')).toBe('Status not recorded');
    expect(statusLabel(null)).toBe('Status not recorded');
    expect(statusLabel(undefined)).toBe('Status not recorded');
    expect(statusLabel('something-else')).toBe('Status not recorded');
  });
});

describe('severity labels', () => {
  it('uses the submission form naming, Level 3 is High', () => {
    expect(severityLabel(1)).toBe('Level 1 (Mild)');
    expect(severityLabel(2)).toBe('Level 2 (Moderate)');
    expect(severityLabel(3)).toBe('Level 3 (High)');
    expect(severityLabel(4)).toBe('Level 4 (Severe)');
    expect(severityLabel(5)).toBe('Level 5 (Extreme)');
    expect(severityWord('4')).toBe('Severe');
  });

  it('returns null instead of inventing a severity', () => {
    expect(severityLabel(null)).toBeNull();
    expect(severityLabel(undefined)).toBeNull();
    expect(severityLabel(0)).toBeNull();
    expect(severityLabel(6)).toBeNull();
    expect(severityLabel(3.5)).toBeNull();
    expect(severityLabel('high')).toBeNull();
  });
});

describe('category and synthetic helpers', () => {
  it('humanises stored enums', () => {
    expect(humaniseCategory('urban_heat_island')).toBe('Urban heat island');
    expect(humaniseCategory('')).toBeNull();
    expect(humaniseCategory(null)).toBeNull();
  });

  it('only flags reports the API marked synthetic', () => {
    expect(isSyntheticReport({ isSynthetic: true })).toBe(true);
    expect(isSyntheticReport({ isSynthetic: false })).toBe(false);
    expect(isSyntheticReport({})).toBe(false);
    expect(isSyntheticReport(null)).toBe(false);
  });
});

describe('severity colours', () => {
  it('has one colour per level 1-5, matching the form scale', () => {
    expect(Object.keys(SEVERITY_COLORS)).toEqual(['1', '2', '3', '4', '5']);
    expect(severityColor(3)).toBe('#f59e0b');
    expect(severityColor('5')).toBe('#ef4444');
  });

  it('returns null for unrecorded levels', () => {
    expect(severityColor(0)).toBeNull();
    expect(severityColor(6)).toBeNull();
    expect(severityColor(null)).toBeNull();
    expect(severityColor('high')).toBeNull();
  });
});
