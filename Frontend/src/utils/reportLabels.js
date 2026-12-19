/**
 * One shared vocabulary for report status and severity on user pages.
 * Admin pages adopt this module in a later chunk; do not add a second map.
 *
 * Severity words match the report submission form, which is where a
 * report's severity level gets its meaning:
 *   1 Mild, 2 Moderate, 3 High, 4 Severe, 5 Extreme.
 * (This settles the old Level 3 = Moderate vs High contradiction in
 * favour of the form: Level 3 is High.)
 *
 * Unknown or missing values return an honest "not recorded" label or
 * null, never a guessed status or severity.
 */

export const STATUS_LABELS = {
  pending: 'Pending',
  verified: 'Verified',
  flagged: 'Flagged',
  rejected: 'Rejected',
};

// Legacy aliases kept for old records.
const STATUS_ALIASES = { validated: 'verified', anomaly: 'flagged' };

export function canonicalStatus(status) {
  const key = String(status || '').trim().toLowerCase();
  return STATUS_ALIASES[key] || key;
}

export function statusLabel(status) {
  return STATUS_LABELS[canonicalStatus(status)] || 'Status not recorded';
}

export const SEVERITY_LABELS = {
  1: 'Mild',
  2: 'Moderate',
  3: 'High',
  4: 'Severe',
  5: 'Extreme',
};

/**
 * Shared severity colours, matching the submission form scale
 * (emerald, amber, amber, orange, red). Map markers and the form must
 * read from here so a level never changes colour between pages.
 */
export const SEVERITY_COLORS = {
  1: '#10b981',
  2: '#fbbf24',
  3: '#f59e0b',
  4: '#f97316',
  5: '#ef4444',
};

/** Colour for a severity level, or null when not recorded. */
export function severityColor(level) {
  const n = Number(level);
  if (!Number.isInteger(n)) return null;
  return SEVERITY_COLORS[n] || null;
}

/** Word for an integer severity level 1-5, or null when not recorded. */
export function severityWord(level) {
  const n = Number(level);
  if (!Number.isInteger(n)) return null;
  return SEVERITY_LABELS[n] || null;
}

/** "Level 3 (High)" for a recorded level, or null when not recorded. */
export function severityLabel(level) {
  const word = severityWord(level);
  return word ? `Level ${Number(level)} (${word})` : null;
}

/**
 * Humanise a stored category enum for display:
 * "urban_heat_island" becomes "Urban heat island".
 * Returns null when there is no category to show.
 */
export function humaniseCategory(category) {
  const text = String(category || '').trim().replace(/[_-]+/g, ' ');
  if (!text) return null;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Badge text for demo/synthetic reports (Report.isSynthetic). */
export const SYNTHETIC_LABEL = 'Demo data';

export function isSyntheticReport(report) {
  return report?.isSynthetic === true;
}

/**
 * Parse a severity value in any shape the API or older UI produced
 * (3, "3", "S3", "Level 3") into an integer level 1-5, or null.
 */
export function parseSeverityLevel(value) {
  if (value == null) return null;
  const match = String(value).trim().match(/^(?:s|level\s*)?([1-5])$/i);
  return match ? Number(match[1]) : null;
}

/** Readable text colour on a severity fill: dark on the amber levels. */
export function severityTextColor(level) {
  const n = parseSeverityLevel(level);
  return n === 2 || n === 3 ? '#1e293b' : '#ffffff';
}

/**
 * Legend entries for the severity scale, lowest first:
 * [{ level, label: "Level 1 (Mild)", color, textColor }, ...]
 * Map, chart and form legends all read from here so wording and
 * colours never drift between views.
 */
export function severityLegendItems() {
  return [1, 2, 3, 4, 5].map((level) => ({
    level,
    label: severityLabel(level),
    color: SEVERITY_COLORS[level],
    textColor: severityTextColor(level),
  }));
}
