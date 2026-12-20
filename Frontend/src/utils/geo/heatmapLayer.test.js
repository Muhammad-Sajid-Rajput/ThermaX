import { describe, it, expect } from 'vitest';
import { formatHeatmapPoints } from './heatmapLayer.js';

describe('formatHeatmapPoints', () => {
  it('returns an empty array for empty or missing input', () => {
    expect(formatHeatmapPoints([])).toEqual([]);
    expect(formatHeatmapPoints(null)).toEqual([]);
    expect(formatHeatmapPoints(undefined)).toEqual([]);
  });

  it('converts severity 1–5 into 0–1 heat intensity', () => {
    const out = formatHeatmapPoints([
      { lat: 24.86, lng: 67.0, severity: 5 },
      { lat: 24.87, lng: 67.01, severity: 1 },
    ]);
    expect(out).toEqual([
      [24.86, 67.0, 1],
      [24.87, 67.01, 0.2],
    ]);
  });

  it('defaults missing severity to 0.5 intensity', () => {
    const out = formatHeatmapPoints([{ lat: 24.86, lng: 67.0 }]);
    expect(out).toEqual([[24.86, 67.0, 0.5]]);
  });
});

describe('heatOptionsForZoom', () => {
  it('keeps blobs small at country zoom and grows them when zoomed in', async () => {
    const { heatOptionsForZoom } = await import('./heatmapLayer.js');
    expect(heatOptionsForZoom(5)).toMatchObject({ radius: 12, blur: 8 });
    expect(heatOptionsForZoom(6)).toMatchObject({ radius: 12, blur: 8 });
    expect(heatOptionsForZoom(8)).toMatchObject({ radius: 18, blur: 12 });
    expect(heatOptionsForZoom(12)).toMatchObject({ radius: 26, blur: 18 });
    expect(heatOptionsForZoom(undefined).radius).toBe(12);
  });
});
