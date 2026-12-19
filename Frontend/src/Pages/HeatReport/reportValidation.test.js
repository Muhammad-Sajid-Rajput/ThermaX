import { describe, it, expect } from 'vitest';
import {
  validateReportStep,
  validateReportForm,
  DESCRIPTION_MAX_LENGTH,
} from './reportValidation.js';

const NOW = new Date('2026-12-20T12:00:00');

const validForm = {
  latitude: '24.8607',
  longitude: '67.0011',
  areaName: 'Saddar',
  severity: '3',
  causes: [],
  observedAt: '2026-12-20T11:30',
  description: 'Hot pavement, no shade.',
};

describe('validateReportStep step 1 (location)', () => {
  it('accepts coordinates inside Pakistan with a past observation time', () => {
    expect(validateReportStep(validForm, 1, NOW)).toEqual({});
  });

  it('requires latitude and longitude separately', () => {
    const errors = validateReportStep(
      { ...validForm, latitude: '', longitude: '' },
      1,
      NOW
    );
    expect(errors.latitude).toBeTruthy();
    expect(errors.longitude).toBeTruthy();
    expect(errors.location).toBeUndefined();
  });

  it('rejects non-numeric coordinates', () => {
    const errors = validateReportStep(
      { ...validForm, latitude: 'north' },
      1,
      NOW
    );
    expect(errors.latitude).toBeTruthy();
  });

  it('rejects coordinates outside Pakistan as a pair-level error', () => {
    const errors = validateReportStep(
      { ...validForm, latitude: '51.5074', longitude: '-0.1278' },
      1,
      NOW
    );
    expect(errors.location).toMatch(/within Pakistan/);
    expect(errors.latitude).toBeUndefined();
    expect(errors.longitude).toBeUndefined();
  });

  it('rejects a future observation time instead of clamping it', () => {
    const errors = validateReportStep(
      { ...validForm, observedAt: '2026-12-20T12:01' },
      1,
      NOW
    );
    expect(errors.observedAt).toMatch(/future/);
  });

  it('requires an observation time', () => {
    const errors = validateReportStep(
      { ...validForm, observedAt: '' },
      1,
      NOW
    );
    expect(errors.observedAt).toBeTruthy();
  });
});

describe('validateReportStep steps 2 and 3', () => {
  it('requires a severity from 1 to 5', () => {
    expect(validateReportStep({ ...validForm, severity: '' }, 2, NOW).severity).toBeTruthy();
    expect(validateReportStep({ ...validForm, severity: '6' }, 2, NOW).severity).toBeTruthy();
    expect(validateReportStep(validForm, 2, NOW)).toEqual({});
  });

  it('caps field notes at the counter limit', () => {
    const tooLong = 'x'.repeat(DESCRIPTION_MAX_LENGTH + 1);
    expect(
      validateReportStep({ ...validForm, description: tooLong }, 3, NOW).description
    ).toBeTruthy();
    expect(validateReportStep(validForm, 3, NOW)).toEqual({});
  });
});

describe('validateReportForm (submit revalidation)', () => {
  it('passes a complete valid form', () => {
    const { errors, firstInvalidStep } = validateReportForm(validForm, NOW);
    expect(errors).toEqual({});
    expect(firstInvalidStep).toBeNull();
  });

  it('jumps to step 1 when the location became invalid after step 1', () => {
    const { errors, firstInvalidStep } = validateReportForm(
      { ...validForm, latitude: '51.5074', longitude: '-0.1278' },
      NOW
    );
    expect(firstInvalidStep).toBe(1);
    expect(errors.location).toMatch(/within Pakistan/);
  });

  it('jumps to step 2 when only severity is missing', () => {
    const { firstInvalidStep } = validateReportForm(
      { ...validForm, severity: '' },
      NOW
    );
    expect(firstInvalidStep).toBe(2);
  });

  it('reports the earliest invalid step when several steps are invalid', () => {
    const { errors, firstInvalidStep } = validateReportForm(
      { ...validForm, latitude: '', severity: '' },
      NOW
    );
    expect(firstInvalidStep).toBe(1);
    expect(errors.latitude).toBeTruthy();
    expect(errors.severity).toBeTruthy();
  });
});
