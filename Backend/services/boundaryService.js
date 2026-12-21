// Canonical server-side Pakistan boundary & city resolution.
//
// Accepts any coordinate inside Pakistan's real boundary
// (Backend/data/pakistan-boundary.json, GADM 4.1 level 0), resolving the
// actual city/town name server-side via OpenStreetMap reverse geocoding
// (restricted to Pakistan) with cities.json bboxes/centers as an
// offline/test fallback. A client-supplied city is only ever a hint: it
// is accepted when it agrees with the server-side resolution for those
// coordinates, never on its own: the client never decides its own city.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, '../data');

let cityDefs = [];

function loadCities() {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'cities.json'), 'utf8');
    const parsed = JSON.parse(raw);
    cityDefs = parsed.cities || [];
  } catch (err) {
    console.warn('cities.json loading warning:', err.message);
    cityDefs = [];
  }
}

loadCities();

// ─── Precise Pakistan boundary ──────────────────────────────────────────
// GADM 4.1 level-0 polygon (Backend/data/pakistan-boundary.json, 144
// polygons, ~8,900 points, no holes), loaded once at startup. It is the
// only thing that can tell a cross-border town from a genuine suburb at
// the same distance: Amritsar is ~50 km from Lahore and Kasur ~46 km, so
// no distance cap can separate them — only the border line can. If the
// file cannot be read, resolution falls back to the old bounding
// rectangle (never crashes, but cross-border points near Lahore would
// resolve again), and the fallback is logged loudly.
let pakistanPolygons = [];

function loadPakistanBoundary() {
  try {
    const raw = fs.readFileSync(path.join(DATA_DIR, 'pakistan-boundary.json'), 'utf8');
    const parsed = JSON.parse(raw);
    const coords = parsed.coordinates || [];
    pakistanPolygons = coords.map((polygon) => polygon[0]).filter(Boolean);
    if (!pakistanPolygons.length) throw new Error('no polygons in pakistan-boundary.json');
  } catch (err) {
    console.warn(
      'pakistan-boundary.json loading warning (falling back to bounding rectangle):',
      err.message
    );
    pakistanPolygons = [];
  }
}

loadPakistanBoundary();

export function normalizeCityName(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s+(District|Tehsil|Taluka|Sub-Division)$/i, '')
    .trim();
  if (!cleaned) return null;
  return cleaned
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Standard ray-casting point-in-polygon helper. Point is [lng, lat].
 */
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

/**
 * Known seed/reference city definitions (name, slug, center, bbox, timezone).
 */
export function getCities() {
  return cityDefs.map((c) => ({
    name: c.name,
    slug: c.slug,
    center: c.center,
    bbox: c.bbox,
    timezone: c.timezone,
  }));
}

export const PAKISTAN_BOUNDS = {
  minLat: 23.0,
  maxLat: 37.5,
  minLng: 60.5,
  maxLng: 78.0,
};

/**
 * True when (lat, lng) sits inside Pakistan's real boundary.
 *
 * The bounding rectangle is only a cheap pre-filter: a point far outside
 * it is rejected without running the polygon test. The decision itself
 * is the GADM polygon via isPointInPolygon — the rectangle alone used to
 * accept Amritsar (India, 31.63°N 74.87°E) because it sits inside the
 * rectangle, and the nearest-centre fallback then assigned it to Lahore.
 * Border towns sitting exactly on the line (e.g. Chaman) can flip either
 * way at any resolution; the polygon settles the clear cases.
 */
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
  if (!pakistanPolygons.length) return true;
  return pakistanPolygons.some((ring) => isPointInPolygon([lngNum, latNum], ring));
}

/**
 * Nearest-city fallback cap (haversine km) for resolveCity().
 *
 * The fallback exists for points inside Pakistan but outside every
 * canonical city bbox (smaller towns, suburbs, rural areas). Without a
 * cap it assigns ANY in-rectangle point to the nearest centre however
 * far away — Zahedan (Iran) resolved to Quetta, ~597 km away. The cap
 * is anchored to the code's own geometry in cities.json: the farthest a
 * point can sit from its city centre while still inside that city's
 * bbox is Karachi's bbox corner, ~116 km. A 120 km cap therefore keeps
 * the fallback generous for every real metro orbit (a suburb just
 * outside a bbox, e.g. Kasur ~45 km from Lahore) while rejecting
 * points hundreds of kilometres from any canonical city. The cap alone
 * cannot tell a cross-border point 50 km from Lahore (Amritsar) from a
 * genuine Lahore suburb at the same distance — that is the precise
 * Pakistan boundary polygon's job (isLocationInPakistan, above), and
 * the cap remains as the second guard behind it.
 */
