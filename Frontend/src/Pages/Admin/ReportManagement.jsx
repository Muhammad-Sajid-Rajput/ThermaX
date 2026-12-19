import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { AdminPanel, StatusBadge, PanelError } from '../../components/admin';
import { parseSeverityLevel, severityLabel, humaniseCategory } from '../../utils/reportLabels.js';
import { toast } from 'react-hot-toast';
import {
  FileText,
  CheckCircle,
  XCircle,
  Eye,
  Search,
  Download,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  MapPin,
  Calendar,
  User,
  Image as ImageIcon,
  Tag,
} from 'lucide-react';
import { fetchReports, fetchReportStats, updateModerationStatus, formatTimestamp } from '../../services/api';
import { csvCell } from '../../utils/csv';
import Modal, { ConfirmDialog } from '../../components/ui/Modal';

function ReportManagement() {
  const location = useLocation();
  const [reports, setReports] = useState([]);
  const [filteredReports, setFilteredReports] = useState([]);
  const [selectedReports, setSelectedReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(null);
  // Reject and bulk-reject ask first, naming the record. Approve stays
  // one click because it is reversible, and its toast offers Undo.
  const [confirmAction, setConfirmAction] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [statsError, setStatsError] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Filters
  const [filters, setFilters] = useState({
    status: 'all',
    search: '',
  });

  const [globalStats, setGlobalStats] = useState(null);

  const flaggedSelectedCount = selectedReports.filter((id) =>
    reports.some((r) => r.id === id && r.status === 'flagged')
  ).length;

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const refreshStats = useCallback(async () => {
    try {
      const s = await fetchReportStats();
      if (s) {
        setGlobalStats({
          total: s.total,
          pending: s.pending,
          validated: s.verified,
          flagged: s.flagged,
          rejected: s.rejected,
        });
      }
      setStatsError(false);
    } catch {
      setStatsError(true);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetchReports({
        status: filters.status === 'all' ? undefined : filters.status,
        limit: 1000,
      });

      const raw = response?.data || [];
      const normalized = raw.map((r) => ({
        ...r,
        id: r._id || r.id,
        area: r.areaName || r.area || r.district || 'Unknown area',
        severity: parseSeverityLevel(r.severityLevel ?? r.severity),
        status: String(r.status || '').toLowerCase(),
        submittedAt: r.createdAt || r.timestamp,
        userName: r.user?.fullName || r.user?.name || r.userName || 'Citizen User',
        userEmail: r.user?.email || r.userEmail || '',
        imageUrl: r.image || (Array.isArray(r.images) ? r.images[0] : null),
        causes: r.causes || r.likelyCauses || [],
      }));

      setReports(normalized);
      setLoadError(false);
      setHasLoaded(true);
      await refreshStats();
    } catch (err) {
      console.error('Failed to load reports:', err);
      toast.error('Reports could not load. The table shows a retry instead of an empty queue.');
      setLoadError(true);
      setHasLoaded(true);
    } finally {
      setLoading(false);
    }
  }, [filters.status, refreshStats]);

  useEffect(() => {
    refreshStats();
  }, [refreshStats]);

  const applyFilters = useCallback(
    (data = reports) => {
      let filtered = [...data];

      if (filters.status !== 'all') {
        filtered = filtered.filter((r) => r.status === filters.status.toLowerCase());
      } else {
        // In the default active queue, exclude rejected reports
        filtered = filtered.filter((r) => r.status !== 'rejected');
      }


      if (filters.search.trim()) {
        const q = filters.search.toLowerCase().trim();
        filtered = filtered.filter(
          (r) =>
            r.id?.toLowerCase().includes(q) ||
            r.reportRef?.toLowerCase().includes(q) ||
            r.area?.toLowerCase().includes(q) ||
            r.userName?.toLowerCase().includes(q) ||
            r.description?.toLowerCase().includes(q)
        );
      }

      setFilteredReports(filtered);
      setCurrentPage(1);
    },
    [reports, filters]
  );

  useEffect(() => {
    if (location.state?.search) {
      setFilters((prev) => ({
        ...prev,
        search: location.state.search,
        status: 'all',
      }));
    }
  }, [location.state]);

  useEffect(() => {
    if (location.state?.highlightReportId && reports.length > 0) {
      const match = reports.find(
        (r) =>
          String(r.id) === String(location.state.highlightReportId) ||
          String(r.reportRef) === String(location.state.highlightReportId)
      );
      if (match) {
        setShowDetailModal(match);
      }
    }
  }, [location.state, reports]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    applyFilters(reports);
  }, [filters.search, applyFilters, reports]);

  // Actions
  const showUndoToast = (message, onUndo) => {
    toast(
      (t) => (
        <span className="flex items-center gap-3 text-sm">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => {
              toast.dismiss(t.id);
              onUndo();
            }}
            className="shrink-0 font-semibold text-emerald-700 underline underline-offset-2"
          >
            Undo
          </button>
        </span>
      ),
      { duration: 8000 }
    );
  };

  const undoApproval = async (reportIds) => {
    try {
      await Promise.all(
        reportIds.map((id) => updateModerationStatus(id, 'flagged'))
      );
      toast.success(
        reportIds.length === 1
          ? 'Approval undone. The report is flagged for review again.'
          : `Approval undone for ${reportIds.length} reports. They are flagged for review again.`
      );
      await loadReports();
      await refreshStats();
      setShowDetailModal((prev) =>
        prev && reportIds.includes(prev.id)
          ? { ...prev, status: 'flagged' }
          : prev
      );
    } catch {
      toast.error('Could not undo the approval. Please try again.');
    }
  };

  const handleReportAction = async (reportId, action) => {
    try {
      setActionLoadingId(reportId);
      // Phase 3 lifecycle vocabulary: verified | flagged | rejected.
      const decision =
        action === 'approve' ? 'verified' : action === 'flag' ? 'flagged' : 'rejected';

      // If rejected, immediately remove from active list in UI
      if (decision === 'rejected') {
        setReports((prev) => prev.filter((r) => r.id !== reportId));
        setFilteredReports((prev) => prev.filter((r) => r.id !== reportId));
      } else {
        setReports((prev) =>
          prev.map((r) => (r.id === reportId ? { ...r, status: decision } : r))
        );
        setFilteredReports((prev) =>
          prev.map((r) => (r.id === reportId ? { ...r, status: decision } : r))
        );
      }

      await updateModerationStatus(reportId, decision);
      if (action === 'approve') {
        showUndoToast('Report verified and published', () =>
          undoApproval([reportId])
        );
      } else {
        toast.success(
          action === 'flag'
            ? 'Report flagged for review'
            : 'Report rejected and removed from active list'
        );
      }
      await loadReports();
      await refreshStats();
      if (showDetailModal && showDetailModal.id === reportId) {
        setShowDetailModal((prev) => ({ ...prev, status: decision }));
      }
    } catch {
      toast.error('Moderation action failed. Please try again.');
      await loadReports();
      await refreshStats();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleBulkAction = async (action) => {
    // Bulk operations apply to flagged outlier reports only.
    const targets = selectedReports.filter((id) =>
      reports.some((r) => r.id === id && r.status === 'flagged')
    );
    if (targets.length === 0) {
      toast.error('Select at least one flagged outlier report.');
      return;
    }
    try {
      setActionLoadingId('bulk');
      const decision =
        action === 'approve' ? 'verified' : action === 'flag' ? 'flagged' : 'rejected';
      await Promise.all(targets.map((id) => updateModerationStatus(id, decision)));
      const label =
        action === 'approve' ? 'verified' : action === 'flag' ? 'flagged' : 'rejected';
      if (action === 'approve') {
        showUndoToast(
          `${targets.length} outlier report(s) verified and published`,
          () => undoApproval(targets)
        );
      } else {
        toast.success(`${targets.length} outlier report(s) ${label}`);
      }
      setSelectedReports([]);
      await loadReports();
      await refreshStats();
    } catch {
      toast.error('Bulk moderation failed.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const toggleReportSelection = (reportId) => {
    setSelectedReports((prev) =>
      prev.includes(reportId) ? prev.filter((id) => id !== reportId) : [...prev, reportId]
    );
  };

  const toggleAllSelection = () => {
    const flaggedItems = currentPageItems.filter((r) => r.status === 'flagged');
    const allFlaggedSelected =
      flaggedItems.length > 0 && flaggedItems.every((r) => selectedReports.includes(r.id));
    if (allFlaggedSelected) {
      setSelectedReports((prev) => prev.filter((id) => !flaggedItems.some((r) => r.id === id)));
    } else {
      setSelectedReports((prev) => [
        ...prev,
        ...flaggedItems.map((r) => r.id).filter((id) => !prev.includes(id)),
      ]);
    }
  };

  // Export CSV (formula-injection guard lives in utils/csv.js, tested).
  const handleExportCSV = () => {
    if (filteredReports.length === 0) {
      toast.error('No reports to export');
      return;
    }
    const headers = ['ID', 'Area', 'Severity', 'Status', 'User', 'Email', 'SubmittedAt'];
    const rows = filteredReports.map((r) => [
      csvCell(r.id),
      csvCell(r.area),
      r.severity ?? '',
      csvCell(r.status),
      csvCell(r.userName),
      csvCell(r.userEmail),
      csvCell(r.submittedAt),
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `thermax-reports-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success('Reports exported to CSV');
  };

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredReports.length / itemsPerPage));
  const currentPageItems = filteredReports.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const stats = globalStats
    ? globalStats
    : hasLoaded && !loadError
      ? {
          total: reports.length,
          pending: reports.filter((r) => r.status === 'pending').length,
          validated: reports.filter((r) => r.status === 'verified').length,
          flagged: reports.filter((r) => r.status === 'flagged').length,
          rejected: reports.filter((r) => r.status === 'rejected').length,
        }
      : null;

  const showStat = (value) => (loading && !hasLoaded ? '…' : value == null ? 'Unavailable' : value);

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Loading reports.' : loadError ? 'Reports could not load.' : 'Reports loaded.'}
      </p>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <FileText className="w-6 h-6 text-emerald-600" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Reports</h1>
          </div>
          <p className="text-sm text-slate-500">
            Verification and flagging run automatically. Manual actions appear only on
            flagged outliers
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            onClick={() => {
              loadReports();
              refreshStats();
            }}
            disabled={loading}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors shadow-xs"
            title="Refresh reports"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          </button>
          <button
            onClick={handleExportCSV}
            disabled={loadError || loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors text-xs font-semibold shadow-xs disabled:bg-slate-200 disabled:text-slate-700 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Real Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5 sm:gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <p className="text-2xl font-bold text-slate-900">{showStat(stats?.total)}</p>
          <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider mt-0.5">
            Total Submissions
          </p>
        </div>
        <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 shadow-xs">
          <p className="text-2xl font-bold text-amber-700">{showStat(stats?.pending)}</p>
          <p className="text-[11px] text-amber-700 font-semibold uppercase tracking-wider mt-0.5">
            Pending Review
          </p>
        </div>
        <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100 shadow-xs">
          <p className="text-2xl font-bold text-emerald-700">{showStat(stats?.validated)}</p>
          <p className="text-[11px] text-emerald-700 font-semibold uppercase tracking-wider mt-0.5">
            Verified
          </p>
        </div>
        <div className="bg-amber-50 rounded-xl p-4 border border-amber-100 shadow-xs">
          <p className="text-2xl font-bold text-amber-700">{showStat(stats?.flagged)}</p>
          <p className="text-[11px] text-amber-700 font-semibold uppercase tracking-wider mt-0.5">
            Flagged
          </p>
        </div>
        <div className="bg-red-50 rounded-xl p-4 border border-red-100 shadow-xs">
          <p className="text-2xl font-bold text-red-700">{showStat(stats?.rejected)}</p>
          <p className="text-[11px] text-red-700 font-semibold uppercase tracking-wider mt-0.5">
            Rejected
          </p>
        </div>
      </div>

      {statsError && !loadError && (
        <p className="text-xs text-slate-500">
          System totals could not load, so the counts above come from the reports loaded here (up to 1,000).
        </p>
      )}

      {/* Filters & Bulk Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-white rounded-xl border border-slate-200 shadow-xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Search */}
          <div className="relative w-full sm:w-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search reports or user..."
              value={filters.search}
              onChange={(e) =>
                setFilters((prev) => ({ ...prev, search: e.target.value }))
              }
              className="pl-9 pr-4 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-600 transition-colors w-full sm:w-60"
            />
          </div>

          {/* Status Filter */}
          <select
            value={filters.status}
            onChange={(e) =>
              setFilters((prev) => ({ ...prev, status: e.target.value }))
            }
            className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium focus:outline-none focus:border-emerald-600 max-w-full"
          >
            <option value="all">Active Queue (Pending, Verified & Flagged)</option>
            <option value="pending">Pending Review Only</option>
            <option value="verified">Verified Only</option>
            <option value="flagged">Flagged Only</option>
            <option value="rejected">Archived / Rejected</option>
          </select>
        </div>

        {/* Bulk Actions (outlier-only): visible when flagged reports are selected */}
        {flaggedSelectedCount > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">
              {flaggedSelectedCount} flagged selected
            </span>
            <button
              onClick={() => handleBulkAction('approve')}
              disabled={actionLoadingId === 'bulk'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors disabled:opacity-50"
            >
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Approve All</span>
            </button>
            <button
              onClick={() =>
                setConfirmAction({
                  kind: 'bulk-reject',
                  areas: reports
                    .filter(
                      (r) =>
                        selectedReports.includes(r.id) &&
                        r.status === 'flagged'
                    )
                    .map((r) => r.area),
                })
              }
              disabled={actionLoadingId === 'bulk'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 transition-colors disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject All</span>
            </button>
          </div>
        )}
      </div>

      {loadError && reports.length > 0 && (
        <PanelError title="Refresh failed, showing the previous reports" message="These reports may be out of date until a refresh succeeds." onRetry={loadReports} />
      )}

      {/* Reports Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 text-xs font-semibold uppercase tracking-wider">
                <th className="py-3 px-4 w-10">
                  <input
                    type="checkbox"
                    checked={
                      currentPageItems.some((r) => r.status === 'flagged') &&
                      currentPageItems
                        .filter((r) => r.status === 'flagged')
                        .every((r) => selectedReports.includes(r.id))
                    }
                    onChange={toggleAllSelection}
                    disabled={!currentPageItems.some((r) => r.status === 'flagged')}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-30 cursor-pointer"
                    title="Select all flagged outliers on this page"
                  />
                </th>
                <th className="py-3 px-4">Location / Area</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Reported By</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {loading ? (
                [...Array(5)].map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7} className="py-4 px-4">
                      <div className="h-6 bg-slate-100 rounded"></div>
                    </td>
                  </tr>
                ))
              ) : loadError && reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-4">
                    <PanelError title="Reports could not load" message="This is a load failure, not an empty queue." onRetry={loadReports} />
                  </td>
                </tr>
              ) : currentPageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <FileText className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="font-semibold text-slate-600 text-sm">No reports match your filters</p>
                    <p className="text-xs text-slate-500 mt-0.5">Reports loaded successfully. Try a different search or status filter.</p>
                  </td>
                </tr>
              ) : (
                currentPageItems.map((r) => {
                  const isCritical = r.severity != null && r.severity >= 5;
                  const isHigh = r.severity === 4;

                  return (
                    <tr key={r.id} className="hover:bg-slate-50/80 transition-colors group">
                      <td className="py-3.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedReports.includes(r.id)}
                          onChange={() => toggleReportSelection(r.id)}
                          disabled={r.status !== 'flagged'}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-20 cursor-pointer"
                          title={
                            r.status === 'flagged'
                              ? 'Select flagged outlier for review'
                              : 'Automatic QC applies; manual actions appear only on flagged outliers'
                          }
                        />
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900 truncate max-w-50">
                            {r.area}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold ${
                            r.severity == null
                              ? 'bg-slate-100 text-slate-600'
                              : isCritical
                              ? 'bg-red-100 text-red-700'
                              : isHigh
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {severityLabel(r.severity) || 'Not recorded'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <StatusBadge status={r.status} size="sm" pulse={r.status === 'pending'} />
                      </td>

                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-800 truncate max-w-37.5">
                          {r.userName}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {formatTimestamp(r.submittedAt)}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setShowDetailModal(r)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors"
                            title="Inspect Details"
                            aria-label={`Inspect report for ${r.area}`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          {/* Manual actions: strict outlier-only (flagged reports) */}
                          {r.status === 'flagged' && (
                            <button
                              onClick={() => handleReportAction(r.id, 'approve')}
                              disabled={actionLoadingId === r.id}
                              className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 transition-colors disabled:opacity-50"
                              title="Verify Flagged Outlier"
                              aria-label={`Approve report for ${r.area}`}
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {r.status === 'flagged' && (
                            <button
                              onClick={() =>
                                setConfirmAction({ kind: 'reject', report: r })
                              }
                              disabled={actionLoadingId === r.id}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors disabled:opacity-50"
                              title="Reject Flagged Outlier"
                              aria-label={`Reject report for ${r.area}`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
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
            Showing {filteredReports.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} to{' '}
            {Math.min(currentPage * itemsPerPage, filteredReports.length)} of {filteredReports.length} reports
          </p>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-600 font-semibold px-2">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Report detail: shared Modal shell, heading names the area */}
      {showDetailModal && (
        <Modal
          title={`Report in ${showDetailModal.area}`}
          description="Citizen observation"
          size="lg"
          onClose={() => setShowDetailModal(null)}
          closeLabel="Close report details"
          footer={
            <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
              {showDetailModal.status === 'flagged' && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      handleReportAction(showDetailModal.id, 'approve')
                    }
                    disabled={actionLoadingId === showDetailModal.id}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                  >
                    <CheckCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Approve report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        kind: 'reject',
                        report: showDetailModal,
                      })
                    }
                    disabled={actionLoadingId === showDetailModal.id}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Reject report</span>
                  </button>
                </>
              )}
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
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Severity</span>
                <div className="mt-1 font-bold text-red-600 text-sm">
                  {severityLabel(showDetailModal.severity) || 'Severity not recorded'}
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 uppercase font-semibold">Status</span>
                <div className="mt-1">
                  <StatusBadge status={showDetailModal.status} size="sm" />
                </div>
              </div>
            </div>

            {/* Photo Evidence if uploaded */}
            {showDetailModal.imageUrl && (
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Uploaded Evidence Photo</span>
                </p>
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-48 flex items-center justify-center">
                  <img
                    src={showDetailModal.imageUrl}
                    alt="Heat evidence"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                </div>
              </div>
            )}

            {/* Report details */}
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                <span className="shrink-0 text-slate-500">Location:</span>
                <span className="min-w-0 break-words text-right font-semibold text-slate-800">{showDetailModal.area}</span>
                </div>
              {showDetailModal.category && (
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                  <span className="shrink-0 text-slate-500">Category:</span>
                  <span className="min-w-0 break-words text-right font-semibold text-slate-800">{humaniseCategory(showDetailModal.category)}</span>
                </div>
              )}
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                <span className="shrink-0 text-slate-500">Reference:</span>
                <span className="min-w-0 break-all text-right font-mono text-[11px] text-slate-700">
                  {showDetailModal.reportRef || showDetailModal.id}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                <span className="shrink-0 text-slate-500">Submitted By:</span>
                <span className="min-w-0 break-all text-right text-slate-700 font-medium">
                  {showDetailModal.userName} {showDetailModal.userEmail ? `(${showDetailModal.userEmail})` : ''}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100">
                <span className="shrink-0 text-slate-500">Submitted At:</span>
                <span className="min-w-0 break-words text-right text-slate-700">{formatTimestamp(showDetailModal.submittedAt)}</span>
              </div>
              {showDetailModal.latitude && showDetailModal.longitude && (
                <div className="flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 font-mono text-[11px]">
                  <span className="shrink-0 text-slate-500">Coordinates:</span>
                  <span className="min-w-0 break-words text-right text-slate-700">
                    {Number(showDetailModal.latitude).toFixed(4)}, {Number(showDetailModal.longitude).toFixed(4)}
                  </span>
                </div>
              )}
            </div>

            {/* Description */}
            {showDetailModal.description && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Observer Notes
                </p>
                <p className="break-words text-slate-700 leading-relaxed text-xs">
                  {showDetailModal.description}
                </p>
              </div>
            )}

            {/* Likely Causes */}
            {Array.isArray(showDetailModal.causes) && showDetailModal.causes.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" />
                  <span>Identified Heat Factors</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {showDetailModal.causes.map((c, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[11px]">
                      {humaniseCategory(c) || c}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {/* Reject confirmation: names the report or the selected areas */}
      {confirmAction && (
        <ConfirmDialog
          title={
            confirmAction.kind === 'bulk-reject'
              ? `Reject ${confirmAction.areas.length} flagged reports?`
              : 'Reject this report?'
          }
          message={
            confirmAction.kind === 'bulk-reject' ? (
              <>
                Reject the flagged reports for 
                <strong className="text-slate-800">
                  {confirmAction.areas.slice(0, 3).join(', ')}
                  {confirmAction.areas.length > 3
                    ? ` and ${confirmAction.areas.length - 3} more`
                    : ''}
                </strong>
                ? They will leave the active queue.
              </>
            ) : (
              <>
                Reject the flagged report for 
                <strong className="text-slate-800">
                  {confirmAction.report.area}
                </strong>
                {confirmAction.report.userName
                  ? ` submitted by ${confirmAction.report.userName}`
                  : ''}
                ? It will leave the active queue.
              </>
            )
          }
          confirmLabel={
            confirmAction.kind === 'bulk-reject'
              ? 'Reject reports'
              : 'Reject report'
          }
          busy={
            confirmAction.kind === 'bulk-reject'
              ? actionLoadingId === 'bulk'
              : actionLoadingId === confirmAction.report.id
          }
          busyLabel="Rejecting..."
          onClose={() => setConfirmAction(null)}
          onConfirm={async () => {
            if (confirmAction.kind === 'bulk-reject') {
              await handleBulkAction('reject');
            } else {
              await handleReportAction(confirmAction.report.id, 'reject');
            }
            setConfirmAction(null);
          }}
        />
      )}
    </div>
  );
}

export default ReportManagement;
