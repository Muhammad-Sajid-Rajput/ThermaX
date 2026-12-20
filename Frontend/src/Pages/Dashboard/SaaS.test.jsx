// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import SaaSDashboard from './SaaS.jsx';

const api = vi.hoisted(() => ({
  fetchDashboardSnapshot: vi.fn(),
  fetchHotspots: vi.fn(),
  fetchHeatmap: vi.fn(),
  fetchReports: vi.fn(),
}));
const toastCustom = vi.hoisted(() => vi.fn());

vi.mock('../../services/api.js', () => ({
  ...api,
  formatTimestamp: () => '20 Dec 2026, 2:40 pm',
}));
vi.mock('react-hot-toast', () => ({
  toast: { custom: toastCustom, dismiss: vi.fn(), error: vi.fn() },
}));
vi.mock('../../components/dashboard/MapSection', () => ({
  default: ({ title }) => (
    <div>
      <h3>{title}</h3>
      <div aria-label="Map legend">Severity legend</div>
      <button type="button">Heatmap layer</button>
    </div>
  ),
}));
vi.mock('../../components/weather/LiveWeatherCard', () => ({
  default: () => <div>Conditions right now</div>,
}));
vi.mock('../../components/advisory/AdvisoryBanner', () => ({
  default: () => null,
}));
const locationState = vi.hoisted(() => ({
  lat: null, lng: null, cityName: null, status: 'idle',
}));
vi.mock('../../stores/userLocationStore', () => ({
  default: () => locationState,
}));

const snapshot = {
  totalReports: 179,
  activeHotspots: 13,
  lastUpdated: '2026-12-20T14:40:00Z',
  kpis: [
    { label: 'Total Reports', value: 179, change: 'All time', tone: 'neutral' },
    { label: 'Active Hotspots', value: 13, change: '2 critical', tone: 'hot' },
    { label: 'Pending Review', value: 0, change: 'Nothing waiting', tone: 'neutral' },
    { label: 'Avg Severity', value: '3.4', tone: 'warm' },
  ],
};
const hotspots = [
  { id: 'a', area: 'Saddar', city: 'Karachi', priority: 'high', reportCount: 7, avgTemperature: 36.1, avgSeverity: 4.2, centroid: { lat: 24.86, lng: 67.0 } },
  { id: 'b', area: 'Gulshan-e-Iqbal', city: 'Karachi', riskTier: 'moderate', reportCount: 4, avgTemperature: 33.7, avgSeverity: 3.1, centroid: { lat: 24.92, lng: 67.09 } },
  { id: 'c', area: 'Latifabad', city: 'Hyderabad', priority: 'high', reportCount: 5, avgTemperature: 35.3, avgSeverity: 4.0, centroid: { lat: 25.39, lng: 68.37 } },
];

