// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import HeatmapControl from './HeatmapControl.jsx';
import { toast } from 'react-hot-toast';

const api = vi.hoisted(() => ({
  fetchHeatmap: vi.fn(),
  fetchHotspots: vi.fn(),
  fetchReports: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('react-hot-toast', () => {
  const toast = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { toast };
});
// MapSection internals are covered by their own tests; here we only check
// the page hands it the filtered layers and the preserved title.
vi.mock('../../components/dashboard/MapSection', () => ({
  default: ({ title, heatmap, hotspots, reports, selectedHotspotKey }) => (
    <div
      data-testid="map"
      data-heat={heatmap.length}
      data-hotspots={hotspots.length}
      data-reports={reports.length}
      data-selected={selectedHotspotKey || ''}
    >
      {title}
    </div>
  ),
}));

const hotspots = [
  {
    id: 'h1',
    name: 'Saddar',
    priority: 'Critical',
    reportCount: 12,
    avgTemp: 43.5,
    latitude: 24.86,
    longitude: 67.0,
    tvi: 0.9,
  },
  {
    id: 'h2',
    name: 'Latifabad',
    priority: 'High',
    reportCount: 1,
    latitude: 25.38,
    longitude: 68.36,
    tvi: 0.7,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchHeatmap.mockResolvedValue({ data: [{ lat: 24.86, lng: 67.0 }, { lat: 31.5, lng: 74.3 }] });
  api.fetchHotspots.mockResolvedValue({ data: hotspots });
  api.fetchReports.mockResolvedValue({
    data: [
      { _id: 'r1', areaName: 'Saddar', status: 'verified', severityLevel: 5, latitude: 24.86, longitude: 67.0 },
      { _id: 'r2', areaName: 'No location', status: 'verified', severityLevel: 3 },
      { _id: 'r3', areaName: 'Waiting', status: 'pending', severityLevel: 2, latitude: 24.9, longitude: 67.1 },
    ],
  });
});
afterEach(() => cleanup());

describe('HeatmapControl civic redesign', () => {
  it('keeps heading, controls, map, hotspot list, not-shown note and statistics', async () => {
    render(<HeatmapControl />);
    expect(await screen.findByRole('heading', { name: 'Heatmap & Hotspots' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(
      screen.getByText('Live urban heat intensity, cluster hotspots, and geolocated citizen reports')
    ).toBeTruthy();

    const province = screen.getByLabelText('Province');
    expect(province.querySelectorAll('option')).toHaveLength(8);
    expect(screen.getByRole('button', { name: /Refresh/ })).toBeTruthy();

    const map = await screen.findByTestId('map');
    expect(map.textContent).toContain('Urban Heat Map: Pakistan (All)');
    expect(map.dataset).toMatchObject({ heat: '2', hotspots: '2', reports: '1' });
    expect(
      screen.getByText(/Not shown on the map: 1 report not verified yet and 1 verified report without location data/)
    ).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Active Hotspot Zones' })).toBeTruthy();
    expect(screen.getByText('2 hotspots in Pakistan (All), most severe first')).toBeTruthy();
    expect(screen.getByText('12 reports in this hotspot')).toBeTruthy();
    expect(screen.getByText('43.5°C average')).toBeTruthy();
    expect(screen.getByText('Temperature not recorded')).toBeTruthy();

    const stats = screen.getByLabelText('Map statistics');
    for (const label of ['Active Hotspots', 'Critical Clusters', 'Reports Mapped', 'Heat Points']) {
      expect(stats.textContent).toContain(label);
    }
    expect(stats.textContent).toContain('Published hotspots in Pakistan (All)');
    expect(stats.textContent).toContain('Critical priority or severity level 4 and above');
  });

  it('focuses a hotspot, offers clear selection, and toasts top-right by default', async () => {
    render(<HeatmapControl />);
    const card = await screen.findByRole('button', { name: /Saddar/ });
    fireEvent.click(card);
    expect(card.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('Selected on map')).toBeTruthy();
    expect(screen.getByTestId('map').dataset.selected).toBe('h1');
    expect(screen.getByTestId('map').textContent).toContain('focused on Saddar');
    expect(toast.success).toHaveBeenCalledWith('Centered on Saddar', { duration: 4000 });

    fireEvent.click(screen.getByRole('button', { name: 'Clear selection and reset map view' }));
    expect(screen.getByTestId('map').dataset.selected).toBe('');
    expect(screen.queryByText('Selected on map')).toBeNull();
  });

  it('filters layers by province bounds', async () => {
    render(<HeatmapControl />);
    await screen.findByTestId('map');
    fireEvent.change(screen.getByLabelText('Province'), { target: { value: 'punjab' } });
    const map = screen.getByTestId('map');
    expect(map.textContent).toContain('Urban Heat Map: Punjab');
    expect(map.dataset).toMatchObject({ heat: '1', hotspots: '0', reports: '0' });
    expect(screen.getByText('No active hotspot clusters in Punjab.')).toBeTruthy();
  });

  it('shows retry and Unavailable, never a false zero, when hotspots fail', async () => {
    api.fetchHotspots.mockRejectedValue(new Error('down'));
    render(<HeatmapControl />);
    expect(await screen.findByText('Some map layers could not load')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Retry/ }).length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Map statistics').textContent).toContain('Unavailable');
    expect(toast.error).toHaveBeenCalledWith(
      'Some map layers could not load. The affected panels show a retry.'
    );
  });
});
