import { describe, it, expect, beforeEach } from 'vitest';
import {
  fetchAreaPopulation,
  clearPopulationHeadcountCache,
} from '../services/populationHeadcountService.js';

describe('populationHeadcountService (GeoNames)', () => {
  beforeEach(() => {
    clearPopulationHeadcountCache();
  });

  it('returns null honestly when GEONAMES_USERNAME is unset', async () => {
    const res = await fetchAreaPopulation({ city: 'Jamshoro' }, { username: '' });
    expect(res).toBeNull();
  });

  it('resolves city population via GeoNames searchJSON', async () => {
    const mockFetch = async (url) => {
      expect(url).toContain('name_equals=Jamshoro');
      expect(url).toContain('username=demo_user');
      return {
        ok: true,
        json: async () => ({
          geonames: [{ name: 'Jamshoro', population: 150000 }],
        }),
      };
    };

    const res = await fetchAreaPopulation(
      { city: 'Jamshoro' },
      { username: 'demo_user', fetchImpl: mockFetch }
    );
    expect(res).toEqual({ count: 150000, name: 'Jamshoro', source: 'GeoNames' });
  });

  it('resolves province ADM1 population via GeoNames', async () => {
    const mockFetch = async (url) => {
      expect(url).toContain('featureCode=ADM1');
      return {
        ok: true,
        json: async () => ({
          geonames: [
            { name: 'Sindh', population: 47886051 },
            { name: 'Punjab', population: 110012442 },
          ],
        }),
      };
    };

    const res = await fetchAreaPopulation(
      { provinceName: 'Sindh', isProvinceQuery: true },
      { username: 'demo_user', fetchImpl: mockFetch }
    );
    expect(res).toEqual({ count: 47886051, name: 'Sindh', source: 'GeoNames' });
  });
});
