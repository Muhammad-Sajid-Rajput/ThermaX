// Canonical server-side Pakistan boundary & city resolution.
//
// Accepts any coordinate inside Pakistan (23.0–37.5°N, 60.5–78.0°E),
// resolving the actual city/town name via client-supplied city or OpenStreetMap
// reverse geocoding, with cities.json bboxes/centers as an offline/test fallback.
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

export function isLocationInPakistan(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
  return (
    latNum >= PAKISTAN_BOUNDS.minLat &&
    latNum <= PAKISTAN_BOUNDS.maxLat &&
    lngNum >= PAKISTAN_BOUNDS.minLng &&
    lngNum <= PAKISTAN_BOUNDS.maxLng
  );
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

  if (!best) {
    for (const city of cityDefs) {
      const dLat = latNum - (city.center?.lat ?? 0);
      const dLng = lngNum - (city.center?.lng ?? 0);
      const distSq = dLat * dLat + dLng * dLng;
      if (!best || distSq < best.distSq) best = { name: city.name, distSq };
    }
  }

  return best ? best.name : null;
}

async function reverseGeocodeCity(lat, lng) {
  if (process.env.NODE_ENV === 'test') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&accept-language=en`,
      {
        headers: { 'User-Agent': 'ThermaX-Backend/1.0' },
        signal: controller.signal,
      }
    );
    if (!res.ok) return null;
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
    return normalizeCityName(candidate);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Async Pakistan-wide city resolution.
 * Preserves the real city/town (e.g. Jamshoro, Kotri, Sukkur, Swat) via clientCity
 * or Nominatim reverse geocoding, falling back to resolveCity() only offline.
 */
export async function resolveCityAsync(lat, lng, clientCity = null) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!isLocationInPakistan(latNum, lngNum)) return null;

  const normalizedClient = normalizeCityName(clientCity);
  if (normalizedClient) return normalizedClient;

  const geocoded = await reverseGeocodeCity(latNum, lngNum);
  if (geocoded) return geocoded;

  return resolveCity(latNum, lngNum);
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
};
