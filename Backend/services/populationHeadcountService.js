/**
 * GeoNames headcount lookup for Pakistani cities and provinces (ADM1).
 *
 * Strictly honest: requires GEONAMES_USERNAME (free account at geonames.org
 * with "Free Web Services" enabled). Returns null whenever the username is
 * unset, the API fails, or no matching place with a positive population exists —
 * never fabricates counts.
 */

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 3500;
const cache = new Map();

function normalizeName(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (Date.now() - entry.storedAt > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCached(key, value) {
  cache.set(key, { value, storedAt: Date.now() });
}

export function clearPopulationHeadcountCache() {
  cache.clear();
}

async function fetchJson(url, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.status?.message) return null;
    return data;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const PROVINCE_ALIASES = {
  'azad kashmir': ['azad kashmir', 'azad jammu and kashmir'],
  'gilgit baltistan': ['gilgit baltistan', 'gilgit-baltistan', 'northern areas'],
  'islamabad capital territory': ['islamabad', 'islamabad capital territory'],
  'khyber pakhtunkhwa': ['khyber pakhtunkhwa', 'north-west frontier'],
  balochistan: ['balochistan', 'baluchistan'],
  punjab: ['punjab'],
  sindh: ['sindh'],
};

async function fetchProvincePopulation(provinceName, username, fetchImpl = fetch) {
  const normTarget = normalizeName(provinceName);
  if (!normTarget) return null;

  const listCacheKey = `adm1:${username}`;
  let list = getCached(listCacheKey);
  if (list === undefined) {
    const url = `https://secure.geonames.org/searchJSON?country=PK&featureCode=ADM1&maxRows=20&username=${encodeURIComponent(username)}`;
    const data = await fetchJson(url, fetchImpl);
    list = Array.isArray(data?.geonames) ? data.geonames : null;
    if (list) setCached(listCacheKey, list);
  }
  if (!Array.isArray(list)) return null;

  const candidates = PROVINCE_ALIASES[normTarget] || [normTarget];
  const match = list.find((item) => {
    const n = normalizeName(item?.name || item?.toponymName);
    return candidates.some((alias) => n.includes(alias) || alias.includes(n));
  });
  const pop = Number(match?.population);
  if (!Number.isFinite(pop) || pop <= 0) return null;

  return {
    count: pop,
    name: match.name || provinceName,
    source: 'GeoNames',
  };
}

async function fetchCityPopulation(cityName, username, fetchImpl = fetch) {
  const clean = String(cityName || '').trim();
  if (!clean) return null;

  const cacheKey = `city:${clean.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached !== undefined) return cached;

  const exactUrl = `https://secure.geonames.org/searchJSON?country=PK&name_equals=${encodeURIComponent(clean)}&featureClass=P&orderby=population&maxRows=5&username=${encodeURIComponent(username)}`;
  let data = await fetchJson(exactUrl, fetchImpl);
  let rows = Array.isArray(data?.geonames) ? data.geonames : [];

  if (rows.length === 0 || !(Number(rows[0]?.population) > 0)) {
    const fuzzyUrl = `https://secure.geonames.org/searchJSON?country=PK&q=${encodeURIComponent(clean)}&featureClass=P&orderby=population&maxRows=5&username=${encodeURIComponent(username)}`;
    data = await fetchJson(fuzzyUrl, fetchImpl);
    rows = Array.isArray(data?.geonames) ? data.geonames : [];
  }

  const best = rows.find((r) => Number(r?.population) > 0);
  if (!best) {
    setCached(cacheKey, null);
    return null;
  }

  const result = {
    count: Number(best.population),
    name: best.name || clean,
    source: 'GeoNames',
  };
  setCached(cacheKey, result);
  return result;
}

/**
 * Resolve total population headcount for a Pakistani city or province.
 * Disabled in NODE_ENV === 'test' unless a custom fetchImpl is injected.
 */
export async function fetchAreaPopulation(
  { city, provinceName, isProvinceQuery } = {},
  options = {}
) {
  const fetchImpl = options.fetchImpl;
  if (process.env.NODE_ENV === 'test' && !fetchImpl) {
    return null;
  }
  const username = (options.username ?? process.env.GEONAMES_USERNAME ?? '').trim();
  if (!username) {
    return null;
  }

  if (isProvinceQuery && provinceName) {
    return fetchProvincePopulation(provinceName, username, fetchImpl);
  }
  if (city) {
    return fetchCityPopulation(city, username, fetchImpl);
  }
  return null;
}

export default { fetchAreaPopulation, clearPopulationHeadcountCache };
