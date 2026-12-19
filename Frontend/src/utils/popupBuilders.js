import { escapeHtml } from './escapeHtml';
import {
  SYNTHETIC_LABEL,
  humaniseCategory,
  severityLabel,
} from './reportLabels.js';

/**
 * Leaflet popup HTML builders.
 *
 * Leaflet's `bindPopup(html)` sets `innerHTML`, so every value that comes
 * from the API (report descriptions, area names, hotspot labels, and even
 * "numeric" fields, which a compromised payload could turn into strings)
 * is escaped or coerced here. Components must build popups through these
 * builders, never by hand-rolled template literals.
 */

function safeSeverity(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(1) : 'N/A';
}

function safeTemp(value) {
  return value != null ? `${escapeHtml(value)}°C` : 'N/A';
}

/** Hotspot popup shared by the dashboard map and the report mini-map. */
export function buildHotspotPopup(hotspot, color = '#0f766e') {
  const hs = hotspot || {};
  const tier = hs.riskTier && hs.riskTier !== 'unknown'
    ? hs.riskTier.charAt(0).toUpperCase() + hs.riskTier.slice(1)
    : null;
  const label = tier ? `Thermal Vulnerability Index (TVI): ${tier} risk` : (hs.severityLabel || hs.priority || 'Hotspot');
  const tviScore = hs.tvi != null && Number.isFinite(Number(hs.tvi))
    ? Number(hs.tvi).toFixed(2)
    : null;

  return `
    <div style="min-width:200px;font-family:Inter,sans-serif;line-height:1.5">
      <div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#1e293b;">
        ${escapeHtml(hs.area || hs.city || 'Hotspot area')}
      </div>
      <span style="background:${color}22;color:${color};font-size:11px;font-weight:600;padding:2px 8px;border-radius:12px;display:inline-block;margin-bottom:8px;">
        ${escapeHtml(label)}
      </span>
      ${hs.city && hs.area && hs.city !== hs.area ? `<div style="font-size:12px;color:#475569;margin-bottom:6px">${escapeHtml(hs.city)}</div>` : ''}
      <div style="font-size:12px;color:#475569">
        ${tviScore != null ? `
        <div style="display:flex; justify-content:space-between; margin-bottom:2px;">
          <span>Thermal Vulnerability Index (TVI):</span> <b>${escapeHtml(tviScore)}${tier ? ` (${escapeHtml(tier)})` : ''}</b>
        </div>` : ''}
        <div style="display:flex; justify-content:space-between;">
          <span>Average temperature:</span> <b>${safeTemp(hs.avgTemp ?? hs.avgTemperature)}</b>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Average severity:</span> <b>${escapeHtml(safeSeverity(hs.avgSeverity))}</b>
        </div>
        <div style="display:flex; justify-content:space-between;">
          <span>Reports:</span> <b>${escapeHtml(hs.reportCount ?? 'Not recorded')}</b>
        </div>
      </div>
    </div>`;
}

/** Citizen-report marker popup (dashboard map + report mini-map). */
export function buildReportPopup(report) {
  const r = report || {};
  const area = r.area || r.city || 'Area not recorded';
  const category = humaniseCategory(r.category);
  const severity = severityLabel(r.severityLevel ?? r.severity);
  const meta = [category, r.isSynthetic === true ? SYNTHETIC_LABEL : null]
    .filter(Boolean)
    .join(' \u00b7 ');
  return `
    <div style="min-width:210px;font-family:Inter,sans-serif;line-height:1.5">
      <div style="font-weight:700;font-size:13px;margin-bottom:1px">${escapeHtml(area)}</div>
      ${meta ? `<div style="font-size:11px;color:#475569;margin-bottom:5px">${escapeHtml(meta)}</div>` : ''}
      <div style="font-size:12px;color:#334155;margin-bottom:5px">${escapeHtml(r.description || 'No description recorded.')}</div>
      <div style="font-size:11px;color:#475569">
        <b>Severity:</b> ${escapeHtml(severity || 'Not recorded')}
      </div>
    </div>`;
}

export default { buildHotspotPopup, buildReportPopup };
