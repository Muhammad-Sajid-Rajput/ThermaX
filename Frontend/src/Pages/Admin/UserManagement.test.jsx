// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import UserManagement from './UserManagement.jsx';
import { toast } from 'react-hot-toast';

const api = vi.hoisted(() => ({
  fetchUsers: vi.fn(),
  updateUserStatus: vi.fn(),
  updateUserRole: vi.fn(),
}));
vi.mock('../../services/api', () => api);
vi.mock('react-hot-toast', () => {
  const toast = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { toast };
});
vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { _id: 'admin1', fullName: 'Site Admin', role: 'ADMIN' } }),
}));

const users = [
  { _id: 'admin1', fullName: 'Site Admin', email: 'admin@example.com', role: 'ADMIN', isActive: true, createdAt: '2026-01-02T00:00:00Z', updatedAt: '2026-01-03T00:00:00Z' },
  { _id: 'u2', fullName: 'Ayesha Khan', email: 'ayesha@example.com', role: 'USER', isActive: true, createdAt: '2026-02-02T00:00:00Z' },
  { _id: 'u3', fullName: 'Bilal Ahmed', email: 'bilal@example.com', role: 'USER', isActive: false, createdAt: '2026-03-02T00:00:00Z' },
];

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchUsers.mockResolvedValue(users);
  api.updateUserStatus.mockResolvedValue({});
  api.updateUserRole.mockResolvedValue({});
});
afterEach(() => cleanup());

describe('UserManagement civic redesign', () => {
  it('keeps heading, refresh, four totals, filters, table and pagination', async () => {
    render(<UserManagement />);
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeTruthy();
    expect(screen.getByText('Administration')).toBeTruthy();
    expect(screen.getByText('User accounts, access roles, and suspension controls')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Refresh Users/ })).toBeTruthy();

    const totals = screen.getByLabelText('User totals');
    for (const label of ['Total Users', 'Active Accounts', 'Administrators', 'Suspended']) {
      expect(totals.textContent).toContain(label);
    }
    expect(totals.textContent).toContain('3');
    expect(totals.textContent).toContain('2');
    expect(totals.textContent).toContain('1');

    expect(screen.getByLabelText('Search users')).toBeTruthy();
    expect(screen.getByLabelText('Role')).toBeTruthy();
    expect(screen.getByLabelText('Status')).toBeTruthy();
    for (const col of ['User', 'Role', 'Status', 'Joined Date', 'Actions']) {
      expect(screen.getByRole('columnheader', { name: col })).toBeTruthy();
    }
    expect(await screen.findByText('Ayesha Khan')).toBeTruthy();
    expect(screen.getByText('Showing 1 to 3 of 3 users')).toBeTruthy();
    expect(screen.getByText('Page 1 of 1')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous page of users' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Next page of users' }).disabled).toBe(true);
    // contained horizontal scroll on small screens
    expect(screen.getByRole('table').closest('.overflow-x-auto')).toBeTruthy();
    expect(screen.getByRole('table').className).toContain('min-w-[560px]');
  });

  it('filters by search, role and status without calling the API again', async () => {
    render(<UserManagement />);
    await screen.findByText('Ayesha Khan');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'bilal' } });
    expect(screen.queryByText('Ayesha Khan')).toBeNull();
    expect(screen.getByText('Bilal Ahmed')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'ADMIN' } });
    expect(screen.queryByText('Bilal Ahmed')).toBeNull();
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'suspended' } });
    expect(screen.getByText('Bilal Ahmed')).toBeTruthy();
    expect(screen.queryByText('Ayesha Khan')).toBeNull();
    expect(api.fetchUsers).toHaveBeenCalledTimes(1);
  });

  it('shows the honest empty state when no user matches', async () => {
    render(<UserManagement />);
    await screen.findByText('Ayesha Khan');
    fireEvent.change(screen.getByLabelText('Search users'), { target: { value: 'nobody' } });
    expect(screen.getByText('No users match your filters')).toBeTruthy();
    expect(screen.getByText(/Users loaded successfully/)).toBeTruthy();
  });

  it('detail modal keeps account fields and governance actions, confirm before suspend', async () => {
    render(<UserManagement />);
    await screen.findByText('Ayesha Khan');
    fireEvent.click(screen.getByRole('button', { name: 'View account details for Ayesha Khan' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('ayesha@example.com')).toBeTruthy();
    expect(within(dialog).getByText('Account reference:')).toBeTruthy();
    expect(within(dialog).getByText('u2')).toBeTruthy();
    expect(within(dialog).getByText('Registered:')).toBeTruthy();
    expect(within(dialog).getByText('Governance Controls')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Promote to Administrator/ })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /Suspend Account/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm.textContent).toContain('Suspend this account?');
    expect(confirm.textContent).toContain('Ayesha Khan');
    expect(api.updateUserStatus).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Suspend account' }));
    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalledWith('u2', false));
    expect(toast.success).toHaveBeenCalled();
  });

  it('promote asks first and calls the role API only after confirm', async () => {
    render(<UserManagement />);
    await screen.findByText('Bilal Ahmed');
    fireEvent.click(screen.getByRole('button', { name: 'View account details for Bilal Ahmed' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: /Re-activate Account/ })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Promote to Administrator/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm.textContent).toContain('full admin access');
    expect(api.updateUserRole).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Change to Administrator' }));
    await waitFor(() => expect(api.updateUserRole).toHaveBeenCalledWith('u3', 'ADMIN'));
  });

  it('blocks suspending or demoting your own admin account', async () => {
    render(<UserManagement />);
    await screen.findByText('Site Admin');
    fireEvent.click(screen.getByRole('button', { name: 'Suspend account for Site Admin' }));
    expect(toast.error).toHaveBeenCalledWith('You cannot suspend your own administrative account.');
    expect(screen.queryByRole('alertdialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'View account details for Site Admin' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: /Demote to Citizen User/ }));
    expect(toast.error).toHaveBeenCalledWith('You cannot demote your own administrative account.');
    expect(api.updateUserStatus).not.toHaveBeenCalled();
    expect(api.updateUserRole).not.toHaveBeenCalled();
  });

  it('bulk selection shows activate and suspend, confirm names the accounts', async () => {
    render(<UserManagement />);
    await screen.findByText('Ayesha Khan');
    fireEvent.click(screen.getByLabelText('Select account for Ayesha Khan for bulk action'));
    fireEvent.click(screen.getByLabelText('Select account for Bilal Ahmed for bulk action'));
    expect(screen.getByText('2 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm.textContent).toContain('Suspend 2 accounts?');
    expect(confirm.textContent).toContain('Ayesha Khan, Bilal Ahmed');
    expect(api.updateUserStatus).not.toHaveBeenCalled();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Suspend accounts' }));
    await waitFor(() => expect(api.updateUserStatus).toHaveBeenCalledTimes(2));
    expect(api.updateUserStatus).toHaveBeenCalledWith('u2', false);
    expect(api.updateUserStatus).toHaveBeenCalledWith('u3', false);
  });

  it('load failure is an error with retry, not an empty directory', async () => {
    api.fetchUsers.mockRejectedValueOnce(new Error('down'));
    render(<UserManagement />);
    expect(await screen.findByText('Users could not load')).toBeTruthy();
    expect(screen.getByText('This is a load failure, not an empty directory.')).toBeTruthy();
    expect(toast.error).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Ayesha Khan')).toBeTruthy();
  });
});
