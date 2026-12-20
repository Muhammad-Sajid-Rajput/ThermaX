// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, act } from '@testing-library/react';
import L from '../../utils/geo/leafletSetup.js';
import MapSection from './MapSection.jsx';
import fixture from './livePayloadFixture.json';

global.ResizeObserver = class {
  observe() {}
  disconnect() {}
  unobserve() {}
};
// jsdom has no canvas: stub only the heat canvas layer, keep real
// Leaflet and real marker clustering.
vi.mock('leaflet.heat', async () => {
  const { default: Leaflet } = await import('../../utils/geo/leafletSetup.js');
  Leaflet.heatLayer = () => ({
    addTo() {
      return this;
    },
  });
  return {};
});

describe('MapSection with live-shaped payloads', () => {
  it('plugins attach to the shared Leaflet instance', async () => {
    await import('leaflet.markercluster');
    expect(typeof L.markerClusterGroup).toBe('function');
    expect(globalThis.L).toBe(L);
  });

  it('renders real hotspot, heatmap, and report shapes without throwing', async () => {
    const view = render(
      <MapSection
        heatmap={fixture.heatmap}
        hotspots={fixture.hotspots}
        reports={fixture.reports}
      />
    );
    await act(async () => {});
    expect(view.container.textContent).toContain('Heat intensity');
    expect(view.container.textContent).toContain('Report severity');
  });

  it('survives missing fields instead of crashing', async () => {
    const view = render(
      <MapSection
        heatmap={[{ lat: null, lng: null, intensity: null }]}
        hotspots={[{ id: 'x', area: 'Nowhere' }]}
        reports={[{ id: 'y', status: 'verified' }]}
      />
    );
    await act(async () => {});
    expect(view.container.textContent).toContain('Heat intensity');
  });
});
