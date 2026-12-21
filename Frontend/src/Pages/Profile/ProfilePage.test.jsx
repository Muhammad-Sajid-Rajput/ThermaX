// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProfilePage from './ProfilePage.jsx';

const api = vi.hoisted(() => ({
  fetchMyReports: vi.fn(),
  fetchCurrentUser: vi.fn(),
  deleteAccount: vi.fn(),
}));
vi.mock('../../services/api', () => ({
  ...api,
  formatTimestamp: () => '20 Dec 2026, 2:40 pm',
}));
const auth = vi.hoisted(() => ({
  user: {
    _id: 'u1',
    name: 'Test Citizen',
    email: 'citizen@example.com',
    role: 'USER',
    isEmailVerified: true,
    createdAt: '2026-01-15T10:00:00Z',
    phone: '0300-0000000',
    organization: 'Example Org',
  },
  logout: vi.fn(),
}));
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => auth,
}));
vi.mock('react-hot-toast', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

const reports = [
  { _id: '1', reportRef: 'TX-001', areaName: 'Saddar', city: 'Karachi', category: 'dense_concrete', ambientTemp: 42.4, severityLevel: 4, status: 'verified', createdAt: '2026-12-20T10:00:00Z', isSynthetic: true },
  { _id: '2', areaName: 'Golarchi', city: 'Badin', category: 'lack_of_trees', severityLevel: 3, status: 'pending', createdAt: '2026-12-19T10:00:00Z' },
  { _id: '3', areaName: 'Clifton', city: 'Karachi', severityLevel: 2, status: 'rejected', createdAt: '2026-12-18T10:00:00Z' },
];

const renderPage = () =>
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>
  );

beforeEach(() => {
  api.fetchMyReports.mockResolvedValue({ reports });
  api.fetchCurrentUser.mockResolvedValue(null);
  api.deleteAccount.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('ProfilePage civic redesign', () => {
  it('keeps identity, details, statistics and recent activity', async () => {
    renderPage();
    expect(screen.getByRole('heading', { name: 'My Profile' })).toBeTruthy();
    expect(screen.getByText('Your account')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Back to Dashboard/ })).toBeTruthy();
    expect(screen.getByText('Test Citizen')).toBeTruthy();
    expect(screen.getByText('citizen@example.com')).toBeTruthy();
    expect(screen.getByText('Citizen Contributor')).toBeTruthy();
    expect(screen.getByText('Verified', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText('Member Since')).toBeTruthy();
    expect(screen.getByText('0300-0000000')).toBeTruthy();
    expect(screen.getByText('Example Org')).toBeTruthy();
    expect(screen.getByText('Report Statistics')).toBeTruthy();
    expect(await screen.findByText('TX-001')).toBeTruthy();
    expect(screen.getByText('Saddar, Karachi')).toBeTruthy();
    expect(screen.getByText('Demo data')).toBeTruthy();
    expect(screen.getByText(/42\.4/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /View All \(3\)/ })).toBeTruthy();
    expect(screen.getByText('Recent Report Activity')).toBeTruthy();
  });

  it('delete asks for named confirmation and never runs unconfirmed', async () => {
    renderPage();
    await screen.findByText('TX-001');
    fireEvent.click(screen.getByRole('button', { name: /Delete Account/ }));
    expect(await screen.findByText('Delete your account?')).toBeTruthy();
    expect(screen.getByText(/permanently removed from ThermaX/)).toBeTruthy();
    expect(api.deleteAccount).not.toHaveBeenCalled();
  });

  it('shows honest empty state with first report link', async () => {
    api.fetchMyReports.mockResolvedValue({ reports: [] });
    renderPage();
    expect(await screen.findByText('No reports submitted yet')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Submit First Report/ })).toBeTruthy();
  });

  it('shows load error with retry, not zero statistics', async () => {
    api.fetchMyReports.mockRejectedValue(new Error('offline'));
    renderPage();
    expect(
      await screen.findByText(/report statistics could not be loaded/)
    ).toBeTruthy();
    expect(screen.getByText('Report activity could not be loaded')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBe(2);
    expect(screen.getAllByText('Not available').length).toBe(5);
  });
});
