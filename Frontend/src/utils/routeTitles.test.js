import { describe, it, expect } from 'vitest';
import {
  ADMIN_DESTINATIONS,
  getRouteTitle,
  isNavItemActive,
} from './routeTitles.js';

describe('route titles', () => {
  it('names ThermaX on every known route', () => {
    expect(getRouteTitle('/dashboard')).toBe('Dashboard | ThermaX');
    expect(getRouteTitle('/report')).toBe('Submit Report | ThermaX');
    expect(getRouteTitle('/my-reports')).toBe('My Reports | ThermaX');
    expect(getRouteTitle('/admin/insights')).toBe('Area Insights | ThermaX');
    expect(getRouteTitle('/')).toContain('ThermaX');
  });

  it('tolerates a trailing slash and titles unknown routes as not found', () => {
    expect(getRouteTitle('/dashboard/')).toBe('Dashboard | ThermaX');
    expect(getRouteTitle('/no-such-page')).toBe('Page Not Found | ThermaX');
    expect(getRouteTitle('/admin/nope')).toBe('Page Not Found | ThermaX');
  });

  it('keeps one admin name per destination', () => {
    const names = ADMIN_DESTINATIONS.map((d) => d.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain('Heatmap & Hotspots');
  });
});

describe('nav active state', () => {
  const items = ['/dashboard', '/reports', '/my-reports', '/report', '/admin', '/admin/insights'];
  const activeOn = (pathname) =>
    items.filter((href) => isNavItemActive(pathname, href));

  it('lights exactly one item on /my-reports and /report', () => {
    expect(activeOn('/my-reports')).toEqual(['/my-reports']);
    expect(activeOn('/report')).toEqual(['/report']);
    expect(activeOn('/reports')).toEqual(['/reports']);
    expect(activeOn('/dashboard')).toEqual(['/dashboard']);
    expect(activeOn('/admin/insights')).toEqual(['/admin/insights']);
    expect(activeOn('/admin')).toEqual(['/admin']);
  });

  it('keeps a section lit on its nested route only', () => {
    expect(activeOn('/report/status')).toEqual(['/report']);
    expect(activeOn('/profile')).toEqual([]);
  });
});
