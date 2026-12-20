// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act, screen, fireEvent, cleanup } from '@testing-library/react';
import L from '../../utils/geo/leafletSetup.js';
import MapSection from './MapSection.jsx';
import fixture from './livePayloadFixture.json';

globalThis.ResizeObserver = class {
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


// jsdom has no fullscreen: drive document.fullscreenElement and the
// fullscreenchange event the hook listens to, like a real browser
// entering fullscreen or leaving it with Esc.
let fullscreenEl = null;
Object.defineProperty(document, 'fullscreenElement', {
  configurable: true,
  get: () => fullscreenEl,
});
const setFullscreen = async (on) => {
  fullscreenEl = on ? document.body : null;
  await act(async () => {
    document.dispatchEvent(new Event('fullscreenchange'));
  });
};


const locationState = {
  lat: null, lng: null, cityName: null, accuracy: null,
  status: 'idle', requestLocation: vi.fn(),
};
vi.mock('../../stores/userLocationStore', () => ({
  default: () => locationState,
}));

describe('MapSection with live-shaped payloads', () => {
  afterEach(async () => {
    await setFullscreen(false);
    cleanup();
    Object.assign(locationState, {
      lat: null, lng: null, cityName: null, accuracy: null, status: 'idle',
    });
    vi.restoreAllMocks();
  });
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
    // Normal view: no legend and no legend toggle.
    expect(view.container.textContent).not.toContain('Heat intensity');
    expect(screen.queryByRole('button', { name: /map legend/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
    // Fullscreen: legend shows by default, toggle stays visible.
    await setFullscreen(true);
    expect(view.container.textContent).toContain('Heat intensity');
    expect(view.container.textContent).toContain('Report severity');
    const toggle = screen.getByRole('button', { name: 'Hide map legend' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // Toggle hides the legend, button remains to show it again.
    fireEvent.click(toggle);
    expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
    const showToggle = screen.getByRole('button', { name: 'Show map legend' });
    expect(showToggle).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(showToggle);
    expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
    // Leaving fullscreen hides legend and toggle again.
    await setFullscreen(false);
    expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /map legend/i })).not.toBeInTheDocument();
  });

  it('remembers the legend choice when re-entering fullscreen', async () => {
    render(
      <MapSection
        heatmap={fixture.heatmap}
        hotspots={fixture.hotspots}
        reports={fixture.reports}
      />
    );
    await act(async () => {});
    await setFullscreen(true);
    fireEvent.click(screen.getByRole('button', { name: 'Hide map legend' }));
    await setFullscreen(false);
    await setFullscreen(true);
    expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show map legend' })).toBeInTheDocument();
    await setFullscreen(false);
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
    expect(view.container.textContent).not.toContain('Heat intensity');
    await setFullscreen(true);
    expect(view.container.textContent).toContain('Heat intensity');
    await setFullscreen(false);
  });

  it('centres on the user area when location is known', async () => {
    Object.assign(locationState, {
      lat: 24.51, lng: 68.99, cityName: 'Shaheed Fazil Rahu',
      accuracy: 30, status: 'ready',
    });
    render(
      <MapSection
        heatmap={fixture.heatmap}
        hotspots={fixture.hotspots}
        reports={fixture.reports}
        title="Urban Heat Map: Pakistan (All)"
      />
    );
    await act(async () => {});
    expect(screen.getByText('Urban Heat Map: Shaheed Fazil Rahu')).toBeInTheDocument();
    // Map initialises on the user area, so no Pakistan-wide title.
    expect(screen.queryByText(/Pakistan \(All\)/)).not.toBeInTheDocument();
  });
});
