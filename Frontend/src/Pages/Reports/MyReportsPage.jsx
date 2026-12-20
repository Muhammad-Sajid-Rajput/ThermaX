import { useState, useMemo } from 'react';
import Badge from '../../components/ui/Badge';
import { ErrorState, SkeletonBlocks } from '../../components/ui/DataState';
import { ConfirmDialog } from '../../components/ui/Modal';
import useApiResource from '../../hooks/api/useApiResource';
import { fetchMyReports, deleteMyReport, formatTimestamp } from '../../services/api';
import {
  FileText,
  CheckCircle,
  Clock,
  Trash2,
  AlertTriangle,
  XCircle,
  Flag,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
  STATUS_LABELS,
  SYNTHETIC_LABEL,
  canonicalStatus,
  humaniseCategory,
  isSyntheticReport,
  severityLabel,
  statusLabel,
} from '../../utils/reportLabels.js';

function MyReports() {
  const reportsState = useApiResource(fetchMyReports);
  const data = reportsState.data;
  const [filter, setFilter] = useState('all');
  const [deletingId, setDeletingId] = useState(null);
  const [deleteModal, setDeleteModal] = useState({
    isOpen: false,
    reportId: null,
    reportArea: '',
  });

  const openDeleteModal = (report) => {
    setDeleteModal({
      isOpen: true,
      reportId: report.id,
      reportArea: report.area || 'this area',
    });
  };

  const closeDeleteModal = () => {
    setDeleteModal({ isOpen: false, reportId: null, reportArea: '' });
  };

  const confirmDelete = async () => {
    if (!deleteModal.reportId) return;
    setDeletingId(deleteModal.reportId);
    try {
      await deleteMyReport(deleteModal.reportId);
      toast.success('Report deleted successfully');
      closeDeleteModal();
      reportsState.reload();
    } catch (err) {
      toast.error(err.message || 'Failed to delete report');
    } finally {
      setDeletingId(null);
    }
  };

  // Normalize all reports to standard schema
  const normalizedReports = useMemo(() => {
    const rawList = data?.reports || [];
    return rawList.map((r) => ({
      ...r,
      id: r._id || r.id,
      area: r.areaName || r.area || null,
      // Unknown severity and status stay unknown; never default them.
      severity: r.severityLevel ?? r.severity ?? null,
      status: canonicalStatus(r.status),
      timestamp: r.createdAt || r.timestamp,
      temperature: r.ambientTemp ?? r.temperature ?? null,
      categoryLabel: humaniseCategory(r.category),
    }));
  }, [data]);

  const statusCounts = useMemo(() => {
    return {
      all: normalizedReports.length,
      // 'validated' kept as a legacy alias of 'verified' for old records
      verified: normalizedReports.filter((r) => r.status === 'verified').length,
      pending: normalizedReports.filter((r) => r.status === 'pending').length,
      flagged: normalizedReports.filter((r) => r.status === 'flagged').length,
      rejected: normalizedReports.filter((r) => r.status === 'rejected').length,
    };
  }, [normalizedReports]);

  const filteredReports = useMemo(() => {
    return normalizedReports.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'verified') return r.status === 'verified';
      if (filter === 'pending') return r.status === 'pending';
      if (filter === 'flagged') return r.status === 'flagged';
      if (filter === 'rejected') return r.status === 'rejected';
      return true;
    });
  }, [normalizedReports, filter]);

  const severityVariant = (severity) => {
    if (!severityLabel(severity)) return 'gray';
    if (severity >= 4) return 'critical';
    if (severity === 3) return 'high';
    return 'safe';
  };

  const renderStatusBadge = (status) => {
    const styles = {
      verified: 'bg-green-100 text-green-800 border-green-200',
      flagged: 'bg-amber-100 text-amber-800 border-amber-200',
      rejected: 'bg-red-100 text-red-800 border-red-200',
      pending: 'bg-amber-100 text-amber-800 border-amber-200',
    };
    const icons = { verified: CheckCircle, flagged: Flag, rejected: XCircle, pending: Clock };
    const Icon = icons[status] || Clock;
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border ${styles[status] || 'bg-slate-100 text-slate-700 border-slate-200'}`}
      >
        <Icon className="w-3.5 h-3.5" />
        {statusLabel(status)}
      </span>
    );
  };

  const FOCUS_RING =
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';
  const filters = [
    { key: 'all', label: 'All Reports', count: statusCounts.all, icon: FileText, activeColor: 'bg-slate-900 text-white border-slate-900' },
    { key: 'pending', label: STATUS_LABELS.pending, count: statusCounts.pending, icon: Clock, activeColor: 'bg-amber-700 text-white border-amber-700' },
    { key: 'verified', label: STATUS_LABELS.verified, count: statusCounts.verified, icon: CheckCircle, activeColor: 'bg-green-800 text-white border-green-800' },
    { key: 'flagged', label: STATUS_LABELS.flagged, count: statusCounts.flagged, icon: Flag, activeColor: 'bg-amber-700 text-white border-amber-700' },
    { key: 'rejected', label: STATUS_LABELS.rejected, count: statusCounts.rejected, icon: XCircle, activeColor: 'bg-red-700 text-white border-red-700' },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b-2 border-green-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-800">Your submissions</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">My Heat Reports</h1>
          <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
            Track your submitted heat reports and their review status
          </p>
        </div>
        {data && (
          <div className="flex min-h-11 items-center gap-2 self-start border border-green-200 bg-green-50 px-4 py-2 sm:self-auto">
            <FileText className="h-4 w-4 text-green-800" aria-hidden="true" />
            <span className="text-sm font-semibold text-green-900">
              {normalizedReports.length} {normalizedReports.length === 1 ? 'Submission' : 'Submissions'}
            </span>
          </div>
        )}
      </div>

      {reportsState.loading && !data ? (
        <SkeletonBlocks count={3} />
      ) : reportsState.error ? (
        <ErrorState onRetry={reportsState.reload} />
      ) : data ? (
        <div className="space-y-6">
          <div
            className="grid grid-cols-2 divide-x divide-y border border-slate-300 bg-white sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0"
            role="group"
            aria-label="Report counts by status"
          >
            {filters.map(({ key, label, count }) => (
              <div key={key} className="bg-white p-4 sm:p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{label}</p>
                <p className="mt-1 font-serif text-3xl font-bold text-slate-900">{count}</p>
              </div>
            ))}
          </div>

          <div className="border border-slate-300 bg-white">
            <div className="space-y-4 border-b border-slate-200 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
                {filters.map(({ key, label, count, icon: Icon, activeColor }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    disabled={key !== 'all' && count === 0}
                    aria-pressed={filter === key}
                    className={`flex min-h-11 items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING} ${
                      filter === key ? activeColor : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                    <span className={`ml-1 px-1.5 py-0.5 text-[11px] ${filter === key ? 'bg-white/20' : 'bg-slate-100 text-slate-700'}`}>
                      {count}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex items-start gap-2.5 border border-green-200 bg-green-50 p-3.5 text-xs leading-relaxed text-green-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-green-800" aria-hidden="true" />
                <p>
                  Reports go through quality checks before they appear on public heat maps. A report can be <strong>Pending</strong>, <strong>Verified</strong>, <strong>Flagged</strong> for review, or <strong>Rejected</strong>. Only verified reports appear on public maps.
                </p>
              </div>
            </div>

            {filteredReports.length > 0 ? (
              <ul className="divide-y divide-slate-200">
                {filteredReports.map((report) => (
                  <li key={report.id} className="p-4 sm:p-5">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <p
                            className="min-w-0 truncate text-base font-bold text-slate-900"
                            title={report.area && report.city && report.area !== report.city ? `${report.area}, ${report.city}` : report.area || 'Area not recorded'}
                          >
                            {report.area ? (report.city && report.area !== report.city ? `${report.area}, ${report.city}` : report.area) : 'Area not recorded'}
                          </p>
                          <Badge variant={severityVariant(report.severity)} size="sm" className="shrink-0 font-semibold">
                            {severityLabel(report.severity) || 'Severity not recorded'}
                          </Badge>
                          {isSyntheticReport(report) && (
                            <Badge variant="gray" size="sm" className="shrink-0 font-semibold">{SYNTHETIC_LABEL}</Badge>
                          )}
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                          {report.description || 'No description recorded.'}
                        </p>
                        <p className="mt-2 text-[13px] text-slate-600">
                          {[
                            report.categoryLabel,
                            report.temperature != null && Number.isFinite(Number(report.temperature)) ? `${report.temperature}\u00b0C` : null,
                            `Submitted ${formatTimestamp(report.timestamp)}`,
                          ].filter(Boolean).join(' \u00b7 ')}
                        </p>
                        {report.status === 'rejected' && (
                          <div className="mt-3 flex items-start gap-2.5 border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                            <div>
                              <p className="font-bold">Status: Rejected</p>
                              <p className="mt-0.5 leading-normal text-red-800">
                                {report.rejectionReason || report.moderationReason || report.reviewNote
                                  ? report.rejectionReason || report.moderationReason || report.reviewNote
                                  : 'No rejection reason was recorded for this report. It does not appear on public heat maps.'}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
                        {renderStatusBadge(report.status)}
                        {report.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => openDeleteModal(report)}
                            disabled={deletingId === report.id}
                            className={`inline-flex min-h-11 items-center gap-1 border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 ${FOCUS_RING}`}
                            aria-label={`Delete pending report for ${report.area || 'area not recorded'}`}
                            title="Delete report (only pending reports can be deleted)"
                          >
                            {deletingId === report.id ? (
                              <span className="h-3 w-3 animate-spin rounded-full border-2 border-red-700/30 border-t-red-700" aria-hidden="true" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-12 text-center">
                <FileText className="mx-auto mb-2 h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">No reports in this category</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  {normalizedReports.length === 0 ? 'You have not submitted any reports yet.' : 'Try a different status filter.'}
                </p>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {deleteModal.isOpen && (
        <ConfirmDialog
          title="Delete heat report?"
          message={
            <>
              Are you sure you want to remove your submission for{' '}
              <strong className="text-slate-800">{deleteModal.reportArea}</strong>?
              Only pending reports can be deleted, and this cannot be undone.
            </>
          }
          confirmLabel="Delete report"
          busy={deletingId === deleteModal.reportId}
          busyLabel="Deleting..."
          onClose={closeDeleteModal}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}

export default MyReports;
