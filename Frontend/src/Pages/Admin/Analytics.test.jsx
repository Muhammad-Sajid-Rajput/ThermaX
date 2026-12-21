// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import Analytics from './Analytics.jsx';
import { toast } from 'react-hot-toast';

const api = vi.hoisted(() => ({
  fetchAdminStats: vi.fn(),
  fetchReports: vi.fn(),
  fetchUsers: vi.fn(),
  fetchHotspots: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('react-hot-toast', () => {
  const toast = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { toast };
});

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchAdminStats.mockResolvedValue({
    totalReports: 10,
    pendingReports: 2,
    approvedReports: 6,
    rejectedReports: 2,
    activeHotspots: 3,
    criticalHotspots: 1,
    criticalRiskTierHotspots: 2,
  });
  api.fetchReports.mockResolvedValue({
    data: [
      { _id: 'r1', areaName: 'Saddar', city: 'Karachi', status: 'verified', severityLevel: 5 },
      { _id: 'r2', areaName: 'Saddar', city: 'Karachi', status: 'pending', severityLevel: 5 },
      { _id: 'r3', areaName: 'Latifabad', city: 'Hyderabad', status: 'verified', severityLevel: 3 },
      { _id: 'r4', areaName: 'Clifton', city: 'Karachi', status: 'rejected' },
    ],
  });
  api.fetchUsers.mockResolvedValue([{ isActive: true }, { isActive: false }, {}]);
  api.fetchHotspots.mockResolvedValue({ data: [{ id: 'h1' }, { id: 'h2' }, { id: 'h3' }] });
});
afterEach(() => cleanup());

describe('Analytics civic redesign', () => {
  it('keeps heading, refresh, four totals, severity bars, pipeline and top areas', async () => {
    render(<Analytics />);
    expect(await screen.findByRole('heading', { name: 'Analytics' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(screen.getByText('Aggregated report and moderation data')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Refresh Metrics/ })).toBeTruthy();

    const totals = await screen.findByLabelText('Analytics totals');
    for (const label of ['Total Submissions', 'Average Severity', 'Active Hotspots', 'Registered Citizens']) {
      expect(totals.textContent).toContain(label);
    }
    expect(totals.textContent).toContain('6 verified in system');
    expect(totals.textContent).toContain('4.3 / 5');
    expect(totals.textContent).toContain(
      'Mean of 3 of 4 sampled reports with severity recorded, all statuses (newest 100)'
    );
    expect(totals.textContent).toContain(
      '1 critical by severity, 2 critical by Thermal Vulnerability Index (TVI)'
    );
    expect(totals.textContent).toContain('2 active accounts');

    expect(screen.getByRole('heading', { name: 'Severity Level Distribution' })).toBeTruthy();
    expect(
      screen.getByText(/Counts sum to 3, the reports with severity recorded/)
    ).toBeTruthy();
    expect(screen.getAllByRole('progressbar')).toHaveLength(5);
    expect(screen.getByRole('progressbar', { name: /Level 5.*2 reports, 67 percent/ })).toBeTruthy();
    expect(
      screen.getAllByText(/Sample: newest 4 reports \(API limit 100\), all statuses\./).length
    ).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/1 sampled report has no severity recorded/)).toBeTruthy();

    expect(screen.getByRole('heading', { name: 'Moderation Pipeline Health' })).toBeTruthy();
    expect(
      screen.getByText('Status breakdown of all community reports in the system')
    ).toBeTruthy();
    for (const label of ['Pending', 'Verified', 'Rejected']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByText(/Verified share of all reports \(6 of 10\):/)).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();
    expect(screen.getByText(/Rejected share \(2 of 10\):/)).toBeTruthy();
    expect(screen.getByText('20%')).toBeTruthy();
    expect(screen.getByText('Waiting for review:')).toBeTruthy();
    // Waiting count and the top area badge both read "2 reports".
    expect(screen.getAllByText('2 reports')).toHaveLength(2);

    expect(screen.getByRole('heading', { name: 'Top Reported Geographic Areas' })).toBeTruthy();
    expect(screen.getByText('Saddar')).toBeTruthy();
    expect(screen.getByText('Latifabad')).toBeTruthy();
    expect(screen.getByText('Clifton')).toBeTruthy();
    expect(screen.getAllByText('Karachi')).toHaveLength(2);
    expect(screen.getByText('Hyderabad')).toBeTruthy();
  });

  it('refresh refetches the same four endpoints', async () => {
    render(<Analytics />);
    await screen.findByLabelText('Analytics totals');
    fireEvent.click(screen.getByRole('button', { name: /Refresh Metrics/ }));
    await waitFor(() => expect(api.fetchAdminStats).toHaveBeenCalledTimes(2));
    expect(api.fetchReports).toHaveBeenCalledWith({ limit: 100 });
    expect(api.fetchUsers).toHaveBeenCalledTimes(2);
    expect(api.fetchHotspots).toHaveBeenCalledTimes(2);
  });

  it('shows Unavailable and retries, never false zeros, when loads fail', async () => {
    api.fetchAdminStats.mockRejectedValue(new Error('down'));
    api.fetchReports.mockRejectedValue(new Error('down'));
    api.fetchUsers.mockRejectedValue(new Error('down'));
    api.fetchHotspots.mockRejectedValue(new Error('down'));
    render(<Analytics />);
    expect(await screen.findByText('Severity data could not load')).toBeTruthy();
    expect(screen.getByText('Moderation counts could not load')).toBeTruthy();
    expect(screen.getByText('Area data could not load')).toBeTruthy();
    expect(screen.getByLabelText('Analytics totals').textContent).toContain('Unavailable');
    expect(screen.getAllByRole('button', { name: /Retry/ }).length).toBeGreaterThan(0);
    expect(toast.error).toHaveBeenCalledWith(
      'Some analytics data could not load. The affected panels show a retry.'
    );
  });

  it('keeps honest empty states when the sample has no reports', async () => {
    api.fetchReports.mockResolvedValue({ data: [] });
    render(<Analytics />);
    expect(
      await screen.findByText(/No sampled report has a recorded severity yet/)
    ).toBeTruthy();
    expect(
      screen.getByText('No reports in the sample yet, so there are no areas to rank.')
    ).toBeTruthy();
    expect(screen.getByLabelText('Analytics totals').textContent).toContain('Not recorded');
  });
});
