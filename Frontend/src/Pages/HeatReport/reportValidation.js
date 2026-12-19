import { isLocationInPakistan } from '../../utils/city';

/**
 * Validation for the 4-step heat report form.
 *
 * Pure functions so the rules can be unit tested without rendering the
 * page. Errors are keyed by field name; `location` is the pair-level
 * error (coordinates outside Pakistan) that belongs to both inputs.
 */

export const DESCRIPTION_MAX_LENGTH = 500;

const STEP_FIELDS = {
  1: ['latitude', 'longitude', 'location', 'observedAt'],
  2: ['severity'],
  3: ['description'],
  4: [],
};

function isBlank(value) {
  return value === '' || value == null;
}

export function validateReportStep(form, step, now = new Date()) {
  const errors = {};

  if (step === 1) {
    const latBlank = isBlank(form.latitude);
    const lngBlank = isBlank(form.longitude);
    if (latBlank || !Number.isFinite(Number(form.latitude))) {
      errors.latitude = 'Enter a latitude.';
    }
    if (lngBlank || !Number.isFinite(Number(form.longitude))) {
      errors.longitude = 'Enter a longitude.';
    }
    if (
      !errors.latitude &&
      !errors.longitude &&
      !isLocationInPakistan(form.latitude, form.longitude)
    ) {
      errors.location = 'Report location must be within Pakistan.';
    }

    if (isBlank(form.observedAt)) {
      errors.observedAt = 'Enter the observation date and time.';
    } else {
      const observed = new Date(form.observedAt);
      if (Number.isNaN(observed.getTime())) {
        errors.observedAt = 'Enter a valid observation date and time.';
      } else if (observed.getTime() > now.getTime()) {
        errors.observedAt = 'Observation time cannot be in the future.';
      }
    }
  }

  if (step === 2) {
    const severity = Number(form.severity);
    if (!Number.isInteger(severity) || severity < 1 || severity > 5) {
      errors.severity = 'Select a severity level from 1 to 5.';
    }
  }

  if (step === 3) {
    if ((form.description || '').length > DESCRIPTION_MAX_LENGTH) {
      errors.description = `Field notes must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
    }
  }

  return errors;
}

/**
 * Validate every step. Returns all errors plus the first step that has
 * one (null when the whole form is valid), so submit can jump the user
 * straight to the step they need to fix.
 */
export function validateReportForm(form, now = new Date()) {
  const errors = {};
  let firstInvalidStep = null;
  for (const step of [1, 2, 3]) {
    const stepErrors = validateReportStep(form, step, now);
    if (Object.keys(stepErrors).length > 0 && firstInvalidStep == null) {
      firstInvalidStep = step;
    }
    Object.assign(errors, stepErrors);
  }
  return { errors, firstInvalidStep };
}

/** Error keys that belong to a step, for clearing as fields are fixed. */
export function errorKeysForStep(step) {
  return STEP_FIELDS[step] || [];
}