export const NEAREST_CITY_MAX_KM = 120;

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371.0088;
  const p1 = (lat1 * Math.PI) / 180;
  const p2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(p1) * Math.cos(p2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

/**
 * Canonical-city aliases, recovered verbatim from commit 94905a5
 * ("fix(hotspots & geo): resolve Kotri/Jamshoro city queries gracefully"),
 * which 585807f dropped. These are known alternate names / suburbs of a
 * canonical city, not distinct towns: Jamshoro and Kotri sit inside
 * Hyderabad's metro area (Jamshoro is ~12 km from Hyderabad centre, and
 * inside its bbox), so they fold into Hyderabad for resolution and
 * lookup — a Jamshoro user gets Hyderabad's hotspots and advisory
 * instead of an empty answer. Genuine non-canonical towns (e.g. Sukkur,
 * ~261 km from Hyderabad) are NOT aliases and keep their own name.
 */
export const CITY_ALIASES = {
  kotri: 'Hyderabad',
  jamshoro: 'Hyderabad',
  pindi: 'Rawalpindi',
  isb: 'Islamabad',
  lhr: 'Lahore',
  khi: 'Karachi',
  fsd: 'Faisalabad',
  fbd: 'Faisalabad',
};

export function resolveCityAlias(name) {
  if (!name || typeof name !== 'string') return null;
  const key = name.trim().toLowerCase();
  return Object.hasOwn(CITY_ALIASES, key) ? CITY_ALIASES[key] : null;
}

/**
 * Synchronous fallback resolution using cities.json bounding boxes / centers
 * when reverse geocoding is skipped or unavailable.
 */
export function resolveCity(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (Number.isNaN(latNum) || Number.isNaN(lngNum)) return null;
  if (!isLocationInPakistan(latNum, lngNum)) return null;

  let best = null;
  for (const city of cityDefs) {
    const b = city.bbox;
    if (
      b &&
      lngNum >= b.minLng &&
      lngNum <= b.maxLng &&
      latNum >= b.minLat &&
      latNum <= b.maxLat
    ) {
      const dLat = latNum - (city.center?.lat ?? 0);
      const dLng = lngNum - (city.center?.lng ?? 0);
      const distSq = dLat * dLat + dLng * dLng;
      if (!best || distSq < best.distSq) best = { name: city.name, distSq };
    }
  }

  if (best) return best.name;

  // Outside every bbox: nearest centre, but only within the cap — a point
  // hundreds of kilometres from any canonical city is not that city.
  let nearest = null;
  for (const city of cityDefs) {
    const distKm = haversineKm(
      latNum,
      lngNum,
      city.center?.lat ?? 0,
      city.center?.lng ?? 0
    );
    if (distKm <= NEAREST_CITY_MAX_KM && (!nearest || distKm < nearest.distKm)) {
      nearest = { name: city.name, distKm };
    }
  }

  return nearest ? nearest.name : null;
}

/**
 * The canonical city whose bounding box contains the coordinates, or
 * null when the point is outside every known city box. Unlike
 * resolveCity() this never falls back to the nearest centre: containment
 * is the only thing a client-supplied city can be checked against.
 */
function canonicalCityContaining(lat, lng) {
  for (const city of cityDefs) {
    const b = city.bbox;
    if (
      b &&
      lng >= b.minLng &&
      lng <= b.maxLng &&
      lat >= b.minLat &&
      lat <= b.maxLat
    ) {
      return city.name;
    }
  }
  return null;
}

// ─── Reverse-geocode cache ──────────────────────────────────────────────
// Nominatim is a shared public service (1 req/s); every report submission
// must not cost a fresh call for coordinates we just resolved. Names are
// stable, so they cache for 15 minutes; a null (no Pakistani place, or a
// failed call) caches for only 60 seconds so an outage does not poison
// later submissions.
const GEOCODE_NAME_TTL_MS = 15 * 60 * 1000;
const GEOCODE_NULL_TTL_MS = 60 * 1000;
const _geocodeCache = new Map();

export function clearReverseGeocodeCache() {
  _geocodeCache.clear();
}

function _geocodeCacheKey(lat, lng) {
  return `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
}

async function reverseGeocodeCity(lat, lng) {
  if (process.env.NODE_ENV === 'test') return null;
  const key = _geocodeCacheKey(lat, lng);
  const cached = _geocodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) _geocodeCache.delete(key);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&accept-language=en&countrycodes=pk`,
      {
        headers: { 'User-Agent': 'ThermaX-Backend/1.0' },
        signal: controller.signal,
      }
    );
    if (!res.ok) {
      _geocodeCache.set(key, { value: null, expiresAt: Date.now() + GEOCODE_NULL_TTL_MS });
      return null;
    }
    const data = await res.json();
    const addr = data?.address || {};
    const candidate =
      addr.city ||
      addr.town ||
      addr.municipality ||
      addr.village ||
      addr.county ||
      addr.state_district ||
      null;
    const name = normalizeCityName(candidate);
    _geocodeCache.set(key, {
      value: name,
      expiresAt: Date.now() + (name ? GEOCODE_NAME_TTL_MS : GEOCODE_NULL_TTL_MS),
    });
    return name;
  } catch {
    _geocodeCache.set(key, { value: null, expiresAt: Date.now() + GEOCODE_NULL_TTL_MS });
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Async Pakistan-wide city resolution.
 *
 * The server resolves the city; the client-supplied city is only a hint
 * and is accepted only when it agrees with the server-side resolution
 * for these coordinates:
 *   1. it matches the server-resolved city (Nominatim, else the
 *      cities.json fallback), or
 *   2. it names a canonical city whose bounding box contains the
 *      coordinates, or
 *   3. it names a genuine non-seeded town (not a canonical city) whose
 *      coordinates are outside every canonical bbox, and the server
 *      has no contradicting answer: either Nominatim returned the
 *      same name, or geocoding is unavailable in this environment
 *      (the test suite bypasses Nominatim). When Nominatim was
 *      consulted and stayed silent, the client name is not trusted.
 * Anything else falls back to the server-side resolution, so Karachi
 * coordinates with city "Lahore" resolve to Karachi, and cross-border
 * coordinates never resolve to a non-Pakistani city.
 *
 * Known aliases (CITY_ALIASES: Jamshoro/Kotri → Hyderabad, etc.) are
 * folded to their canonical city before any comparison, on both the
 * geocoded name and the client hint — an alias is never treated as a
 * distinct town, so a Jamshoro report resolves to Hyderabad.
 */
export async function resolveCityAsync(lat, lng, clientCity = null) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!isLocationInPakistan(latNum, lngNum)) return null;

  const normalizedClient =
    resolveCityAlias(normalizeCityName(clientCity)) || normalizeCityName(clientCity);

  // Server-side resolution first: Nominatim (Pakistan only), then the
  // cities.json fallback. The geocoded name is alias-folded too, so a
  // Nominatim answer of "Jamshoro" resolves to Hyderabad.
  const geocodingAvailable = process.env.NODE_ENV !== 'test';
  const geocoded = geocodingAvailable ? await reverseGeocodeCity(latNum, lngNum) : null;
  const foldedGeocoded = geocoded ? resolveCityAlias(geocoded) || geocoded : null;
  const serverCity = foldedGeocoded || resolveCity(latNum, lngNum);

  if (!normalizedClient) return serverCity;

  const sameName = (a, b) =>
    a && b && String(a).toLowerCase() === String(b).toLowerCase();

  // 1. Client agrees with the server resolution.
  if (sameName(normalizedClient, serverCity)) return normalizedClient;

  // 2. Client names a canonical city and the coordinates are inside it.
  const containing = canonicalCityContaining(latNum, lngNum);
  if (containing && sameName(normalizedClient, containing)) return normalizedClient;

  // 3. Genuine non-seeded town outside every canonical bbox.
  const isCanonical = cityDefs.some((c) => sameName(c.name, normalizedClient));
  if (
    !containing &&
    !isCanonical &&
    (!geocodingAvailable || (geocoded && sameName(normalizedClient, geocoded)))
  ) {
    return normalizedClient;
  }

  return serverCity;
}

export function resolveDistrictAndCity(lat, lng) {
  const city = resolveCity(lat, lng);
  if (!city) {
    return { district: null, areaName: null, city: null, outsideKnownBoundaries: true };
  }
  return { district: null, areaName: city, city, outsideKnownBoundaries: false };
}

export async function resolveDistrictAndCityAsync(lat, lng, clientCity = null) {
  const city = await resolveCityAsync(lat, lng, clientCity);
  if (!city) {
    return { district: null, areaName: null, city: null, outsideKnownBoundaries: true };
  }
  return { district: null, areaName: city, city, outsideKnownBoundaries: false };
}

export default {
  getCities,
  isLocationInPakistan,
  normalizeCityName,
  resolveCity,
  resolveCityAsync,
  resolveDistrictAndCity,
  resolveDistrictAndCityAsync,
  isPointInPolygon,
  clearReverseGeocodeCache,
  CITY_ALIASES,
  resolveCityAlias,
  haversineKm,
  NEAREST_CITY_MAX_KM,
};
