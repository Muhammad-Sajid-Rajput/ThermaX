import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { _clearGeocodeCache } from '../routes/geocode.js';

describe('geocode proxy routes', () => {
  beforeEach(() => {
    _clearGeocodeCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates lat/lon on /api/geocode/reverse', async () => {
    const res = await request(app).get('/api/geocode/reverse?lat=abc&lon=68.25');
    expect(res.status).toBe(400);
  });

  it('proxies and caches /api/geocode/reverse responses with User-Agent', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        address: { city: 'Jamshoro', suburb: 'Sindh University' },
        display_name: 'Sindh University, Jamshoro, Sindh, Pakistan',
        name: 'Sindh University',
      }),
    });

    const res1 = await request(app).get(
      '/api/geocode/reverse?lat=25.4064&lon=68.2554&zoom=14'
    );
    expect(res1.status).toBe(200);
    expect(res1.body.address.city).toBe('Jamshoro');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1].headers['User-Agent']).toContain('ThermaX-Backend');

    // Nearby coordinate within 3 decimal places hits cache
    const res2 = await request(app).get(
      '/api/geocode/reverse?lat=25.4061&lon=68.2551&zoom=14'
    );
    expect(res2.status).toBe(200);
    expect(res2.body.address.city).toBe('Jamshoro');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('returns graceful unavailable payload when Nominatim fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: false, status: 629 });

    const res = await request(app).get(
      '/api/geocode/reverse?lat=25.4064&lon=68.2554&zoom=10'
    );
    expect(res.status).toBe(200);
    expect(res.body.address).toBeNull();
    expect(res.body.unavailable).toBe(true);
  });

  it('proxies and caches /api/geocode/search responses', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => [
        {
          place_id: 1,
          name: 'Jamshoro',
          display_name: 'Jamshoro, Sindh, Pakistan',
          lat: '25.43',
          lon: '68.28',
          address: { city: 'Jamshoro', state: 'Sindh' },
        },
      ],
    });

    const res1 = await request(app).get('/api/geocode/search?q=Jamshoro');
    expect(res1.status).toBe(200);
    expect(res1.body).toHaveLength(1);
    expect(res1.body[0].name).toBe('Jamshoro');

    const res2 = await request(app).get('/api/geocode/search?q=jamshoro');
    expect(res2.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
