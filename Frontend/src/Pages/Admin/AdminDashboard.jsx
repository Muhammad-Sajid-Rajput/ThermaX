import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { KPICard, AdminPanel, PanelError, SkeletonCards, SkeletonRows, AllClear } from '../../components/admin';
import { parseSeverityLevel, severityLabel, statusLabel, humaniseCategory } from '../../utils/reportLabels.js';
import { formatAdminDate } from '../../utils/formatDate.js';
import MapSection from '../../components/dashboard/MapSection';
import { toast } from 'react-hot-toast';
import {
  FileText,
  Users,
  AlertTriangle,
  CheckCircle,
  Eye,
  Shield,
  Activity,
  Flame,
  UserCheck,
  RefreshCw,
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
      console.error('Failed to mark notification read:', err);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1.5 flex-wrap">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Shield className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
            {unreadNotifications.length > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                {unreadNotifications.length} Needs Review
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500">
            Heat risk as it stands, the reports waiting for review, and the system behind them
          </p>
        </div>

        <button
          onClick={loadDashboardData}
          disabled={loading}
          className="inline-flex min-h-10 items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors text-xs font-semibold shadow-2xs disabled:opacity-50 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* KPI cards: skeleton while first load, Unavailable on failure, never a false zero */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading dashboard totals" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            title="PENDING REVIEW"
            value={showValue(stats.pendingReports)}
            change={
              stats.pendingReports == null
                ? 'Could not load. Use Refresh Data to retry.'
                : stats.pendingReports > 0
                  ? 'Waiting for the automated quality check'
                  : 'Queue clear'
            }
            icon={FileText}
            color="orange"
            glow={stats.pendingReports > 0}
          />
          <KPICard
            title="CRITICAL HOTSPOTS (BY SEVERITY)"
            value={showValue(stats.criticalHotspots)}
            change={
              stats.activeHotspots == null
                ? 'Hotspot data could not load.'
                : `${stats.activeHotspots} total active, ${stats.criticalRiskTierHotspots ?? 'not recorded'} critical by Thermal Vulnerability Index (TVI)`
            }
            icon={Flame}
            color="red"
            glow={stats.criticalHotspots > 0}
          />
          <KPICard
            title="TOTAL USERS"
            value={showValue(stats.totalUsers)}
            change={stats.activeUsers == null ? 'User data could not load.' : `${showValue(stats.activeUsers)} active accounts`}
            icon={Users}
            color="green"
          />
          <KPICard
            title="TOTAL CITIZEN REPORTS"
            value={showValue(stats.totalReports)}
            change={stats.approvedReports == null ? 'Report totals could not load.' : `${stats.approvedReports} verified, all time`}
            icon={Activity}
            color="blue"
          />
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
            <div role="status" aria-label="Loading map" className="h-[540px] sm:h-[580px] lg:h-150 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
          ) : (
          <div className="h-[540px] sm:h-[580px] lg:h-150 flex flex-col overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-white">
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
            <p className="px-1 text-xs text-slate-500">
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
          <AdminPanel
            title="Critical Hotspots"
            subtitle={errors.hotspots ? 'Hotspots could not load' : loading && !hasLoaded ? 'Loading hotspots' : `${mapHotspots.length} active hotspot${mapHotspots.length === 1 ? '' : 's'}, most severe first`}
            icon={Flame}
            iconColor="orange"
            className="h-[540px] sm:h-[580px] lg:h-150 flex flex-col"
          >
            <div className="flex-1 overflow-y-auto space-y-3 pr-1" aria-label="Critical hotspots list, scrollable">
              {errors.hotspots ? (
                <PanelError title="Hotspots could not load" onRetry={loadDashboardData} />
              ) : loading && !hasLoaded ? (
                <SkeletonRows count={4} label="Loading hotspots" />
              ) : mapHotspots.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <Flame className="w-10 h-10 stroke-1 text-slate-300 mb-2" />
                  <p className="text-sm font-semibold text-slate-600">No Active Hotspots</p>
                  <p className="text-xs text-slate-400 mt-1">
                    No critical heat clusters detected.
                  </p>
                </div>
              ) : (
                sortedHotspots.map((hs, index) => {
                  const priority = hs.priority || (hs.riskTier ? hs.riskTier.charAt(0).toUpperCase() + hs.riskTier.slice(1) : 'Priority not recorded');
                  const isCritical = priority.toLowerCase() === 'critical';
                  const isHigh = priority.toLowerCase() === 'high';

                  const badgeClasses = isCritical
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : isHigh
                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                    : priority === 'Priority not recorded'
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';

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
                      className="relative block w-full overflow-hidden p-3 pl-3.5 rounded-xl border border-slate-200 bg-white text-left hover:bg-slate-50/70 hover:border-slate-300 transition-all duration-200 cursor-pointer shadow-2xs group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      {/* Clean left accent stripe */}
                      <div
                        aria-hidden="true"
                        className="absolute left-0 top-0 bottom-0 w-1 transition-all duration-200 group-hover:w-1.5"
                        style={{ background: stripeColor }}
                      />

                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 transition-colors break-words" title={areaTitle}>
                            {areaTitle}
                          </p>
                          <p className="text-[11px] text-slate-500 font-medium break-words">
                            Hotspot{citySubtitle}
                          </p>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${badgeClasses}`}>
                          {priority === 'Priority not recorded' ? priority : humaniseCategory(priority) || priority}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-center">
                        <div className="bg-slate-50 rounded-lg py-1 px-1">
                          <span className="text-[10px] text-slate-400 font-medium block">Average temperature</span>
                          <span className="text-xs font-bold font-mono text-slate-800">
                            {(hs.avgTemperature ?? hs.avgTemp) != null ? `${hs.avgTemperature ?? hs.avgTemp}°C` : 'N/A'}
                          </span>
                        </div>
                        <div className="bg-slate-50 rounded-lg py-1 px-1">
                          <span className="text-[10px] text-slate-400 font-medium block">Reports</span>
                          <span className="text-xs font-bold font-mono text-slate-800">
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
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium">
                {errors.hotspots
                  ? 'Critical count unavailable'
                  : `${criticalZoneCount} Critical Risk Zone${criticalZoneCount === 1 ? '' : 's'}${mapHotspots.length > 4 ? ' · scroll the list for all hotspots' : ''}`}
              </span>
              <button
                onClick={() => navigate('/admin/heatmap')}
                className="text-emerald-600 hover:text-emerald-700 font-semibold inline-flex min-h-10 items-center gap-1 rounded-lg px-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                View on Map &rarr;
              </button>
            </div>
          </AdminPanel>
        </div>
      </div>

      {/* Row 3: Operational Governance (Outlier Review Queue + ML Enrichment Failures) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <AdminPanel
              title={`Outlier Review Queue (${unreadNotifications.length} unread)`}
              subtitle="Reports flagged for human review: extreme temperature gaps or failed weather and location details."
              icon={AlertTriangle}
              iconColor="red"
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
              <div className="space-y-3">
                {notifications.slice(0, 5).map((n) => {
                  const report = n.reportId && typeof n.reportId === 'object' ? n.reportId : {};
                  const isUnread = !n.readAt;
                  return (
                    <div
                      key={n._id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                        isUnread
                          ? 'border-red-300 bg-red-50/70 hover:bg-red-50 hover:border-red-400 shadow-xs'
                          : 'border-slate-200 bg-white hover:bg-slate-50 opacity-80'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1 flex-wrap">
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded uppercase tracking-wider ${
                              n.type === 'extreme_contradiction'
                                ? 'bg-red-100 text-red-800 border border-red-200'
                                : 'bg-amber-100 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {n.type === 'extreme_contradiction' ? 'Extreme temperature gap' : 'Report details failed'}
                          </span>
                          {isUnread && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-red-600 text-white animate-pulse">
                              Needs review
                            </span>
                          )}
                          <span className="text-xs text-slate-500">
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
                          className="inline-flex min-h-10 items-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          Review &rarr;
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              )}
            </AdminPanel>

            <AdminPanel
              title={errors.failures ? 'Report detail failures' : `Report detail failures (${enrichmentFailures.length})`}
              subtitle="Reports where adding weather and location details failed after 3 attempts. They are retried automatically; you can also retry or dismiss now."
              icon={AlertTriangle}
              iconColor="yellow"
            >
              {errors.failures ? (
                <PanelError title="Report detail failures could not load" onRetry={loadDashboardData} />
              ) : loading && !hasLoaded ? (
                <SkeletonRows count={3} label="Loading report detail failures" />
              ) : enrichmentFailures.length === 0 ? (
                <AllClear title="No failed report details" message="Every report has its weather and location details, or is still being processed." />
              ) : (
              <div className="space-y-3">
                {enrichmentFailures.map((f) => (
                  <div
                    key={f._id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-amber-200 bg-amber-50"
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
                        className="inline-flex min-h-10 items-center px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFailureDismiss(f._id)}
                        disabled={actionLoadingId === f._id}
                        aria-label={`Dismiss detail failure for report in ${f.report?.city || 'unknown city'}`}
                        className="inline-flex min-h-10 items-center px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </AdminPanel>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending review queue panel */}
        <AdminPanel
          title="Pending Review Queue"
          subtitle={stats.pendingReports == null ? 'Pending count could not load' : `${stats.pendingReports} community submission${stats.pendingReports === 1 ? '' : 's'} waiting for the automated quality check`}
          icon={AlertTriangle}
          iconColor="orange"
          action
          actionLabel="View All Reports"
          onAction={() => navigate('/admin/reports')}
        >
          {errors.reports ? (
            <PanelError title="Pending reports could not load" onRetry={loadDashboardData} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={3} label="Loading pending reports" />
          ) : pendingReports.length === 0 ? (
            <div className="text-center py-10 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
              <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
              <p className="text-sm text-slate-800 font-bold">Queue is clear</p>
              <p className="text-xs text-slate-500 mt-0.5">
                All community heat reports have been processed.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pendingReports.map((report) => {
                const rId = report._id || report.id;
                const severity = parseSeverityLevel(report.severityLevel ?? report.severity);
                const area = report.areaName || report.area || 'Unknown area';
                const userName = report.user?.fullName || report.userName || 'Citizen';

                return (
                  <div
                    key={rId}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-slate-200/90 hover:border-slate-300 transition-all duration-150 shadow-2xs group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg shrink-0 flex items-center justify-center font-bold text-xs ${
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
                        <p className="text-xs font-bold text-slate-900 break-words" title={area}>
                          {area}
                        </p>
                        <p className="text-[11px] text-slate-500 break-words">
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
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
        </AdminPanel>

        {/* User Governance */}
        <AdminPanel
          title="User Governance"
          subtitle="Citizen account statistics and directory controls"
          icon={Users}
          iconColor="green"
        >
          {errors.users ? (
            <div className="mb-6"><PanelError title="User counts could not load" onRetry={loadDashboardData} /></div>
          ) : loading && !hasLoaded ? (
            <div className="mb-6"><SkeletonRows count={2} label="Loading user counts" /></div>
          ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
              <p className="text-xl font-bold text-slate-900">{showValue(stats.totalUsers)}</p>
              <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider">
                Total Users
              </p>
            </div>
            <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-100">
              <p className="text-xl font-bold text-emerald-700">{showValue(stats.activeUsers)}</p>
              <p className="text-[11px] text-emerald-700 font-semibold uppercase tracking-wider">
                Active
              </p>
            </div>
            <div className="bg-purple-50 rounded-xl p-3 border border-purple-100">
              <p className="text-xl font-bold text-purple-700">{showValue(stats.adminUsers)}</p>
              <p className="text-[11px] text-purple-700 font-semibold uppercase tracking-wider">
                Admins
              </p>
            </div>
            <div className="bg-red-50 rounded-xl p-3 border border-red-100">
              <p className="text-xl font-bold text-red-700">{showValue(stats.suspendedUsers)}</p>
              <p className="text-[11px] text-red-700 font-semibold uppercase tracking-wider">
                Suspended
              </p>
            </div>
          </div>
          )}

          <button
            onClick={() => navigate('/admin/users')}
            className="w-full flex min-h-11 items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors shadow-2xs mt-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Open Users</span>
          </button>
        </AdminPanel>
      </div>
    </div>
  );
}

export default AdminDashboard;
