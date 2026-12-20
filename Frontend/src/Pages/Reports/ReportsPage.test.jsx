// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportsPage from './ReportsPage.jsx';

const api = vi.hoisted(() => ({ fetchReportsCenter: vi.fn() }));
const toastCustom = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ isAuthenticated: true }));

vi.mock('../../services/api', () => ({
  ...api,
  formatTimestamp: () => '20 Dec 2026, 2:40 pm',
}));
vi.mock('react-hot-toast', () => ({
  toast: { custom: toastCustom, dismiss: vi.fn() },
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => auth,
}));
vi.mock('../../components/dashboard/MapSection', () => ({
  default: ({ title }) => (
    <div>
      <h3>{title}</h3>
      <button type="button">Heatmap layer</button>
    </div>
  ),
}));

const reports = [
  { id: '1', area: 'Saddar', city: 'Karachi', category: 'dense_concrete', ambientTemp: 42.4, severityLevel: 4, status: 'verified', createdAt: '2026-12-20T10:00:00Z', isSynthetic: true },
  { id: '2', area: 'Latifabad', city: 'Hyderabad', category: 'lack_of_trees', ambientTemp: 40.1, severityLevel: 3, status: 'pending', createdAt: '2026-12-19T10:00:00Z' },
  { id: '3', city: 'Jamshoro', severity: 5, status: 'flagged', createdAt: '2026-12-18T10:00:00Z' },
];
const hotspots = [
  { id: 'a', priority: 'critical' },
  { id: 'b', riskTier: 'high' },
];
const okData = {
  reports,
  hotspots,
  heatmap: [],
  lastUpdated: '2026-12-20T14:40:00Z',
  errors: { reports: false, hotspots: false, heatmap: false },
};

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReportsPage />
    </MemoryRouter>
  );

describe('Reports page civic redesign, no element removed', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.isAuthenticated = true;
    api.fetchReportsCenter.mockResolvedValue(okData);
  });
  afterEach(cleanup);

  it('keeps heading, scope label, CTA, summary figures and map', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'Heat Reports and Hotspots' })).toBeTruthy();
    expect(screen.getByText(/Scope: Pakistan, all areas/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Submit a Report/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Reports shown')).toBeTruthy());
    expect(screen.getByText('Hotspots shown')).toBeTruthy();
    expect(screen.getByText('Critical hotspots shown')).toBeTruthy();
    expect(screen.getByText('Average severity shown')).toBeTruthy();
    expect(screen.getByText('Pakistan totals shown on this page')).toBeTruthy();
    expect(screen.getByText('4.0')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Hotspot distribution' })).toBeTruthy();
    expect(screen.getByText(/Showing 2 identified heat clusters across Pakistan/)).toBeTruthy();
    expect(screen.getByText(/Last updated: 20 Dec 2026/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Heat & Hotspots Map' })).toBeTruthy();
  });

  it('keeps report rows with place, demo badge, severity words and status', async () => {
    renderPage();
    await waitFor(() => expect(screen.getByText('Saddar, Karachi')).toBeTruthy());
    expect(screen.getByText('Demo data')).toBeTruthy();
    expect(screen.getByText('Level 4 (Severe)')).toBeTruthy();
    expect(screen.getByText('Level 3 (High)')).toBeTruthy();
    expect(screen.getByText('Level 5 (Extreme)')).toBeTruthy();
    expect(screen.getByText('Verified')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByText('Flagged')).toBeTruthy();
    expect(screen.getByText(/42\.4/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /My Reports/ })).toBeTruthy();
  });

  it('signed out keeps sign in CTA and Get Started banner', async () => {
    auth.isAuthenticated = false;
    renderPage();
    expect(screen.getByRole('button', { name: /Sign in to Report/ })).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Spotted a heat vulnerability?')).toBeTruthy());
    expect(screen.getByRole('link', { name: /Get Started/ })).toBeTruthy();
  });

  it('empty reports state stays honest', async () => {
    api.fetchReportsCenter.mockResolvedValue({ ...okData, reports: [] });
    renderPage();
    await waitFor(() =>
      expect(screen.getByText('No verified community reports to show yet.')).toBeTruthy()
    );
    expect(screen.getByText('Not recorded')).toBeTruthy();
  });

  it('partial failures go to top-right toast, values not shown as zero', async () => {
    api.fetchReportsCenter.mockResolvedValue({
      reports: [],
      hotspots: [],
      heatmap: [],
      lastUpdated: null,
      errors: { reports: true, hotspots: false, heatmap: true },
    });
    renderPage();
    await waitFor(() => expect(toastCustom).toHaveBeenCalled());
    const ids = toastCustom.mock.calls.map((c) => c[1]?.id);
    expect(ids).toContain('reports-map-data');
    expect(ids).toContain('reports-list-data');
    expect(screen.getAllByText(/Community reports could not be loaded/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not available').length).toBeGreaterThan(0);
  });

  it('total failure keeps page error with retry', async () => {
    api.fetchReportsCenter.mockResolvedValue({
      reports: [], hotspots: [], heatmap: [], lastUpdated: null,
      errors: { reports: true, hotspots: true, heatmap: true },
    });
    renderPage();
    await waitFor(() =>
      expect(screen.getByText(/Reports and hotspots could not be loaded/)).toBeTruthy()
    );
  });
});
