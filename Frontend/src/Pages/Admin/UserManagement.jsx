import { useState, useEffect, useCallback } from 'react';
import { AdminPanel, StatusBadge, PanelError } from '../../components/admin';
import { toast } from 'react-hot-toast';
import {
  Users,
  Search,
  Shield,
  UserCheck,
  UserX,
  Eye,
  RefreshCw,
  Mail,
  Calendar,
  FileText,
  Ban,
  CheckCircle,
  UserCog,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import {
  fetchUsers,
  updateUserStatus,
  updateUserRole,
} from '../../services/api';
import { formatAdminDate, formatAdminDateTime } from '../../utils/formatDate.js';
import { useAuth } from '../../context/AuthContext';
import Modal, { ConfirmDialog } from '../../components/ui/Modal';

function UserManagement() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [filteredUsers, setFilteredUsers] = useState([]);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDetailModal, setShowDetailModal] = useState(null);
  const [actionInProgress, setActionInProgress] = useState(false);
  // Every account action asks first through the shared confirmation,
  // naming the account instead of a native window.confirm.
  const [confirmAction, setConfirmAction] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Filters
  const [filters, setFilters] = useState({
    role: 'all',
    status: 'all',
    search: '',
  });

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchUsers();
      const normalized = (data || []).map((u) => ({
        ...u,
        id: u._id || u.id,
        name: u.fullName || u.name || 'ThermaX User',
        role: (u.role || 'USER').toUpperCase(),
        status: u.isActive === false ? 'suspended' : 'active',
        joinDate: u.createdAt,
        lastActive: u.updatedAt || u.createdAt,
      }));
      setUsers(normalized);
      setLoadError(false);
      setHasLoaded(true);
      // Client-side filters are applied by the effect below which watches
      // `users`, calling applyFilters here directly would capture a stale
      // closure over `filters` (exhaustive-deps).
    } catch (err) {
      console.error('Failed to load users:', err);
      toast.error('Users could not load. The table shows a retry instead of an empty directory.');
      setLoadError(true);
      setHasLoaded(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const applyFilters = useCallback(
    (data = users) => {
      let result = [...data];

      if (filters.role !== 'all') {
        result = result.filter(
          (u) => (u.role || '').toUpperCase() === filters.role.toUpperCase()
        );
      }

      if (filters.status !== 'all') {
        result = result.filter((u) => u.status === filters.status);
      }

      if (filters.search.trim()) {
        const query = filters.search.toLowerCase().trim();
        result = result.filter(
          (u) =>
            u.name?.toLowerCase().includes(query) ||
            u.email?.toLowerCase().includes(query) ||
            u.id?.toLowerCase().includes(query)
        );
      }

      setFilteredUsers(result);
      setCurrentPage(1);
    },
    [users, filters]
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    applyFilters(users);
  }, [filters, applyFilters, users]);

  // Actions
  const isCurrentAdmin = (id) => {
    return Boolean(
      currentUser &&
      (id === currentUser._id || id === currentUser.id || id === currentUser.userId)
    );
  };

  const requestUserStatusToggle = (targetUser, targetActive) => {
    const userId = targetUser.id || targetUser._id;
    if (!targetActive && isCurrentAdmin(userId)) {
      toast.error('You cannot suspend your own administrative account.');
      return;
    }
    const actionWord = targetActive ? 'Activate' : 'Suspend';
    setConfirmAction({
      title: `${actionWord} this account?`,
      message: (
        <>
          {actionWord} the account for{' '}
          <strong className="text-slate-800">{targetUser.name}</strong>{' '}
          (<span className="break-all">{targetUser.email}</span>)?
          {targetActive
            ? ' They will be able to sign in again.'
            : ' They will not be able to sign in while suspended.'}
        </>
      ),
      confirmLabel: `${actionWord} account`,
      busyLabel: targetActive ? 'Activating...' : 'Suspending...',
      destructive: !targetActive,
      run: () => handleUserStatusToggle(userId, targetActive),
    });
  };

  const handleUserStatusToggle = async (userId, targetActive) => {

    try {
      setActionInProgress(true);
      await updateUserStatus(userId, targetActive);
      toast.success(
        `User ${targetActive ? 'activated' : 'suspended'} successfully.`
      );
      await loadUsers();
      if (showDetailModal && (showDetailModal.id === userId || showDetailModal._id === userId)) {
        setShowDetailModal((prev) => ({
          ...prev,
          status: targetActive ? 'active' : 'suspended',
          isActive: targetActive,
        }));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update user status.');
    } finally {
      setActionInProgress(false);
    }
  };

  const requestUserRoleChange = (targetUser, targetRole) => {
    const userId = targetUser.id || targetUser._id;
    if (targetRole !== 'ADMIN' && isCurrentAdmin(userId)) {
      toast.error('You cannot demote your own administrative account.');
      return;
    }
    const roleLabel = targetRole === 'ADMIN' ? 'Administrator' : 'Citizen User';
    setConfirmAction({
      title: `Change role to ${roleLabel}?`,
      message: (
        <>
          Change the role of{' '}
          <strong className="text-slate-800">{targetUser.name}</strong>{' '}
          (<span className="break-all">{targetUser.email}</span>) to{' '}
          {roleLabel}?
          {targetRole === 'ADMIN'
            ? ' They will gain full admin access.'
            : ' They will lose admin access.'}
        </>
      ),
      confirmLabel: `Change to ${roleLabel}`,
      busyLabel: 'Changing role...',
      destructive: targetRole !== 'ADMIN',
      run: () => handleUserRoleChange(userId, targetRole),
    });
  };

  const handleUserRoleChange = async (userId, targetRole) => {

    try {
      setActionInProgress(true);
      await updateUserRole(userId, targetRole);
      toast.success(`User role changed to ${targetRole === 'ADMIN' ? 'Administrator' : 'Citizen User'}.`);
      await loadUsers();
      if (showDetailModal && (showDetailModal.id === userId || showDetailModal._id === userId)) {
        setShowDetailModal((prev) => ({
          ...prev,
          role: targetRole,
        }));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to change user role.');
    } finally {
      setActionInProgress(false);
    }
  };

  const requestBulkAction = (targetActive) => {
    if (selectedUsers.length === 0) return;
    if (!targetActive && selectedUsers.some(isCurrentAdmin)) {
      toast.error('Your own account is selected. Remove yourself before bulk suspension.');
      return;
    }
    const actionWord = targetActive ? 'Activate' : 'Suspend';
    const selected = users.filter((u) => selectedUsers.includes(u.id));
    const names = selected.slice(0, 3).map((u) => u.name).join(', ');
    const more =
      selected.length > 3 ? ` and ${selected.length - 3} more` : '';
    setConfirmAction({
      title: `${actionWord} ${selectedUsers.length} accounts?`,
      message: (
        <>
          {actionWord} the accounts for{' '}
          <strong className="text-slate-800">
            {names}
            {more}
          </strong>
          ?
          {targetActive
            ? ' They will be able to sign in again.'
            : ' They will not be able to sign in while suspended.'}
        </>
      ),
      confirmLabel: `${actionWord} accounts`,
      busyLabel: targetActive ? 'Activating...' : 'Suspending...',
      destructive: !targetActive,
      run: () => handleBulkAction(targetActive),
    });
  };

  const handleBulkAction = async (targetActive) => {

    try {
      setActionInProgress(true);
      await Promise.all(
        selectedUsers.map((id) => updateUserStatus(id, targetActive))
      );
      toast.success(
        `${selectedUsers.length} user(s) ${targetActive ? 'activated' : 'suspended'}.`
      );
      setSelectedUsers([]);
      await loadUsers();
    } catch {
      toast.error('Bulk update failed.');
    } finally {
      setActionInProgress(false);
    }
  };

  const toggleUserSelection = (userId) => {
    setSelectedUsers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const toggleAllSelection = () => {
    if (selectedUsers.length === currentPageItems.length) {
      setSelectedUsers([]);
    } else {
      setSelectedUsers(currentPageItems.map((u) => u.id));
    }
  };

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / itemsPerPage));
  const currentPageItems = filteredUsers.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const stats = {
    total: users.length,
    active: users.filter((u) => u.status === 'active').length,
    suspended: users.filter((u) => u.status === 'suspended').length,
    admins: users.filter((u) => u.role === 'ADMIN').length,
  };

  const getRoleBadge = (role) => {
    if (role === 'ADMIN') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-700 border border-purple-200">
          <Shield className="w-3 h-3 text-purple-600" />
          Admin
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
        <UserCheck className="w-3 h-3 text-slate-500" />
        User
      </span>
    );
  };

  const showStat = (value) => (loading && !hasLoaded ? '…' : loadError && !hasLoaded ? 'Unavailable' : value);

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Loading users.' : loadError ? 'Users could not load.' : 'Users loaded.'}
      </p>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-6 h-6 text-emerald-600" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Users</h1>
          </div>
          <p className="text-sm text-slate-500">
            User accounts, access roles, and suspension controls
          </p>
        </div>

        <button
          onClick={loadUsers}
          disabled={loading}
          className="inline-flex min-h-10 items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors text-xs font-semibold shadow-xs disabled:opacity-50 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh Users</span>
        </button>
      </div>

      {/* Real Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <p className="text-2xl font-bold text-slate-900">{showStat(stats.total)}</p>
          <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider mt-0.5">
            Total Users
          </p>
        </div>
        <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100 shadow-xs">
          <p className="text-2xl font-bold text-emerald-700">{showStat(stats.active)}</p>
          <p className="text-[11px] text-emerald-700 font-semibold uppercase tracking-wider mt-0.5">
            Active Accounts
          </p>
        </div>
        <div className="bg-purple-50 rounded-xl p-4 border border-purple-100 shadow-xs">
          <p className="text-2xl font-bold text-purple-700">{showStat(stats.admins)}</p>
          <p className="text-[11px] text-purple-700 font-semibold uppercase tracking-wider mt-0.5">
            Administrators
          </p>
        </div>
        <div className="bg-red-50 rounded-xl p-4 border border-red-100 shadow-xs">
          <p className="text-2xl font-bold text-red-700">{showStat(stats.suspended)}</p>
          <p className="text-[11px] text-red-700 font-semibold uppercase tracking-wider mt-0.5">
            Suspended
          </p>
        </div>
      </div>

      {/* Filters & Bulk Actions: controls fill the card width */}
      <div className="flex flex-wrap items-end justify-between gap-4 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div className="grid w-full flex-1 gap-3 sm:grid-cols-3 xl:grid-cols-[minmax(240px,1fr)_minmax(160px,auto)_minmax(160px,auto)]">
          <div className="flex flex-col gap-1">
            <label htmlFor="user-search" className="text-xs font-semibold text-slate-600">
              Search users
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
              <input
                id="user-search"
                type="search"
                placeholder="Name or email"
                value={filters.search}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, search: e.target.value }))
                }
                className="min-h-10 w-full rounded-lg bg-slate-50 border border-slate-200 pl-9 pr-4 py-2 text-sm text-slate-900 placeholder-slate-500 focus:outline-none focus:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="user-role-filter" className="text-xs font-semibold text-slate-600">
              Role
            </label>
            <select
              id="user-role-filter"
              value={filters.role}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, role: e.target.value }))
              }
              className="min-h-10 w-full rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-700 font-medium focus:outline-none focus:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <option value="all">All Roles</option>
              <option value="USER">Citizens</option>
              <option value="ADMIN">Admins</option>
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="user-status-filter" className="text-xs font-semibold text-slate-600">
              Status
            </label>
            <select
              id="user-status-filter"
              value={filters.status}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, status: e.target.value }))
              }
              className="min-h-10 w-full rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-700 font-medium focus:outline-none focus:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="suspended">Suspended Only</option>
            </select>
          </div>
        </div>

        {/* Bulk Actions */}
        {selectedUsers.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              {selectedUsers.length} selected
            </span>
            <button
              onClick={() => requestBulkAction(true)}
              disabled={actionInProgress}
              className="inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Activate</span>
            </button>
            <button
              onClick={() => requestBulkAction(false)}
              disabled={actionInProgress}
              className="inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <UserX className="w-3.5 h-3.5" />
              <span>Suspend</span>
            </button>
          </div>
        )}
      </div>

      {loadError && users.length > 0 && (
        <PanelError title="Refresh failed, showing the previous users" message="These users may be out of date until a refresh succeeds." onRetry={loadUsers} />
      )}

      {/* Users Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left">
            <caption className="sr-only">
              User accounts. Name, status and actions stay visible on small screens; role and joined date appear on wider screens and in each account detail. Checkboxes select accounts for bulk activate or suspend.
            </caption>
            <colgroup>
              <col className="w-11" />
              <col className="w-[38%]" />
              <col className="hidden w-[16%] md:table-column" />
              <col className="w-[16%]" />
              <col className="hidden w-[16%] lg:table-column" />
              <col className="w-40" />
            </colgroup>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th scope="col" className="py-3 px-4">
                  <input
                    type="checkbox"
                    checked={
                      selectedUsers.length === currentPageItems.length &&
                      currentPageItems.length > 0
                    }
                    onChange={toggleAllSelection}
                    aria-label="Select all user accounts on this page for bulk action"
                    className="h-5 w-5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                  />
                </th>
                <th scope="col" className="py-3 px-4">User</th>
                <th scope="col" className="hidden py-3 px-4 md:table-cell">Role</th>
                <th scope="col" className="py-3 px-4">Status</th>
                <th scope="col" className="hidden py-3 px-4 lg:table-cell">Joined Date</th>
                <th scope="col" className="sticky right-0 bg-slate-50 py-3 px-4 text-right shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={6} className="py-4 px-4">
                      <div className="h-6 bg-slate-100 rounded"></div>
                    </td>
                  </tr>
                ))
              ) : loadError && users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-4">
                    <PanelError title="Users could not load" message="This is a load failure, not an empty directory." onRetry={loadUsers} />
                  </td>
                </tr>
              ) : currentPageItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Users className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600 text-sm">No users match your filters</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Users loaded successfully. Try resetting your search or role filters.
                    </p>
                  </td>
                </tr>
              ) : (
                currentPageItems.map((u) => {
                  return (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedUsers.includes(u.id)}
                          onChange={() => toggleUserSelection(u.id)}
                          aria-label={`Select account for ${u.name} for bulk action`}
                          className="h-5 w-5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-600 cursor-pointer"
                        />
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            aria-hidden="true"
                            className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs shrink-0"
                          >
                            {(u.name || 'U')
                              .trim()
                              .split(/\s+/)
                              .slice(0, 2)
                              .map((part) => part.charAt(0).toUpperCase())
                              .join('') || 'U'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 break-words" title={u.name}>
                              {u.name}
                            </p>
                            <p className="text-xs text-slate-600 break-all" title={u.email}>
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="hidden py-3.5 px-4 md:table-cell">{getRoleBadge(u.role)}</td>

                      <td className="py-3.5 px-4">
                        <StatusBadge
                          status={u.status}
                          size="sm"
                          pulse={u.status === 'active'}
                        />
                      </td>

                      <td className="hidden whitespace-nowrap py-3.5 px-4 text-slate-600 lg:table-cell" title={formatAdminDateTime(u.joinDate)}>
                        {formatAdminDate(u.joinDate)}
                      </td>

                      <td className="sticky right-0 bg-white py-3.5 px-4 text-right shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowDetailModal(u)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                            title="View Account Details"
                            aria-label={`View account details for ${u.name}`}
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                            <span>Details</span>
                          </button>

                          {u.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => requestUserStatusToggle(u, false)}
                              disabled={actionInProgress}
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                              title={`Suspend account for ${u.name}`}
                              aria-label={`Suspend account for ${u.name}`}
                            >
                              <Ban className="w-4 h-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => requestUserStatusToggle(u, true)}
                              disabled={actionInProgress}
                              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                              title={`Activate account for ${u.name}`}
                              aria-label={`Activate account for ${u.name}`}
                            >
                              <CheckCircle className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 border-t border-slate-200 bg-slate-50/50">
          <p className="text-xs text-slate-500 font-medium">
            Showing {filteredUsers.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
            {Math.min(currentPage * itemsPerPage, filteredUsers.length)} of {filteredUsers.length} users
          </p>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              aria-label="Previous page of users"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs text-slate-600 font-semibold px-2">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              aria-label="Next page of users"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* User detail: shared Modal shell scrolls on short screens
          instead of clipping, heading is the account name */}
      {showDetailModal && (
        <Modal
          title={showDetailModal.name}
          description={
            <span className="break-all">{showDetailModal.email}</span>
          }
          onClose={() => setShowDetailModal(null)}
          closeLabel="Close account details"
          footer={
            <div className="flex justify-end">
              <button
                type="button"
                data-autofocus
                onClick={() => setShowDetailModal(null)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
              >
                Close
              </button>
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100">
              <div>
                <p className="text-[11px] text-slate-400 font-semibold uppercase">Role</p>
                <div className="mt-1">{getRoleBadge(showDetailModal.role)}</div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-slate-400 font-semibold uppercase">Status</p>
                <div className="mt-1">
                  <StatusBadge
                    status={showDetailModal.status}
                    size="sm"
                    pulse={showDetailModal.status === 'active'}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100">
                <span className="text-slate-500 shrink-0">Account reference:</span>
                <span className="min-w-0 font-mono text-slate-700 break-all text-right">{showDetailModal.id}</span>
              </div>
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                <span className="shrink-0 text-slate-500">Registered:</span>
                <span className="min-w-0 break-words text-right text-slate-700">{formatAdminDateTime(showDetailModal.joinDate)}</span>
              </div>
              <div className="flex items-start justify-between gap-3 py-1.5">
                <span className="shrink-0 text-slate-500">Account status:</span>
                <span
                  className={`min-w-0 break-words text-right font-semibold ${
                    showDetailModal.status === 'active'
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {showDetailModal.status === 'active' ? 'Active' : 'Suspended'}
                </span>
              </div>
            </div>

            {/* Governance Actions */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-2">
                Governance Controls
              </p>

              {showDetailModal.role === 'ADMIN' ? (
                <button
                  onClick={() => requestUserRoleChange(showDetailModal, 'USER')}
                  disabled={actionInProgress}
                  className="w-full flex items-center justify-center gap-1.5 min-h-11 px-3 py-2.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-semibold hover:bg-amber-100 transition-colors disabled:opacity-50"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                  <span>Demote to Citizen User</span>
                </button>
              ) : (
                <button
                  onClick={() => requestUserRoleChange(showDetailModal, 'ADMIN')}
                  disabled={actionInProgress}
                  className="w-full flex items-center justify-center gap-1.5 min-h-11 px-3 py-2.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 font-semibold hover:bg-purple-100 transition-colors disabled:opacity-50"
                >
                  <Shield className="w-3.5 h-3.5 text-purple-600" />
                  <span>Promote to Administrator</span>
                </button>
              )}

              {showDetailModal.status === 'active' ? (
                <button
                  onClick={() => requestUserStatusToggle(showDetailModal, false)}
                  disabled={actionInProgress}
                  className="w-full flex items-center justify-center gap-1.5 min-h-11 px-3 py-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200 font-semibold hover:bg-red-100 transition-colors disabled:opacity-50"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>Suspend Account</span>
                </button>
              ) : (
                <button
                  onClick={() => requestUserStatusToggle(showDetailModal, true)}
                  disabled={actionInProgress}
                  className="w-full flex items-center justify-center gap-1.5 min-h-11 px-3 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors shadow-xs disabled:opacity-50"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  <span>Re-activate Account</span>
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Account action confirmation, naming the account */}
      {confirmAction && (
        <ConfirmDialog
          title={confirmAction.title}
          message={confirmAction.message}
          confirmLabel={confirmAction.confirmLabel}
          busyLabel={confirmAction.busyLabel}
          destructive={confirmAction.destructive}
          busy={actionInProgress}
          onClose={() => setConfirmAction(null)}
          onConfirm={async () => {
            await confirmAction.run();
            setConfirmAction(null);
          }}
        />
      )}
    </div>
  );
}

export default UserManagement;
