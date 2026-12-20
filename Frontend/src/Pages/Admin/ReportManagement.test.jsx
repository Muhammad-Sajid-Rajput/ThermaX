// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ReportManagement from './ReportManagement.jsx';

const api = vi.hoisted(() => ({
  fetchReports: vi.fn(),
  fetchReportStats: vi.fn(),
  updateModerationStatus: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('react-hot-toast', () => {
  const toast = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  toast.dismiss = vi.fn();
  return { toast };
});

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchReportStats.mockResolvedValue({
    total: 179,
    pending: 0,
    verified: 178,
    flagged: 1,
    rejected: 0,
  });
  api.fetchReports.mockResolvedValue({
    data: [
      {
        _id: 'r1',
        reportRef: 'TX-1',
        areaName: 'Saddar',
        city: 'Karachi',
        severityLevel: 5,
        status: 'flagged',
        isSynthetic: true,
        category: 'urban_heat_island',
        ambientTemp: 44.1,
        description: 'Very hot street.',
        causes: ['concrete'],
        userName: 'Citizen One',
        userEmail: 'one@example.com',
        latitude: 24.86,
        longitude: 67.0,
        createdAt: '2026-12-20T10:00:00Z',
      },
      {
        _id: 'r2',
        areaName: 'Latifabad',
        city: 'Hyderabad',
        severityLevel: 3,
        status: 'verified',
        userName: 'Citizen Two',
        createdAt: '2026-12-19T10:00:00Z',
      },
    ],
  });
});
afterEach(() => cleanup());

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReportManagement />
    </MemoryRouter>
  );

describe('ReportManagement civic redesign', () => {
  it('keeps heading, totals, filters, rows, demo badge and pagination', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(screen.getByLabelText('Report totals')).toBeTruthy();
    for (const label of ['Total Submissions', 'Pending Review', 'Verified', 'Flagged', 'Rejected']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('179')).toBeTruthy();
    expect(screen.getByLabelText('Search reports')).toBeTruthy();
    expect(screen.getByLabelText('Status')).toBeTruthy();
    expect(screen.getByLabelText('Severity')).toBeTruthy();
    expect(screen.getByLabelText('Sort by')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Refresh reports' })).toBeTruthy();
    expect(await screen.findByText('Saddar')).toBeTruthy();
    expect(screen.getByText('Latifabad')).toBeTruthy();
    expect(screen.getByText('Demo data')).toBeTruthy();
    expect(screen.getAllByText('Level 5 (Extreme)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Level 3 (High)').length).toBeGreaterThan(0);
    expect(screen.getByText(/Showing 1 to 2 of 2 reports/)).toBeTruthy();
    expect(screen.getByText('Page 1 of 1')).toBeTruthy();
    // Manual actions only on the flagged outlier.
    expect(screen.getByRole('button', { name: 'Approve flagged report for Saddar' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reject flagged report for Saddar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Approve flagged report for Latifabad/ })).toBeNull();
    expect(api.updateModerationStatus).not.toHaveBeenCalled();
  });

  it('opens detail modal and named reject confirmation without executing', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'View details of report for Saddar' }));
    expect(await screen.findByText('Report in Saddar')).toBeTruthy();
    expect(screen.getByText(/44.1°C reported/)).toBeTruthy();
    expect(screen.getByText('Very hot street.')).toBeTruthy();
    expect(screen.getByText(/Flagged by the automated quality check/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reject report' }));
    expect(await screen.findByText('Reject this report?')).toBeTruthy();
    expect(screen.getByText(/submitted by Citizen One/)).toBeTruthy();
    expect(api.updateModerationStatus).not.toHaveBeenCalled();
  });

  it('bulk controls appear only after selecting a flagged report', async () => {
    renderPage();
    const box = await screen.findByLabelText('Select flagged report for Saddar for bulk action');
    fireEvent.click(box);
    expect(await screen.findByText('1 flagged selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Approve All/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Reject All/ })).toBeTruthy();
    expect(api.updateModerationStatus).not.toHaveBeenCalled();
  });

  it('shows honest empty and load-failure states', async () => {
    api.fetchReports.mockResolvedValue({ data: [] });
    const { unmount } = renderPage();
    expect(await screen.findByText('No reports match your filters')).toBeTruthy();
    unmount();
    api.fetchReports.mockRejectedValue(new Error('down'));
    renderPage();
    expect(await screen.findByText('Reports could not load')).toBeTruthy();
    expect(screen.getByText(/not an empty queue/)).toBeTruthy();
  });
});
