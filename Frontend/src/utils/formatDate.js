/**
 * One date format for admin tables and detail views: "20 Dec 2026".
 * Times, where they matter, use the same date plus a short time.
 * Missing or invalid values are stated, never replaced with "now".
 * Asia/Karachi keeps the day boundary the same for every admin.
 */

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatAdminDate(value) {
  const date = parseDate(value);
  if (!date) return 'Date not recorded';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Karachi',
  }).format(date);
}

export function formatAdminDateTime(value) {
  const date = parseDate(value);
  if (!date) return 'Date not recorded';
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  }).format(date);
  return `${formatAdminDate(value)}, ${time} PKT`;
}
