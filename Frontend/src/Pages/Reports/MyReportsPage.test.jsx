// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import MyReportsPage from './MyReportsPage.jsx';

const api = vi.hoisted(() => ({ fetchMyReports: vi.fn(), deleteMyReport: vi.fn() }));
vi.mock('../../services/api', () => ({
  ...api,
  formatTimestamp: () => '20 Dec 2026, 2:40 pm',
}));
vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const reports = [
  { _id: '1', areaName: 'Saddar', city: 'Karachi', description: 'Very hot street', category: 'dense_concrete', ambientTemp: 42.4, severityLevel: 4, status: 'verified', createdAt: '2026-12-20T10:00:00Z', isSynthetic: true },
  { _id: '2', areaName: 'Golarchi', city: 'Badin', category: 'lack_of_trees', ambientTemp: 40.1, severityLevel: 3, status: 'pending', createdAt: '2026-12-19T10:00:00Z' },
  { _id: '3', areaName: 'Clifton', city: 'Karachi', severityLevel: 2, status: 'rejected', rejectionReason: 'Temperature did not match checks.', createdAt: '2026-12-18T10:00:00Z' },
];

beforeEach(() => {
  api.fetchMyReports.mockResolvedValue({ reports });
  api.deleteMyReport.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('MyReportsPage civic redesign', () => {
  it('keeps heading, counts, filters, policy note and rows', async () => {
    render(<MyReportsPage />);
    expect(await screen.findByRole('heading', { name: 'My Heat Reports' })).toBeTruthy();
    expect(screen.getByText('3 Submissions')).toBeTruthy();
    expect(screen.getByLabelText('Report counts by status')).toBeTruthy();
    expect(screen.getByText(/Only verified reports appear on public maps/)).toBeTruthy();
    expect(screen.getByText('Saddar, Karachi')).toBeTruthy();
    expect(screen.getByText('Demo data')).toBeTruthy();
    expect(screen.getByText(/Level 4/)).toBeTruthy();
    expect(screen.getByText('Temperature did not match checks.')).toBeTruthy();
  });

  it('filters by status and delete needs named confirmation', async () => {
    render(<MyReportsPage />);
    await screen.findByText('Saddar, Karachi');
    fireEvent.click(screen.getAllByRole('button', { name: /Pending/ })[0]);
    expect(screen.queryByText('Saddar, Karachi')).toBeNull();
    expect(screen.getByText('Golarchi, Badin')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Delete pending report for Golarchi/ }));
    expect(await screen.findByText(/remove your submission for/)).toBeTruthy();
    expect(api.deleteMyReport).not.toHaveBeenCalled();
  });

  it('shows honest empty state', async () => {
    api.fetchMyReports.mockResolvedValue({ reports: [] });
    render(<MyReportsPage />);
    expect(await screen.findByText('No reports in this category')).toBeTruthy();
    expect(screen.getByText('You have not submitted any reports yet.')).toBeTruthy();
  });
});
