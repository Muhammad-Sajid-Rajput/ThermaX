import pakistanBoundary from '../data/pakistan-boundary.json';

/**
 * Normalizes city names for display and querying (e.g. "karachi" -> "Karachi",
 * "mian channu" -> "Mian Channu").
 */
export function normalizeCity(name) {
  if (!name || typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  return trimmed
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/** Risk-tier rank for "highest tier" selection (higher = more severe). */
export const TIER_RANK = {
  critical: 4,
  high: 3,
  moderate: 2,
  low: 1,
  unknown: 0,
};

export function highestTier(hotspots) {
  let best = null;
  let bestRank = -1;
  for (const h of hotspots || []) {
    const rank = TIER_RANK[h.riskTier] ?? 0;
    if (rank > bestRank) {
      bestRank = rank;
      best = h;
    }
  }
  return best;
}

export const PAKISTAN_BOUNDS = {
  minLat: 23.0,
  maxLat: 37.5,
  minLng: 60.5,
  maxLng: 78.0,
};

// Precise Pakistan boundary (GADM 4.1 level 0), a copy of
// Backend/data/pakistan-boundary.json — keep the two in sync. The submit
// form checks this client-side so a cross-border location is caught at
// step 1 instead of after submit; the server re-checks with the same
// polygon and is authoritative. The rectangle below is only a cheap
// pre-filter, never the decision: Amritsar sits inside the rectangle,
// ~50 km from Lahore, and only the border line keeps it out, while
// Kasur (~46 km) and Gwadar stay inside.
const PAKISTAN_POLYGONS = (pakistanBoundary.coordinates || []).map(
  (polygon) => polygon[0]
).filter(Boolean);

/** Standard ray-casting point-in-polygon helper. Point is [lng, lat]. */
export function isPointInPolygon(point, polygon) {
  const [lng, lat] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isLocationInPakistan(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
  if (
    latNum < PAKISTAN_BOUNDS.minLat ||
    latNum > PAKISTAN_BOUNDS.maxLat ||
    lngNum < PAKISTAN_BOUNDS.minLng ||
    lngNum > PAKISTAN_BOUNDS.maxLng
  ) {
    return false;
  }
  if (!PAKISTAN_POLYGONS.length) return true;
  return PAKISTAN_POLYGONS.some((ring) => isPointInPolygon([lngNum, latNum], ring));
}

