import express from 'express';
import { geocodeLimiter } from '../middleware/rateLimiters.js';

const router = express.Router();
router.use(geocodeLimiter);

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_CACHE_ENTRIES = 1000;
const NOMINATIM_USER_AGENT = 'ThermaX-Backend/1.0 (https://therma-x.vercel.app)';

const cache = new Map();
const inFlight = new Map();

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function fetchNominatimJson(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': NOMINATIM_USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function cachedNominatim(key, url, timeoutMs) {
  const cached = getCached(key);
  if (cached !== null) return cached;

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const promise = (async () => {
    const data = await fetchNominatimJson(url, timeoutMs);
    if (data !== null) {
      setCached(key, data);
    }
    return data;
  })().finally(() => {
    inFlight.delete(key);
  });

  inFlight.set(key, promise);
  return promise;
}

/**
 * GET /api/geocode/reverse?lat=...&lon=...&zoom=14
 * Server-side Nominatim reverse-geocoding proxy with caching and User-Agent.
 */
router.get('/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon ?? req.query.lng);
  const rawZoom = Number(req.query.zoom);
  const zoom = Number.isInteger(rawZoom) && rawZoom >= 3 && rawZoom <= 18 ? rawZoom : 14;

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Valid lat and lon query parameters are required.' });
  }

  const key = `rev:${lat.toFixed(3)},${lon.toFixed(3)},${zoom}`;
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=${zoom}&accept-language=en`;

  const data = await cachedNominatim(key, url, 4500);
  if (!data) {
    return res.status(200).json({ address: null, display_name: null, name: null, unavailable: true });
  }

  return res.json({
    address: data.address || null,
    display_name: data.display_name || null,
    name: data.name || null,
  });
});

/**
 * GET /api/geocode/search?q=...&limit=6
 * Server-side Nominatim forward-geocoding proxy scoped to Pakistan (countrycodes=pk).
 */
router.get('/search', async (req, res) => {
  if (req.query.q !== undefined && typeof req.query.q !== 'string') {
    return res.status(400).json({ error: 'q must be a string' });
  }
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length > 100) {
    return res.status(400).json({ error: 'q must be at most 100 characters' });
  }
  if (q.length < 2) {
    return res.json([]);
  }

  const rawLimit = Number(req.query.limit);
  const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= 10 ? rawLimit : 6;

  const key = `search:${q.toLowerCase()}:${limit}`;
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    q
  )}&countrycodes=pk&format=json&addressdetails=1&limit=${limit}&accept-language=en`;

  const data = await cachedNominatim(key, url, 5000);
  if (!Array.isArray(data)) {
    return res.json([]);
  }

  return res.json(data);
});

export function _clearGeocodeCache() {
  cache.clear();
  inFlight.clear();
}

export default router;
