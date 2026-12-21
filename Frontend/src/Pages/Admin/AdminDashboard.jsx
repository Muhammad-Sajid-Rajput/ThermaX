import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { PriorityBadge, PanelError, SkeletonCards, SkeletonRows, AllClear } from '../../components/admin';
import { parseSeverityLevel, severityLabel, statusLabel } from '../../utils/reportLabels.js';
import { formatAdminDate } from '../../utils/formatDate.js';
import MapSection from '../../components/dashboard/MapSection';
import { toast } from 'react-hot-toast';
import {
  FileText,
  Users,
  AlertTriangle,
  CheckCircle,
  Eye,
  Activity,
  Flame,
  UserCheck,
  RefreshCw,
  ChevronRight,
} from 'lucide-react';
import { getHotspotColor } from '../../utils/geo/hotspotUtils';
import {
  fetchReports,
  fetchUsers,
  fetchAdminStats,
  fetchHeatmap,
  fetchHotspots,
  fetchEnrichmentFailures,
  retryEnrichmentFailure,
  dismissEnrichmentFailure,
  fetchAdminNotifications,
  markNotificationRead,
} from '../../services/api';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

// Civic panel for this page only. The shared AdminPanel stays untouched for
// the other admin pages, which get their own redesign turn.
function CivicPanel({ title, subtitle, icon: Icon, iconClass = 'bg-green-50 text-green-800', action, actionLabel, onAction, className = '', children }) {
  return (
    <section className={`flex flex-col border border-slate-300 bg-white ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          {Icon && (
            <div className={`shrink-0 border border-slate-200 p-2 ${iconClass}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-serif text-lg font-bold leading-tight text-slate-900">{title}</h2>
            {subtitle && <p className="mt-0.5 break-words text-xs text-slate-600 sm:text-sm">{subtitle}</p>}
          </div>
        </div>
        {action && (
          <button
            type="button"
            onClick={onAction}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1 px-2 text-xs font-semibold text-green-800 underline-offset-4 transition-colors hover:text-green-900 hover:underline sm:text-sm ${FOCUS_RING}`}
          >
            <span>{actionLabel || 'View All'}</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">{children}</div>
    </section>
  );
}

function AdminDashboard() {
  const navigate = useNavigate();

  // Real Stats from Database
  const [stats, setStats] = useState({
    pendingReports: null,
    criticalHotspots: null,
    criticalRiskTierHotspots: null,
    activeHotspots: null,
    totalReports: null,
    approvedReports: null,
    rejectedReports: null,
    totalUsers: null,
    activeUsers: null,
    suspendedUsers: null,
    adminUsers: null,
  });
  const [errors, setErrors] = useState({});
  const [hasLoaded, setHasLoaded] = useState(false);

  // Data states
  const [pendingReports, setPendingReports] = useState([]);
  const [mapHotspots, setMapHotspots] = useState([]);
  const [mapReports, setMapReports] = useState([]);
  const [notShownReports, setNotShownReports] = useState({ notVerified: 0, verifiedNoLocation: 0 });
  const [mapHeatmap, setMapHeatmap] = useState([]);
  const [enrichmentFailures, setEnrichmentFailures] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    const requests = {
      stats: fetchAdminStats(),
      reports: fetchReports({ limit: 100 }),
      users: fetchUsers(),
      hotspots: fetchHotspots(),
      heatmap: fetchHeatmap(),
      failures: fetchEnrichmentFailures(),
      notifications: fetchAdminNotifications(),
    };
    const keys = Object.keys(requests);
    const settled = await Promise.allSettled(Object.values(requests));
    const result = {};
    const nextErrors = {};
    settled.forEach((entry, i) => {
      if (entry.status === 'fulfilled') result[keys[i]] = entry.value;
      else nextErrors[keys[i]] = true;
    });
    setErrors(nextErrors);
    setHasLoaded(true);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Some dashboard data could not load. The affected panels show a retry.');
    }

    if (!nextErrors.failures) {
      setEnrichmentFailures(Array.isArray(result.failures) ? result.failures : []);
    }
    if (!nextErrors.notifications) {
      setNotifications(Array.isArray(result.notifications) ? result.notifications : []);
    }

    const usersList = Array.isArray(result.users) ? result.users : null;
    const rawReports = nextErrors.reports ? null : result.reports?.data || [];
    const pReports = rawReports
      ? rawReports.filter((r) => (r.status || '').toLowerCase() === 'pending')
      : null;
    const hSpots = nextErrors.hotspots ? null : result.hotspots?.data || [];
    const hPoints = nextErrors.heatmap ? null : result.heatmap?.data || [];
    const statsData = nextErrors.stats ? null : result.stats;

    if (rawReports) {
      const formattedReports = rawReports.map((r) => ({
        ...r,
        id: r._id || r.id,
        area: r.areaName || r.area || 'Unknown area',
        severity: parseSeverityLevel(r.severityLevel ?? r.severity),
        coordinates: [
          r.latitude ?? r.location?.lat ?? null,
          r.longitude ?? r.location?.lng ?? null,
        ],
      }));
      const locatableReports = formattedReports.filter(
        (r) =>
          (r.status || '').toLowerCase() === 'verified' &&
          Number.isFinite(r.coordinates[0]) &&
          Number.isFinite(r.coordinates[1])
      );
      const verifiedCount = formattedReports.filter(
        (r) => (r.status || '').toLowerCase() === 'verified'
      ).length;
      setPendingReports(pReports.slice(0, 5));
      setMapReports(locatableReports);
      setNotShownReports({
        notVerified: formattedReports.length - verifiedCount,
        verifiedNoLocation: verifiedCount - locatableReports.length,
      });
    }
    if (hSpots) setMapHotspots(hSpots);
    if (hPoints) setMapHeatmap(hPoints);

    setStats((prev) => ({
      pendingReports: statsData?.pendingReports ?? (pReports ? pReports.length : prev.pendingReports),
      criticalHotspots:
        statsData?.criticalHotspots ??
        (hSpots
          ? hSpots.filter(
              (h) =>
                (h.priority || '').toLowerCase() === 'critical' ||
                (h.riskTier || '').toLowerCase() === 'critical' ||
                Number(h.avgSeverity ?? h.severity) >= 4
            ).length
          : prev.criticalHotspots),
      criticalRiskTierHotspots:
        statsData?.criticalRiskTierHotspots ??
        (hSpots
          ? hSpots.filter((h) => (h.riskTier || '').toLowerCase() === 'critical').length
          : prev.criticalRiskTierHotspots),
      activeHotspots: statsData?.activeHotspots ?? (hSpots ? hSpots.length : prev.activeHotspots),
      totalReports: statsData?.totalReports ?? prev.totalReports,
      approvedReports: statsData?.approvedReports ?? prev.approvedReports,
      rejectedReports: statsData?.rejectedReports ?? prev.rejectedReports,
      totalUsers: usersList ? usersList.length : prev.totalUsers,
      activeUsers: usersList ? usersList.filter((u) => u.isActive !== false).length : prev.activeUsers,
      suspendedUsers: usersList ? usersList.filter((u) => u.isActive === false).length : prev.suspendedUsers,
      adminUsers: usersList
        ? usersList.filter((u) => (u.role || '').toUpperCase() === 'ADMIN').length
        : prev.adminUsers,
    }));
    setLoading(false);
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Phase 4: enrichment dead letters: retry or dismiss, then refresh.
  const handleFailureRetry = async (failureId) => {
    try {
      setActionLoadingId(failureId);
      await retryEnrichmentFailure(failureId);
      toast.success('Report details queued for another try');
      await loadDashboardData();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Retry failed. Please try again.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleFailureDismiss = async (failureId) => {
    try {
      setActionLoadingId(failureId);
      await dismissEnrichmentFailure(failureId);
      toast.success('Failure dismissed');
      await loadDashboardData();
    } catch (err) {
      toast.error(err?.response?.data?.error || 'Dismiss failed. Please try again.');
    } finally {
      setActionLoadingId(null);
    }
  };

  const unreadNotifications = notifications.filter((n) => !n.readAt);

  const handleNotificationClick = async (notif) => {
    try {
      if (!notif.readAt) {
        await markNotificationRead(notif._id);
        setNotifications((prev) =>
          prev.map((n) =>
            n._id === notif._id ? { ...n, readAt: new Date().toISOString() } : n
          )
        );
      }
    } catch (err) {
      console.error('Failed to mark notification read:', err?.response?.status ?? 'network error');
    }
    const report = notif.reportId && typeof notif.reportId === 'object' ? notif.reportId : null;
    const reportRef = report?.reportRef || notif.reportId;
    const targetId = report?._id || notif.reportId;
    navigate('/admin/reports', {
      state: {
        search: reportRef ? String(reportRef) : '',
        highlightReportId: targetId ? String(targetId) : '',
      },
    });
  };

  const priorityRank = (h) => {
    const p = String(h.priority || h.riskTier || '').toLowerCase();
    return p === 'critical' ? 0 : p === 'high' ? 1 : p === 'moderate' ? 2 : p === 'low' ? 3 : 4;
  };
  const sortedHotspots = [...mapHotspots].sort(
    (a, b) =>
      priorityRank(a) - priorityRank(b) ||
      Number(b.tvi ?? -1) - Number(a.tvi ?? -1) ||
      Number(b.avgSeverity ?? b.severity ?? -1) - Number(a.avgSeverity ?? a.severity ?? -1) ||
      Number(b.reportCount ?? -1) - Number(a.reportCount ?? -1)
  );
  const criticalZoneCount = mapHotspots.filter(
    (h) => String(h.priority || h.riskTier || '').toLowerCase() === 'critical'
  ).length;
  const showValue = (value) => (value == null ? 'Unavailable' : value);

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Loading dashboard data.' : Object.keys(errors).length > 0 ? 'Some dashboard data could not load.' : 'Dashboard data loaded.'}
      </p>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b-2 border-green-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-green-800">Administration</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Dashboard</h1>
            {unreadNotifications.length > 0 && (
              <span className="inline-flex items-center gap-1.5 border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800">
                <span className="h-1.5 w-1.5 bg-red-600" aria-hidden="true"></span>
                {unreadNotifications.length} Needs Review
              </span>
            )}
          </div>
          <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
            Heat risk as it stands, the reports waiting for review, and the system behind them
          </p>
        </div>

        <button
          onClick={loadDashboardData}
          disabled={loading}
          className={`inline-flex min-h-11 items-center gap-2 self-start border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 sm:self-auto ${FOCUS_RING}`}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-green-800' : ''}`} aria-hidden="true" />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* KPI cards: skeleton while first load, Unavailable on failure, never a false zero */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading dashboard totals" />
      ) : (
        <div
          className="grid grid-cols-1 divide-y border border-slate-300 bg-white sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0"
          role="group"
          aria-label="Dashboard totals"
        >
          {[
            {
              title: 'PENDING REVIEW',
              value: showValue(stats.pendingReports),
              note:
                stats.pendingReports == null
                  ? 'Could not load. Use Refresh Data to retry.'
                  : stats.pendingReports > 0
                    ? 'Waiting for the automated quality check'
                    : 'Queue clear',
              icon: FileText,
              iconClass: 'text-amber-800',
            },
            {
              title: 'CRITICAL HOTSPOTS (BY SEVERITY)',
              value: showValue(stats.criticalHotspots),
              note:
                stats.activeHotspots == null
                  ? 'Hotspot data could not load.'
                  : `${stats.activeHotspots} total active, ${stats.criticalRiskTierHotspots ?? 'not recorded'} critical by Thermal Vulnerability Index (TVI)`,
              icon: Flame,
              iconClass: 'text-red-700',
            },
            {
              title: 'TOTAL USERS',
              value: showValue(stats.totalUsers),
              note: stats.activeUsers == null ? 'User data could not load.' : `${showValue(stats.activeUsers)} active accounts`,
              icon: Users,
              iconClass: 'text-green-800',
            },
            {
              title: 'TOTAL CITIZEN REPORTS',
              value: showValue(stats.totalReports),
              note: stats.approvedReports == null ? 'Report totals could not load.' : `${stats.approvedReports} verified, all time`,
              icon: Activity,
              iconClass: 'text-slate-700',
            },
          ].map(({ title, value, note, icon: Icon, iconClass }) => (
            <div key={title} className="bg-white p-4 sm:p-5">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Icon className={`h-4 w-4 ${iconClass}`} aria-hidden="true" />
                {title}
              </p>
              <p className="mt-1 font-serif text-3xl font-bold text-slate-900">{value}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{note}</p>
            </div>
          ))}
        </div>
      )}

      {/* Row 2: Map + Hotspots Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Map (2 Cols) */}
        <div className="lg:col-span-2 flex flex-col gap-2">
          {(errors.heatmap || errors.hotspots || errors.reports) && (
            <PanelError
              title="Some map layers could not load"
              message="The map may be missing heat points, hotspots, or report markers. Missing layers are not shown as empty."
              onRetry={loadDashboardData}
            />
          )}
          {loading && !hasLoaded ? (
            <div role="status" aria-label="Loading map" className="h-[540px] animate-pulse border border-slate-300 bg-slate-100 sm:h-[580px] lg:h-150" />
          ) : (
          <div className="flex h-[540px] flex-col overflow-hidden border border-slate-300 bg-white sm:h-[580px] lg:h-150">
          <MapSection
            heatmap={mapHeatmap}
            hotspots={mapHotspots}
            reports={mapReports}
            title="Urban Heat Map: Pakistan"
            initialCenter={[30.3753, 69.3451]}
            initialZoom={5.5}
            showHeatmap={true}
            showHotspots={true}
            showMarkers={true}
          />
          </div>
          )}
          {!errors.reports && (notShownReports.notVerified > 0 || notShownReports.verifiedNoLocation > 0) && (
            <p className="px-1 text-xs text-slate-600">
              Not shown on the map:{' '}
              {[
                notShownReports.notVerified > 0
                  ? `${notShownReports.notVerified} report${notShownReports.notVerified === 1 ? '' : 's'} not verified yet`
                  : null,
                notShownReports.verifiedNoLocation > 0
                  ? `${notShownReports.verifiedNoLocation} verified report${notShownReports.verifiedNoLocation === 1 ? '' : 's'} without location data`
                  : null,
              ]
                .filter(Boolean)
                .join(' and ')}
              .
            </p>
          )}
        </div>

        {/* Hotspots Feed Panel (1 Col) - Perfectly Aligned Height */}
        <div className="lg:col-span-1">
          <CivicPanel
            title="Critical Hotspots"
            subtitle={errors.hotspots ? 'Hotspots could not load' : loading && !hasLoaded ? 'Loading hotspots' : `${mapHotspots.length} active hotspot${mapHotspots.length === 1 ? '' : 's'}, most severe first`}
            icon={Flame}
            iconClass="bg-amber-50 text-amber-800"
            className="h-[540px] sm:h-[580px] lg:h-150 flex flex-col"
          >
            <div className="flex-1 divide-y divide-slate-200 overflow-y-auto pr-1" aria-label="Critical hotspots list, scrollable">
              {errors.hotspots ? (
                <PanelError title="Hotspots could not load" onRetry={loadDashboardData} />
              ) : loading && !hasLoaded ? (
                <SkeletonRows count={4} label="Loading hotspots" />
              ) : mapHotspots.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                  <Flame className="w-10 h-10 stroke-1 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">No Active Hotspots</p>
                  <p className="mt-1 text-xs text-slate-600">
                    No critical heat clusters detected.
                  </p>
                </div>
              ) : (
                sortedHotspots.map((hs, index) => {
                  const priority = hs.priority || hs.riskTier;

                  const stripeColor = getHotspotColor(hs);

                  const areaTitle = hs.area || hs.district || hs.name || hs.city || 'Hotspot Zone';
                  const citySubtitle = hs.city && hs.city.toLowerCase() !== areaTitle.toLowerCase()
                    ? ` • ${hs.city}`
                    : '';

                  return (
                    <button
                      type="button"
                      key={hs.id || hs.clusterId || index}
                      onClick={() => navigate('/admin/heatmap')}
                      aria-label={`View hotspot in ${areaTitle} on the heatmap`}
                      className={`group relative block min-h-11 w-full cursor-pointer overflow-hidden bg-white p-3 pl-4 text-left transition-colors hover:bg-slate-50 ${FOCUS_RING}`}
                    >
                      {/* Clean left accent stripe */}
                      <div
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 top-0 w-1"
                        style={{ background: stripeColor }}
                      />

                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-bold text-slate-900 group-hover:text-green-800" title={areaTitle}>
                            {areaTitle}
                          </p>
                          <p className="break-words text-xs text-slate-600">
                            Hotspot{citySubtitle}
                          </p>
                        </div>
                        <PriorityBadge priority={priority} />
                      </div>

                      <div className="grid grid-cols-2 divide-x divide-slate-200 border border-slate-200 text-center">
                        <div className="px-1 py-1.5">
                          <span className="block text-xs text-slate-600">Average temperature</span>
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {(hs.avgTemperature ?? hs.avgTemp) != null ? `${hs.avgTemperature ?? hs.avgTemp}°C` : 'N/A'}
                          </span>
                        </div>
                        <div className="px-1 py-1.5">
                          <span className="block text-xs text-slate-600">Reports</span>
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {hs.reportCount ?? 'Not recorded'}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Quick summary footer */}
            <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-600">
              <span className="font-medium">
                {errors.hotspots
                  ? 'Critical count unavailable'
                  : `${criticalZoneCount} Critical Risk Zone${criticalZoneCount === 1 ? '' : 's'}${mapHotspots.length > 4 ? ' · scroll the list for all hotspots' : ''}`}
              </span>
              <button
                onClick={() => navigate('/admin/heatmap')}
                className={`inline-flex min-h-11 items-center gap-1 px-2 font-semibold text-green-800 underline-offset-4 transition-colors hover:text-green-900 hover:underline ${FOCUS_RING}`}
              >
                View on Map &rarr;
              </button>
            </div>
          </CivicPanel>
        </div>
      </div>

      {/* Row 3: Operational Governance (Outlier Review Queue + ML Enrichment Failures) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <CivicPanel
              title={`Outlier Review Queue (${unreadNotifications.length} unread)`}
              subtitle="Reports flagged for human review: extreme temperature gaps or failed weather and location details."
              icon={AlertTriangle}
              iconClass="bg-red-50 text-red-700"
              action
              actionLabel="View All Reports"
              onAction={() => navigate('/admin/reports')}
            >
              {errors.notifications ? (
                <PanelError title="Review queue could not load" onRetry={loadDashboardData} />
              ) : loading && !hasLoaded ? (
                <SkeletonRows count={3} label="Loading review queue" />
              ) : notifications.length === 0 ? (
                <AllClear title="No reports need human review" message="Flagged outliers will appear here when the automated quality check finds one." />
              ) : (
              <div className="divide-y divide-slate-200">
                {notifications.slice(0, 5).map((n) => {
                  const report = n.reportId && typeof n.reportId === 'object' ? n.reportId : {};
                  const isUnread = !n.readAt;
                  return (
                    <div
                      key={n._id}
                      className={`flex flex-col justify-between gap-3 border-l-4 py-3 pl-3 sm:flex-row sm:items-center ${
                        isUnread ? 'border-red-600 bg-red-50' : 'border-slate-300 bg-white opacity-80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span
                            className={`border px-2 py-0.5 text-xs font-bold ${
                              n.type === 'extreme_contradiction'
                                ? 'bg-red-100 text-red-800 border border-red-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {n.type === 'extreme_contradiction' ? 'Extreme temperature gap' : 'Report details failed'}
                          </span>
                          {isUnread && (
                            <span className="inline-flex items-center bg-red-700 px-1.5 py-0.5 text-xs font-bold text-white">
                              Needs review
                            </span>
                          )}
                          <span className="text-xs text-slate-600">
                            {formatAdminDate(n.createdAt)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 break-words">
                          {report.city || 'Unknown city'} · Status: {statusLabel(report.status)}
                        </p>
                        <p className="text-xs text-slate-600 break-words mt-0.5">
                          {n.reason || 'Flagged by the automated quality check.'}
                          {n.qcScore != null ? ` · Quality-check score: ${n.qcScore}` : ''}
                        </p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          aria-label={`Review flagged report in ${report.city || 'unknown city'}`}
                          className={`inline-flex min-h-11 items-center bg-green-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-green-900 ${FOCUS_RING}`}
                        >
                          Review &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </CivicPanel>

            <CivicPanel
              title={errors.failures ? 'Report detail failures' : `Report detail failures (${enrichmentFailures.length})`}
              subtitle="Reports where adding weather and location details failed after 3 attempts. They are retried automatically; you can also retry or dismiss now."
              icon={AlertTriangle}
              iconClass="bg-amber-50 text-amber-800"
            >
              {errors.failures ? (
                <PanelError title="Report detail failures could not load" onRetry={loadDashboardData} />
              ) : loading && !hasLoaded ? (
                <SkeletonRows count={3} label="Loading report detail failures" />
              ) : enrichmentFailures.length === 0 ? (
                <AllClear title="No failed report details" message="Every report has its weather and location details, or is still being processed." />
              ) : (
              <div className="divide-y divide-slate-200">
                {enrichmentFailures.map((f) => (
                  <div
                    key={f._id}
                    className="flex flex-col justify-between gap-3 border-l-4 border-amber-600 bg-amber-50 py-3 pl-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 break-words">
                        Report in {f.report?.city || 'unknown city'}
                      </p>
                      <p className="text-xs text-slate-600 break-words">
                        {f.attempts} attempts · {f.lastError} · {formatAdminDate(f.lastAttemptAt)}
                      </p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleFailureRetry(f._id)}
                        disabled={actionLoadingId === f._id}
                        aria-label={`Retry adding details for report in ${f.report?.city || 'unknown city'}`}
                        className={`inline-flex min-h-11 items-center bg-amber-800 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-amber-900 disabled:opacity-50 ${FOCUS_RING}`}
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFailureDismiss(f._id)}
                        disabled={actionLoadingId === f._id}
                        aria-label={`Dismiss detail failure for report in ${f.report?.city || 'unknown city'}`}
                        className={`inline-flex min-h-11 items-center border border-slate-400 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 ${FOCUS_RING}`}
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </CivicPanel>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending review queue panel */}
        <CivicPanel
          title="Pending Review Queue"
          subtitle={stats.pendingReports == null ? 'Pending count could not load' : `${stats.pendingReports} community submission${stats.pendingReports === 1 ? '' : 's'} waiting for the automated quality check`}
          icon={AlertTriangle}
          iconClass="bg-amber-50 text-amber-800"
          action
          actionLabel="View All Reports"
          onAction={() => navigate('/admin/reports')}
        >
          {errors.reports ? (
            <PanelError title="Pending reports could not load" onRetry={loadDashboardData} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={3} label="Loading pending reports" />
          ) : pendingReports.length === 0 ? (
            <div className="border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
              <CheckCircle className="w-10 h-10 text-green-700 mx-auto mb-2" />
              <p className="text-sm text-slate-800 font-bold">Queue is clear</p>
              <p className="mt-0.5 text-xs text-slate-600">
                All community heat reports have been processed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {pendingReports.map((report) => {
                const rId = report._id || report.id;
                const severity = parseSeverityLevel(report.severityLevel ?? report.severity);
                const area = report.areaName || report.area || 'Unknown area';
                const userName = report.user?.fullName || report.userName || 'Citizen';

                return (
                  <div
                    key={rId}
                    className="group flex items-center justify-between gap-3 bg-white py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center border border-slate-200 text-sm font-bold ${
                          severity == null
                            ? 'bg-slate-100 text-slate-600'
                            : severity >= 5
                            ? 'bg-red-100 text-red-700'
                            : severity >= 4
                            ? 'bg-orange-100 text-orange-700'
                            : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {severity == null ? '?' : `L${severity}`}
                      </div>
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-slate-900" title={area}>
                          {area}
                        </p>
                        <p className="break-words text-xs text-slate-600">
                          {severityLabel(severity) || 'Severity not recorded'} · Reported by <span className="font-medium text-slate-700">{userName}</span> • {formatAdminDate(report.createdAt || report.timestamp)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <button
                        type="button"
                        onClick={() =>
                          navigate('/admin/reports', {
                            state: { search: report.reportRef || rId, highlightReportId: rId },
                          })
                        }
                        className={`inline-flex min-h-11 min-w-11 items-center justify-center border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 ${FOCUS_RING}`}
                        title="Inspect Report"
                        aria-label={`Inspect pending report for ${area}`}
                      >
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CivicPanel>

        {/* User Governance */}
        <CivicPanel
          title="User Governance"
          subtitle="Citizen account statistics and directory controls"
          icon={Users}
          iconClass="bg-green-50 text-green-800"
        >
          {errors.users ? (
            <div className="mb-6"><PanelError title="User counts could not load" onRetry={loadDashboardData} /></div>
          ) : loading && !hasLoaded ? (
            <div className="mb-6"><SkeletonRows count={2} label="Loading user counts" /></div>
          ) : (
          <div className="mb-6 grid grid-cols-2 divide-x divide-y border border-slate-300 sm:grid-cols-4 sm:divide-y-0" role="group" aria-label="User counts">
            <div className="bg-white p-4">
              <p className="font-serif text-2xl font-bold text-slate-900">{showValue(stats.totalUsers)}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Total Users
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="font-serif text-2xl font-bold text-green-800">{showValue(stats.activeUsers)}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-green-800">
                Active
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="font-serif text-2xl font-bold text-slate-900">{showValue(stats.adminUsers)}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Admins
              </p>
            </div>
            <div className="bg-white p-4">
              <p className="font-serif text-2xl font-bold text-red-700">{showValue(stats.suspendedUsers)}</p>
              <p className="text-xs font-semibold uppercase tracking-wide text-red-700">
                Suspended
              </p>
            </div>
          </div>
          )}

          <button
            onClick={() => navigate('/admin/users')}
            className={`mt-auto flex min-h-11 w-full items-center justify-center gap-2 bg-green-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-green-900 ${FOCUS_RING}`}
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>Open Users</span>
          </button>
        </CivicPanel>
      </div>
    </div>
  );
}

export default AdminDashboard;
