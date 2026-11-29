import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  resolveCityAsync,
  clearReverseGeocodeCache,
} from '../services/boundaryService.js';

// Server-side city resolution: the client-supplied city is only a hint and
// must agree with the server-side resolution for the coordinates. The
// reverse-geocode path is stubbed here so no live Nominatim call is made.

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;

beforeEach(() => {
  clearReverseGeocodeCache();
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  clearReverseGeocodeCache();
  process.env.NODE_ENV = ORIGINAL_NODE_ENV;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('resolveCityAsync — client city is a hint, never the answer', () => {
  it('does not trust a client city that contradicts the coordinates', async () => {
    // Karachi coordinates labelled Lahore must resolve to Karachi.
    expect(await resolveCityAsync(24.86, 67.0, 'Lahore')).toBe('Karachi');
    expect(await resolveCityAsync(24.86, 67.0, 'Atlantis')).toBe('Karachi');
  });

  it('preserves a genuine non-seeded town outside every canonical bbox', async () => {
    // Sukkur is not one of the 14 canonical cities and its coordinates sit
    // outside every canonical bbox, so the client name stands.
    expect(await resolveCityAsync(27.7052, 68.8574, 'Sukkur')).toBe('Sukkur');
  });

  it('never resolves cross-border coordinates to a non-Pakistani city', async () => {
    // Amritsar (India) and Zahedan (Iran) sit inside the crude Pakistan
    // rectangle, so the rectangle alone cannot reject them — the
    // resolution must still land on a canonical Pakistani city.
    expect(await resolveCityAsync(31.63, 74.87)).toBe('Lahore');
    expect(await resolveCityAsync(29.49, 60.86)).toBe('Quetta');
  });

  it('resolves coordinates inside a canonical city without a client city', async () => {
    expect(await resolveCityAsync(24.86, 67.0)).toBe('Karachi');
    expect(await resolveCityAsync(31.52, 74.35)).toBe('Lahore');
  });

  it('returns null outside Pakistan', async () => {
    expect(await resolveCityAsync(0.5, 0.5)).toBeNull();
    expect(await resolveCityAsync(40.7, -74.0)).toBeNull();
  });
});

describe('resolveCityAsync — Nominatim (countrycodes=pk) and caching', () => {
  function stubNominatim(cityName) {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ address: { city: cityName } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('asks Nominatim with countrycodes=pk and caches the result', async () => {
    process.env.NODE_ENV = 'development';
    const fetchMock = stubNominatim('Sukkur');

    expect(await resolveCityAsync(27.7052, 68.8574, 'Sukkur')).toBe('Sukkur');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('countrycodes=pk');

    // Same coordinates again: served from the cache, no second call.
    expect(await resolveCityAsync(27.7052, 68.8574, 'Sukkur')).toBe('Sukkur');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearReverseGeocodeCache();
    expect(await resolveCityAsync(27.7052, 68.8574, 'Sukkur')).toBe('Sukkur');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not trust a cross-border client name when Nominatim stays silent', async () => {
    // Production path: Nominatim was consulted with countrycodes=pk and
    // returned no Pakistani place for Amritsar coordinates, so the client
    // name "Amritsar" is rejected and the server fallback wins.
    process.env.NODE_ENV = 'development';
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ address: {} }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await resolveCityAsync(31.63, 74.87, 'Amritsar')).toBe('Lahore');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
