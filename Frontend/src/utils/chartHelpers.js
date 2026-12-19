/**
 * Small pure helpers for chart legibility: honest empty states,
 * text summaries a screen reader (or print reader) can use instead
 * of hover tooltips, and axis domains that do not exaggerate.
 */

/** True when there is nothing meaningful to plot. */
export function isAllZero(values) {
  return !values?.length || values.every((v) => !Number(v));
}

/**
 * Summarise a report trend series [{ date, reports }].
 * Returns null when there are no reports at all.
 */
export function summariseTrend(data) {
  if (!data?.length) return null;
  const total = data.reduce((sum, d) => sum + (Number(d.reports) || 0), 0);
  if (total === 0) return null;
  const peak = data.reduce((best, d) =>
    (Number(d.reports) || 0) > (Number(best.reports) || 0) ? d : best
  );
  return { total, peakDate: peak.date, peakValue: Number(peak.reports) || 0, points: data.length };
}

/**
 * Y axis domain for a daily average temperature series
 * [{ date, avgTemp }] where avgTemp may be null on missing days.
 * Starts at 0 degrees when readings are non-negative so the line
 * is never drawn on a truncated axis; the top rounds up to a
 * multiple of 5. Returns [0, 10] when there are no readings.
 */
export function temperatureAxisDomain(series) {
  const temps = (series || [])
    .map((d) => d?.avgTemp)
    .filter((t) => t != null && Number.isFinite(Number(t)))
    .map(Number);
  if (!temps.length) return [0, 10];
  const min = Math.min(...temps);
  const max = Math.max(...temps);
  const lo = min >= 0 ? 0 : Math.floor((min - 2) / 5) * 5;
  const hi = Math.max(lo + 5, Math.ceil((max + 2) / 5) * 5);
  return [lo, hi];
}

/**
 * Text summary of a temperature series, naming the range, how many
 * days have readings, and how many are gaps. Null when no readings.
 * `formatDate` formats the stored date value for display.
 */
export function summariseTemperature(series, formatDate = (d) => d) {
  const readings = (series || []).filter(
    (d) => d?.avgTemp != null && Number.isFinite(Number(d.avgTemp))
  );
  if (!readings.length) return null;
  const byTemp = [...readings].sort((a, b) => Number(a.avgTemp) - Number(b.avgTemp));
  const low = byTemp[0];
  const high = byTemp[byTemp.length - 1];
  const gaps = (series?.length || 0) - readings.length;
  const fmt = (t) => `${Number(t).toFixed(1)}°C`;
  let text =
    `Daily average temperature ranged from ${fmt(low.avgTemp)} on ${formatDate(low.date)} ` +
    `to ${fmt(high.avgTemp)} on ${formatDate(high.date)}, across ${readings.length} ` +
    `${readings.length === 1 ? 'day' : 'days'} with readings.`;
  if (gaps > 0) {
    text += ` ${gaps} ${gaps === 1 ? 'day has' : 'days have'} no reading and ${gaps === 1 ? 'is' : 'are'} shown as a gap in the line.`;
  }
  return text;
}

/** Exact bar width for a percentage: clamped, never given a minimum. */
export function barWidthPct(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}
