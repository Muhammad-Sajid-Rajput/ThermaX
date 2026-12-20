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
  Leaflet.heatLayer = (points, options) => {
    globalThis.__heatCalls = globalThis.__heatCalls || [];
    globalThis.__heatCalls.push({ points, options });
    return {
      addTo() {
        return this;
      },
      _reset() {},
      setOptions() {},
    };
  };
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
    // Every legend item kept in the sectioned layout.
    for (const text of [
      'Number on marker',
      'Level 1 (Mild)',
      'Level 2 (Moderate)',
      'Level 3 (High)',
      'Level 4 (Severe)',
      'Level 5 (Extreme)',
      'Numbered circle: that many reports grouped here, click to zoom in',
      'Hotspots',
      'Critical risk hotspot',
      'High risk hotspot',
      'Moderate risk hotspot',
      'Low risk hotspot',
      'Low',
      'High',
      '(from report severity, not temperature)',
    ]) {
      expect(view.container.textContent).toContain(text);
    }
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

  it('passes heat points as [lat, lng, intensity] with country-zoom radius', async () => {
    globalThis.__heatCalls = [];
    render(
      <MapSection
        heatmap={fixture.heatmap}
        hotspots={fixture.hotspots}
        reports={fixture.reports}
      />
    );
    await act(async () => {});
    expect(globalThis.__heatCalls.length).toBeGreaterThan(0);
    const call = globalThis.__heatCalls[globalThis.__heatCalls.length - 1];
    // Fixture first point is Lahore 31.503, 74.348, intensity 0.6,
    // weighted 0.7 in the component. Order must stay lat, lng.
    expect(call.points[0][0]).toBeCloseTo(31.503);
    expect(call.points[0][1]).toBeCloseTo(74.348);
    expect(call.points[0][2]).toBeCloseTo(0.42);
    for (const [lat, lng] of call.points) {
      expect(lat).toBeGreaterThan(23);
      expect(lat).toBeLessThan(38);
      expect(lng).toBeGreaterThan(60);
      expect(lng).toBeLessThan(78);
    }
    expect(call.options.radius).toBeLessThanOrEqual(18);
    expect(call.options.blur).toBeLessThanOrEqual(12);
  });

  it('enters native fullscreen from the Fullscreen button', async () => {
    HTMLElement.prototype.requestFullscreen = vi.fn(async () => {
      fullscreenEl = document.body;
      document.dispatchEvent(new Event('fullscreenchange'));
    });
    try {
      render(
        <MapSection
          heatmap={fixture.heatmap}
          hotspots={fixture.hotspots}
          reports={fixture.reports}
        />
      );
      await act(async () => {});
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Show map fullscreen' })
        );
      });
      expect(HTMLElement.prototype.requestFullscreen).toHaveBeenCalled();
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Exit fullscreen map' })
      ).toBeInTheDocument();
    } finally {
      delete HTMLElement.prototype.requestFullscreen;
      await setFullscreen(false);
    }
  });

  it('falls back to pseudo-fullscreen when native is rejected', async () => {
    HTMLElement.prototype.requestFullscreen = vi.fn(async () => {
      throw new Error('fullscreen blocked');
    });
    try {
      render(
        <MapSection
          heatmap={fixture.heatmap}
          hotspots={fixture.hotspots}
          reports={fixture.reports}
        />
      );
      await act(async () => {});
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Show map fullscreen' })
        );
      });
      // Pseudo-fullscreen: legend and toggle appear, scroll locked.
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      expect(document.body.style.overflow).toBe('hidden');
      fireEvent.click(screen.getByRole('button', { name: 'Hide map legend' }));
      expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show map legend' }));
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      // Esc closes pseudo-fullscreen and hides legend and toggle.
      await act(async () => {
        document.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape' })
        );
      });
      expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /map legend/i })
      ).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
      // Re-enter and leave with the Exit button.
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Show map fullscreen' })
        );
      });
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(
          screen.getByRole('button', { name: 'Exit fullscreen map' })
        );
      });
      expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Show map fullscreen' })
      ).toBeInTheDocument();
    } finally {
      delete HTMLElement.prototype.requestFullscreen;
    }
  });

  it('engages pseudo-fullscreen immediately when native promise never settles', async () => {
    // Automation behaviour: requestFullscreen returns a promise that
    // neither resolves nor rejects, and timers may be throttled. The
    // overlay and legend must still appear on click, with no waiting.
    HTMLElement.prototype.requestFullscreen = vi.fn(
      () => new Promise(() => {})
    );
    try {
      render(
        <MapSection
          heatmap={fixture.heatmap}
          hotspots={fixture.hotspots}
          reports={fixture.reports}
        />
      );
      await act(async () => {});
      fireEvent.click(
        screen.getByRole('button', { name: 'Show map fullscreen' })
      );
      // Synchronous: no timer advance, no promise settlement.
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Hide map legend' })
      ).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Exit fullscreen map' })
      ).toBeInTheDocument();
      expect(document.body.style.overflow).toBe('hidden');
      fireEvent.click(
        screen.getByRole('button', { name: 'Exit fullscreen map' })
      );
      expect(screen.queryByLabelText('Map legend')).not.toBeInTheDocument();
      expect(document.body.style.overflow).toBe('');
    } finally {
      delete HTMLElement.prototype.requestFullscreen;
    }
  });

  it('re-invalidates map size when pseudo-fullscreen upgrades to native, geometry stable on hover', async () => {
    // Regression: pseudo engages first, native upgrades later while
    // isFullscreen stays true. Leaflet kept the stale size and a
    // grey strip appeared on the right, looking like a hover shift.
    const invalidate = vi.spyOn(L.Map.prototype, 'invalidateSize');
    let grantNative;
    HTMLElement.prototype.requestFullscreen = vi.fn(
      () => new Promise((resolve) => { grantNative = resolve; })
    );
    try {
      const view = render(
        <MapSection
          heatmap={fixture.heatmap}
          hotspots={fixture.hotspots}
          reports={fixture.reports}
        />
      );
      await act(async () => {});
      fireEvent.click(
        screen.getByRole('button', { name: 'Show map fullscreen' })
      );
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      const card = view.container.firstChild;
      // No 100vw overshoot, no hover transform/scale on card or map.
      expect(card.className).not.toContain('w-screen');
      expect(card.className).not.toMatch(/hover:(scale|translate|transform)/);
      const mapEl = view.container.querySelector('.leaflet-container');
      expect(mapEl.className).not.toMatch(/hover:(scale|translate|transform)/);
      invalidate.mockClear();
      // Native grant arrives late: size must be re-invalidated.
      fullscreenEl = document.body;
      await act(async () => {
        document.dispatchEvent(new Event('fullscreenchange'));
        grantNative();
      });
      await act(async () => {
        await new Promise((r) => requestAnimationFrame(r));
      });
      expect(invalidate).toHaveBeenCalled();
      expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
      await setFullscreen(false);
    } finally {
      delete HTMLElement.prototype.requestFullscreen;
      invalidate.mockRestore();
    }
  });

  it('hovering the map changes nothing: no setView, pan, or resize invalidation', async () => {
    const setView = vi.spyOn(L.Map.prototype, 'setView');
    const panBy = vi.spyOn(L.Map.prototype, 'panBy');
    const invalidate = vi.spyOn(L.Map.prototype, 'invalidateSize');
    try {
      const view = render(
        <MapSection
          heatmap={fixture.heatmap}
          hotspots={fixture.hotspots}
          reports={fixture.reports}
        />
      );
      await act(async () => {});
      const mapEl = view.container.querySelector('.leaflet-container');
      expect(mapEl).toBeInTheDocument();
      setView.mockClear();
      panBy.mockClear();
      invalidate.mockClear();
      // Cursor moves onto and across the map, no click.
      fireEvent.mouseOver(mapEl);
      fireEvent.mouseEnter(mapEl);
      fireEvent.mouseMove(mapEl, { clientX: 200, clientY: 150 });
      fireEvent.mouseMove(mapEl, { clientX: 420, clientY: 300 });
      await act(async () => {});
      expect(setView).not.toHaveBeenCalled();
      expect(panBy).not.toHaveBeenCalled();
      expect(invalidate).not.toHaveBeenCalled();
      // Geometry is absolute, not content-driven, so hover cannot
      // resize the container and shift tiles or the heat canvas.
      expect(mapEl.className).toContain('absolute');
      expect(mapEl.className).toContain('inset-0');
      expect(mapEl.className).not.toMatch(/hover:(scale|translate|transform)/);
    } finally {
      setView.mockRestore();
      panBy.mockRestore();
      invalidate.mockRestore();
    }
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
