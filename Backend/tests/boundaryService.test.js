import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  resolveCity,
  resolveCityAsync,
  isLocationInPakistan,
  getCities,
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
    // Amritsar (India) sits ~50 km from Lahore, inside the old crude
    // Pakistan rectangle, so it used to land on the nearest canonical
    // city. The precise GADM boundary polygon now rejects it (null)
    // before any fallback runs. Zahedan (Iran) is ~597 km from the
    // nearest centre (Quetta), beyond the 120 km fallback cap, so it
    // is rejected too. Either way no non-Pakistani city is ever returned.
    expect(await resolveCityAsync(31.63, 74.87)).toBeNull();
    expect(resolveCity(31.63, 74.87)).toBeNull();
    expect(await resolveCityAsync(29.49, 60.86)).toBeNull();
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

describe('resolveCity — nearest-city fallback has a 120 km distance cap', () => {
  it('rejects points hundreds of kilometres from any canonical city', async () => {
    // Deep Balochistan desert, ~379 km from Quetta: no city, not a guess.
    expect(resolveCity(28.0, 64.0)).toBeNull();
    expect(await resolveCityAsync(28.0, 64.0)).toBeNull();
  });

  it('still resolves a town just outside a bbox within the cap', async () => {
    // Kasur sits ~45 km from Lahore centre, outside Lahore's bbox.
    expect(resolveCity(31.12, 74.45)).toBe('Lahore');
    expect(await resolveCityAsync(31.12, 74.45)).toBe('Lahore');
  });

  it('rejects a far point even when the client names a city for it', async () => {
    // A client claim cannot rescue coordinates ~597 km from any city.
    expect(await resolveCityAsync(29.49, 60.86, 'Quetta')).toBeNull();
  });
});

describe('resolveCityAsync — canonical-city aliases fold to their city', () => {
  it('folds Jamshoro and Kotri to Hyderabad', async () => {
    // Jamshoro coordinates sit inside Hyderabad's bbox; with the alias as
    // the client city, and with no client city at all, the answer is
    // Hyderabad either way.
    expect(await resolveCityAsync(25.44, 68.26, 'Jamshoro')).toBe('Hyderabad');
    expect(await resolveCityAsync(25.44, 68.26, 'Kotri')).toBe('Hyderabad');
    expect(await resolveCityAsync(25.44, 68.26)).toBe('Hyderabad');
  });

  it('folds an alias client name outside every canonical bbox', async () => {
    // (25.9, 68.5) is just outside Hyderabad's bbox. Without folding, the
    // genuine-town rule preserves the client name "Jamshoro"; with folding
    // it resolves to Hyderabad.
    expect(await resolveCityAsync(25.9, 68.5, 'Jamshoro')).toBe('Hyderabad');
  });

  it('folds the geocoded alias name, not just the client hint', async () => {
    // Production path: Nominatim returns "Jamshoro" for the coordinates;
    // the server-side answer must still be Hyderabad.
    process.env.NODE_ENV = 'development';
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ address: { city: 'Jamshoro' } }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await resolveCityAsync(25.44, 68.26)).toBe('Hyderabad');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('folds short codes (khi, pindi, isb) to their canonical city', async () => {
    expect(await resolveCityAsync(24.86, 67.0, 'khi')).toBe('Karachi');
    expect(await resolveCityAsync(33.6, 73.05, 'Pindi')).toBe('Rawalpindi');
    expect(await resolveCityAsync(33.68, 73.05, 'isb')).toBe('Islamabad');
  });

  it('does not fold genuine towns', async () => {
    expect(await resolveCityAsync(27.7052, 68.8574, 'Sukkur')).toBe('Sukkur');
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
    // Production path: the boundary polygon rejects Amritsar coordinates
    // before Nominatim is even consulted, so the client name "Amritsar"
    // is rejected and no network call is made at all.
    process.env.NODE_ENV = 'development';
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ address: {} }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    expect(await resolveCityAsync(31.63, 74.87, 'Amritsar')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(0);
  });
});

describe('isLocationInPakistan — precise GADM boundary polygon', () => {
  it('keeps every canonical city centre inside Pakistan', () => {
    for (const city of getCities()) {
      expect(isLocationInPakistan(city.center.lat, city.center.lng)).toBe(true);
    }
  });

  it('keeps genuine near-border Pakistani towns inside', () => {
    // Kasur sits ~46 km from Lahore, just west of the border: inside.
    expect(isLocationInPakistan(31.12, 74.45)).toBe(true);
    // Wagah sits on the border itself: inside per the GADM polygon.
    expect(isLocationInPakistan(31.6046, 74.5725)).toBe(true);
    // Sukkur, Gilgit and Muzaffarabad are well inside.
    expect(isLocationInPakistan(27.7052, 68.8574)).toBe(true);
    expect(isLocationInPakistan(35.9208, 74.3080)).toBe(true);
    expect(isLocationInPakistan(34.37, 73.47)).toBe(true);
  });

  it('rejects towns across the border, however close to a city', async () => {
    // All of these sit inside the old bounding rectangle; the polygon
    // is what keeps them out. Amritsar is ~50 km from Lahore, Jammu
    // ~90 km from Sialkot, Ferozepur ~70 km from Lahore.
    expect(isLocationInPakistan(31.63, 74.87)).toBe(false); // Amritsar
    expect(isLocationInPakistan(32.7266, 74.8570)).toBe(false); // Jammu
    expect(isLocationInPakistan(32.2748, 75.6524)).toBe(false); // Pathankot
    expect(isLocationInPakistan(30.9341, 74.6202)).toBe(false); // Ferozepur
    expect(isLocationInPakistan(30.9010, 75.8573)).toBe(false); // Ludhiana
    expect(isLocationInPakistan(29.49, 60.86)).toBe(false); // Zahedan
    for (const [lat, lng] of [
      [31.63, 74.87],
      [32.7266, 74.8570],
      [30.9341, 74.6202],
    ]) {
      expect(resolveCity(lat, lng)).toBeNull();
      expect(await resolveCityAsync(lat, lng)).toBeNull();
    }
  });
});