describe('Dashboard civic redesign, no element removed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.fetchDashboardSnapshot.mockResolvedValue(snapshot);
    api.fetchHotspots.mockResolvedValue({ data: hotspots });
    api.fetchHeatmap.mockResolvedValue({ data: [] });
    api.fetchReports.mockResolvedValue({ data: [] });
  });
  afterEach(() => {
    cleanup();
    Object.assign(locationState, {
      lat: null, lng: null, cityName: null, status: 'idle',
    });
  });

  it('keeps heading, weather, KPI strip, map and ranked hotspots', async () => {
    render(<SaaSDashboard />);
    expect(screen.getByRole('heading', { level: 1, name: 'Heat reports and hotspots' })).toBeInTheDocument();
    expect(screen.getByText(/Where the heat is worst in Pakistan/)).toBeInTheDocument();
    expect(screen.getByText('Conditions right now')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('179')).toBeInTheDocument());
    expect(screen.getByText(/Last updated:/)).toBeInTheDocument();
    for (const label of ['Total Reports', 'Active Hotspots', 'Pending Review', 'Avg Severity']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('Urban Heat Map: Pakistan (All)')).toBeInTheDocument();
    expect(screen.getByLabelText('Map legend')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Hotspot breakdown/ })).toBeInTheDocument();
    expect(screen.getByText('Priority Zones')).toBeInTheDocument();
    expect(screen.getByText(/Saddar, Karachi/)).toBeInTheDocument();
    expect(screen.getAllByText('High').length).toBeGreaterThan(0);
    expect(screen.getByText(/7 reports/)).toBeInTheDocument();
    expect(screen.getByText(/Average severity 4.2 of 5/)).toBeInTheDocument();
    expect(screen.getByText('Pakistan totals')).toBeInTheDocument();
    expect(screen.getByText(/Pakistan hotspots, ranked by average severity/)).toBeInTheDocument();
    expect(screen.getByText(/Gulshan-e-Iqbal, Karachi/)).toBeInTheDocument();
    expect(screen.getByText('Moderate')).toBeInTheDocument();
  });

  it('scopes KPIs and hotspots to within 50 km of the user', async () => {
    Object.assign(locationState, {
      lat: 24.86, lng: 67.0, cityName: 'Karachi', status: 'ready',
    });
    api.fetchDashboardSnapshot.mockResolvedValue({
      ...snapshot,
      local: {
        radiusKm: 50, totalReports: 11, activeHotspots: 2,
        kpis: [
          { label: 'Total Reports', value: '11', change: '1 pending', tone: 'neutral' },
          { label: 'Active Hotspots', value: '2', change: '0 temp-severity critical', tone: 'warm' },
          { label: 'Validated Reports', value: '10', change: '0 rejected', tone: 'cool' },
          { label: 'Pending Review', value: '1', change: 'Awaiting moderation', tone: 'hot' },
        ],
      },
    });
    render(<SaaSDashboard />);
    await waitFor(() =>
      expect(screen.getByText('Near Karachi, within 50 km')).toBeInTheDocument()
    );
    expect(screen.getByText('11')).toBeInTheDocument();
    expect(screen.queryByText('179')).not.toBeInTheDocument();
    expect(api.fetchDashboardSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ lat: 24.86, lng: 67.0, radiusKm: 50 })
    );
    expect(screen.getByText(/Saddar, Karachi/)).toBeInTheDocument();
    expect(screen.queryByText(/Latifabad/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Hotspots in your area, within 50 km of Karachi/)
    ).toBeInTheDocument();
    expect(screen.getAllByText(/km away/).length).toBeGreaterThan(0);
  });

  it('zero near user shows honest zeros, Pakistan total, area empty state only', async () => {
    Object.assign(locationState, {
      lat: 24.7, lng: 68.85, cityName: 'Khair Muhammad Jat', status: 'ready',
    });
    api.fetchDashboardSnapshot.mockResolvedValue({
      ...snapshot,
      local: {
        radiusKm: 50, totalReports: 0, activeHotspots: 0,
        kpis: [
          { label: 'Total Reports', value: '0', change: '0 pending', tone: 'neutral' },
          { label: 'Active Hotspots', value: '0', change: '0 temp-severity critical', tone: 'warm' },
          { label: 'Validated Reports', value: '0', change: '0 rejected', tone: 'cool' },
          { label: 'Pending Review', value: '0', change: 'Awaiting moderation', tone: 'hot' },
        ],
      },
    });
    render(<SaaSDashboard />);
    await waitFor(() =>
      expect(
        screen.getByText(/No reports near you yet within 50 km/)
      ).toBeInTheDocument()
    );
    expect(
      screen.getByText(/Pakistan total: 179 reports, 13 hotspots/)
    ).toBeInTheDocument();
    expect(
      screen.getByText('No hotspots within 50 km of you yet.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Hotspots in your area, within 50 km of Khair Muhammad Jat/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Submit Report' })).toHaveAttribute('href', '/report');
    // No nearest list from across Pakistan.
    expect(screen.queryByText(/Latifabad/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Saddar/)).not.toBeInTheDocument();
    expect(screen.queryByText(/km away/)).not.toBeInTheDocument();
  });

  it('shows empty hotspot state, not an error', async () => {
    api.fetchHotspots.mockResolvedValue({ data: [] });
    render(<SaaSDashboard />);
    await waitFor(() =>
      expect(screen.getByText('No active hotspots identified in this window.')).toBeInTheDocument()
    );
  });

  it('section failure becomes a top-right notification, plain state stays', async () => {
    api.fetchHotspots.mockRejectedValue(new Error('down'));
    render(<SaaSDashboard />);
    await waitFor(() =>
      expect(screen.getByText(/Hotspots could not be loaded/)).toBeInTheDocument()
    );
    await waitFor(() =>
      expect(toastCustom).toHaveBeenCalledWith(expect.any(Function), {
        id: 'dashboard-hotspots',
        duration: 8000,
      })
    );
  });

  it('full failure keeps Dashboard Unavailable with Try Again', async () => {
    api.fetchDashboardSnapshot.mockRejectedValue(new Error('down'));
    api.fetchHotspots.mockRejectedValue(new Error('down'));
    api.fetchHeatmap.mockRejectedValue(new Error('down'));
    api.fetchReports.mockRejectedValue(new Error('down'));
    render(<SaaSDashboard />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Dashboard Unavailable' })).toBeInTheDocument()
    );
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeInTheDocument();
  });
});
