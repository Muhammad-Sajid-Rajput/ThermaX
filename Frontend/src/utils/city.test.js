import { describe, it, expect } from 'vitest';
import { normalizeCity, highestTier, isLocationInPakistan } from './city.js';

describe('normalizeCity', () => {
  it('formats city names case-insensitively with proper title casing', () => {
    expect(normalizeCity('karachi')).toBe('Karachi');
    expect(normalizeCity('LAHORE')).toBe('Lahore');
    expect(normalizeCity('Islamabad')).toBe('Islamabad');
    expect(normalizeCity('sukkur')).toBe('Sukkur');
    expect(normalizeCity('mian channu')).toBe('Mian Channu');
  });

  it('returns null for empty or non-string input', () => {
    expect(normalizeCity(null)).toBeNull();
    expect(normalizeCity(undefined)).toBeNull();
    expect(normalizeCity('')).toBeNull();
    expect(normalizeCity('   ')).toBeNull();
  });
});

describe('highestTier', () => {
  it('picks the most severe risk tier', () => {
    const hs = [
      { id: 'a', riskTier: 'low' },
      { id: 'b', riskTier: 'high' },
      { id: 'c', riskTier: 'moderate' },
    ];
    expect(highestTier(hs).id).toBe('b');
  });

  it('returns null for empty input', () => {
    expect(highestTier([])).toBeNull();
    expect(highestTier(null)).toBeNull();
  });
});

describe('isLocationInPakistan — precise GADM boundary polygon', () => {
  it('keeps every canonical city centre inside Pakistan', () => {
    const centres = [
      { lat: 24.8607, lng: 67.0011 }, // Karachi
      { lat: 31.5204, lng: 74.3587 }, // Lahore
      { lat: 33.6844, lng: 73.0479 }, // Islamabad
      { lat: 33.6, lng: 73.05 }, // Rawalpindi
      { lat: 31.42, lng: 73.08 }, // Faisalabad
      { lat: 30.16, lng: 71.52 }, // Multan
      { lat: 32.16, lng: 74.19 }, // Gujranwala
      { lat: 32.5, lng: 74.53 }, // Sialkot
      { lat: 25.4, lng: 68.37 }, // Hyderabad
      { lat: 34.01, lng: 71.58 }, // Peshawar
      { lat: 30.18, lng: 67.0 }, // Quetta
      { lat: 29.4, lng: 71.68 }, // Bahawalpur
      { lat: 34.37, lng: 73.4711 }, // Muzaffarabad
      { lat: 35.9208, lng: 74.3144 }, // Gilgit
    ];
    for (const { lat, lng } of centres) {
      expect(isLocationInPakistan(lat, lng)).toBe(true);
    }
  });

  it('keeps genuine near-border and coastal Pakistani towns inside', () => {
    expect(isLocationInPakistan(31.12, 74.45)).toBe(true); // Kasur
    expect(isLocationInPakistan(31.6046, 74.5725)).toBe(true); // Wagah
    expect(isLocationInPakistan(25.1216, 62.3254)).toBe(true); // Gwadar
    expect(isLocationInPakistan(24.8138, 67.03)).toBe(true); // Clifton beach
    expect(isLocationInPakistan(27.7052, 68.8574)).toBe(true); // Sukkur
  });

  it('rejects towns across the border, however close to a city', () => {
    expect(isLocationInPakistan(31.63, 74.87)).toBe(false); // Amritsar
    expect(isLocationInPakistan(32.7266, 74.857)).toBe(false); // Jammu
    expect(isLocationInPakistan(30.9341, 74.6202)).toBe(false); // Ferozepur
    expect(isLocationInPakistan(29.49, 60.86)).toBe(false); // Zahedan
  });
});
