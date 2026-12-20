// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from './AdminDashboard.jsx';

const api = vi.hoisted(() => ({
  fetchReports: vi.fn(),
  fetchUsers: vi.fn(),
  fetchAdminStats: vi.fn(),
  fetchHeatmap: vi.fn(),
  fetchHotspots: vi.fn(),
  fetchEnrichmentFailures: vi.fn(),
  retryEnrichmentFailure: vi.fn(),
  dismissEnrichmentFailure: vi.fn(),
  fetchAdminNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('../../components/dashboard/MapSection', () => ({
  default: ({ title }) => <div>{title}</div>,
}));
vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

beforeEach(() => {
  api.fetchAdminStats.mockResolvedValue({
    pendingReports: 1,
    criticalHotspots: 1,
    criticalRiskTierHotspots: 0,
    activeHotspots: 2,
    totalReports: 179,
    approvedReports: 178,
    rejectedReports: 0,
  });
  api.fetchReports.mockResolvedValue({
    data: [
      {
        _id: 'r1',
        areaName: 'Golarchi',
        city: 'Badin',
        severityLevel: 4,
        status: 'pending',
        userName: 'Citizen One',
        createdAt: '2026-12-20T10:00:00Z',
      },
    ],
  });
  api.fetchUsers.mockResolvedValue([
    { _id: 'u1', role: 'ADMIN', isActive: true },
    { _id: 'u2', role: 'USER', isActive: true },
    { _id: 'u3', role: 'USER', isActive: false },
  ]);
  api.fetchHotspots.mockResolvedValue({
    data: [
      {
        id: 'h1',
        area: 'Saddar',
        city: 'Karachi',
        priority: 'critical',
        avgTemperature: 42.4,
        reportCount: 7,
      },
    ],
  });
  api.fetchHeatmap.mockResolvedValue({ data: [] });
  api.fetchEnrichmentFailures.mockResolvedValue([]);
  api.fetchAdminNotifications.mockResolvedValue([
    {
      _id: 'n1',
      type: 'extreme_contradiction',
      reason: 'Temperature gap too large.',
      qcScore: 0.3,
      createdAt: '2026-12-20T09:00:00Z',
      reportId: { _id: 'r2', city: 'Karachi', status: 'flagged' },
    },
  ]);
});
afterEach(() => cleanup());

const renderPage = () =>
  render(
    <MemoryRouter>
      <AdminDashboard />
    </MemoryRouter>
  );

describe('AdminDashboard civic redesign', () => {
  it('keeps heading, KPI strip, map, panels and rows', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(screen.getByLabelText('Dashboard totals')).toBeTruthy();
    expect(screen.getByText('PENDING REVIEW')).toBeTruthy();
    expect(screen.getByText('CRITICAL HOTSPOTS (BY SEVERITY)')).toBeTruthy();
    expect(screen.getByText(/critical by Thermal Vulnerability Index/)).toBeTruthy();
    expect(screen.getByText('TOTAL USERS')).toBeTruthy();
    expect(screen.getByText('TOTAL CITIZEN REPORTS')).toBeTruthy();
    expect(screen.getByText('179')).toBeTruthy();
    expect(screen.getByText('Urban Heat Map: Pakistan')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Critical Hotspots' })).toBeTruthy();
    expect(screen.getByText('Saddar')).toBeTruthy();
    expect(screen.getByText('42.4°C')).toBeTruthy();
    expect(screen.getByText(/Outlier Review Queue/)).toBeTruthy();
    expect(screen.getByText('Extreme temperature gap')).toBeTruthy();
    expect(screen.getByText(/Temperature gap too large/)).toBeTruthy();
    expect(screen.getByText(/Report detail failures/)).toBeTruthy();
    expect(screen.getByText('No failed report details')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Pending Review Queue' })).toBeTruthy();
    expect(screen.getByText('Golarchi')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'User Governance' })).toBeTruthy();
    expect(screen.getByLabelText('User counts')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Open Users/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Refresh Data/ })).toBeTruthy();
    expect(api.retryEnrichmentFailure).not.toHaveBeenCalled();
    expect(api.dismissEnrichmentFailure).not.toHaveBeenCalled();
  });

  it('shows Unavailable, never a false zero, when totals fail', async () => {
    api.fetchAdminStats.mockRejectedValue(new Error('down'));
    api.fetchUsers.mockRejectedValue(new Error('down'));
    api.fetchReports.mockRejectedValue(new Error('down'));
    api.fetchHotspots.mockRejectedValue(new Error('down'));
    renderPage();
    expect((await screen.findAllByText('Hotspots could not load')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unavailable').length).toBeGreaterThan(0);
    expect(screen.getByText('User counts could not load')).toBeTruthy();
  });
});
