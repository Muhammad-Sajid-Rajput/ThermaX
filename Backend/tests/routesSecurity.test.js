import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app.js';
import { User, ROLES } from '../models/User.js';
import { Report } from '../models/Report.js';
import { generateAccessToken } from '../utils/jwt.js';

async function makeUser(role, tag) {
  const user = await User.create({
    name: tag,
    email: `${tag}@routesec.test`,
    password: 'Str0ng!Passw0rd',
    role,
    isEmailVerified: true,
  });
  return { user, token: generateAccessToken(user._id, user.role) };
}

describe('route security hardening', () => {
  it('does not serve uploads publicly', async () => {
    const res = await request(app).get('/uploads/exports/anything.html');
    expect(res.status).toBe(404);
  });

  it('CORS trusts exact configured origins, not any vercel.app deployment', async () => {
    const evil = await request(app)
      .get('/api/health')
      .set('Origin', 'https://attacker-site.vercel.app');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
    const configured = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    expect(configured.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });

  it('public reports are verified-only, coarse and without description', async () => {
    const citizen = await makeUser(ROLES.USER, 'pubsec');
    await Report.create({
      user: citizen.user._id, latitude: 24.8607, longitude: 67.0011,
      severityLevel: 4, city: 'Karachi', status: 'pending',
      description: 'pending secret text',
    });
    await Report.create({
      user: citizen.user._id, latitude: 24.8607, longitude: 67.0011,
      severityLevel: 4, city: 'Karachi', status: 'verified',
      description: 'verified secret text',
    });
    const res = await request(app).get('/api/v1/reports');
    expect(res.status).toBe(200);
    expect(res.body.reports).toHaveLength(1);
    expect(res.body.reports[0].status).toBe('verified');
    expect(res.body.reports[0].description).toBeUndefined();
    expect(res.body.reports[0].location).toEqual({ lat: 24.86, lng: 67 });
    expect(JSON.stringify(res.body)).not.toContain('secret text');

    const pending = await request(app).get('/api/v1/reports?status=pending');
    expect(pending.status).toBe(400);
    const confused = await request(app).get('/api/v1/reports?status[$ne]=verified');
    expect(confused.status).toBe(400);
  });

  it('caps description length and rejects prototype-pollution fields on submit', async () => {
    const citizen = await makeUser(ROLES.USER, 'submitsec');
    const tooLong = await request(app)
      .post('/api/v1/report')
      .set('Authorization', `Bearer ${citizen.token}`)
      .send({ location: { lat: 24.86, lng: 67.0 }, severity: 3, description: 'x'.repeat(1001) });
    expect(tooLong.status).toBe(400);

    const polluted = await request(app)
      .post('/api/v1/report')
      .set('Authorization', `Bearer ${citizen.token}`)
      .set('Content-Type', 'application/json')
      .send('{"location":{"lat":24.86,"lng":67.0},"severity":3,"__proto__":{"polluted":true}}');
    expect(polluted.status).toBe(400);
    expect({}.polluted).toBeUndefined();
  });

  it('rejects passwords over 128 characters at signup', async () => {
    const res = await request(app)
      .post('/api/v1/auth/signup')
      .set('X-Forwarded-For', '203.0.113.99')
      .send({
        name: 'Long Pass',
        email: 'longpass@routesec.test',
        password: `Aa1!${'x'.repeat(140)}`,
      });
    expect(res.status).toBe(400);
  });

  it('geocode caps query length and rejects object queries', async () => {
    const long = await request(app).get(`/api/v1/geocode/search?q=${'a'.repeat(101)}`);
    expect(long.status).toBe(400);
    const object = await request(app).get('/api/v1/geocode/search?q[$ne]=x');
    expect(object.status).toBe(400);
  });

  it('weather save=true requires authentication', async () => {
    const res = await request(app).get('/api/v1/weather/current?lat=24.86&lng=67.0&save=true');
    expect(res.status).toBe(401);
  });

  it('role update rejects non-string role instead of crashing', async () => {
    const admin = await makeUser(ROLES.ADMIN, 'roleadmin');
    const citizen = await makeUser(ROLES.USER, 'rolecitizen');
    const res = await request(app)
      .put(`/api/v1/users/${citizen.user._id}/role`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ role: { $ne: 'user' } });
    expect(res.status).toBe(400);
  });

  it('my-reports honors a capped limit', async () => {
    const citizen = await makeUser(ROLES.USER, 'pagsec');
    for (let i = 0; i < 3; i += 1) {
      await Report.create({
        user: citizen.user._id, latitude: 24.86, longitude: 67.0,
        severityLevel: 3, city: 'Karachi', status: 'pending',
      });
    }
    const res = await request(app)
      .get('/api/v1/reports/my-reports?limit=2')
      .set('Authorization', `Bearer ${citizen.token}`);
    expect(res.status).toBe(200);
    expect(res.body.reports).toHaveLength(2);
  });

  it('export references are unguessable random values', async () => {
    const admin = await makeUser(ROLES.ADMIN, 'expsec');
    const res = await request(app)
      .post('/api/v1/exports/generate')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ city: 'Karachi' });
    expect(res.status).toBe(201);
    expect(res.body.export.reportRef).toMatch(/^EXP-[0-9A-F]{18}$/);
    expect(res.body.downloadUrl).toMatch(/EXP-[0-9A-F]{18}_karachi\.html$/);
  });
});
