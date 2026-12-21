import { useState, useEffect, useCallback, useMemo } from 'react';
import { PanelError, SkeletonCards, SkeletonRows } from '../../components/admin';
import { toast } from 'react-hot-toast';
import {
  BarChart3,
  FileText,
  Flame,
  Users,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  MapPin,
} from 'lucide-react';
import { fetchAdminStats, fetchReports, fetchUsers, fetchHotspots } from '../../services/api';
import { severityColor, severityLabel, parseSeverityLevel } from '../../utils/reportLabels.js';
import { barWidthPct } from '../../utils/chartHelpers.js';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

// Civic panel for this page only, matching AdminDashboard,
// ReportManagement and HeatmapControl. The shared AdminPanel and
// KPICard stay untouched.
function CivicPanel({ title, subtitle, icon: Icon, iconClass = 'bg-green-50 text-green-800', children }) {
  return (
    <section className="flex min-w-0 flex-col border border-slate-300 bg-white">
      <div className="border-b border-slate-200 px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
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
      </div>
      <div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">{children}</div>
    </section>
  );
}

export default function Analytics() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalReports: null,
    pendingReports: null,
    approvedReports: null,
    rejectedReports: null,
    activeHotspots: null,
    criticalHotspots: null,
    criticalRiskTierHotspots: null,
    totalUsers: null,
    activeUsers: null,
  });
  const [errors, setErrors] = useState({});
  const [hasLoaded, setHasLoaded] = useState(false);
  const [statsBasis, setStatsBasis] = useState(null);

  const [reports, setReports] = useState([]);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    const requests = {
      stats: fetchAdminStats(),
      // Explicit sample: the reports API returns newest first and
      // defaults to 100, so severity and area charts use this sample.
      reports: fetchReports({ limit: 100 }),
      users: fetchUsers(),
      hotspots: fetchHotspots(),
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
      toast.error('Some analytics data could not load. The affected panels show a retry.');
    }

    const rList = nextErrors.reports ? null : result.reports?.data || [];
    const uList = nextErrors.users ? null : Array.isArray(result.users) ? result.users : [];
    const hList = nextErrors.hotspots ? null : result.hotspots?.data || [];
    const adminStats = nextErrors.stats ? null : result.stats;
    if (rList) setReports(rList);
    setStatsBasis(adminStats ? 'system' : rList ? 'sample' : null);
    const sampleCount = (statuses) =>
      rList
        ? rList.filter((r) => statuses.includes(String(r.status || '').toLowerCase())).length
        : null;
    setStats((prev) => ({
      totalReports: adminStats?.totalReports ?? (rList ? rList.length : prev.totalReports),
      pendingReports: adminStats?.pendingReports ?? sampleCount(['pending']) ?? prev.pendingReports,
      approvedReports: adminStats?.approvedReports ?? sampleCount(['verified', 'validated']) ?? prev.approvedReports,
      rejectedReports: adminStats?.rejectedReports ?? sampleCount(['rejected']) ?? prev.rejectedReports,
      activeHotspots: adminStats?.activeHotspots ?? (hList ? hList.length : prev.activeHotspots),
      criticalHotspots: adminStats?.criticalHotspots ?? prev.criticalHotspots,
      criticalRiskTierHotspots: adminStats?.criticalRiskTierHotspots ?? prev.criticalRiskTierHotspots,
      totalUsers: uList ? uList.length : prev.totalUsers,
      activeUsers: uList ? uList.filter((u) => u.isActive !== false).length : prev.activeUsers,
    }));
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // Severity sample: newest 100 reports, all statuses. Percentages use
  // only reports with a recorded severity as the denominator.
  const severitySample = useMemo(() => {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let withSeverity = 0;
    reports.forEach((r) => {
      const level = parseSeverityLevel(r.severityLevel ?? r.severity);
      if (level) {
        counts[level]++;
        withSeverity++;
      }
    });
    return { counts, withSeverity, sampleSize: reports.length };
  }, [reports]);

  const severityDistribution = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((level) => ({
        label: severityLabel(level),
        count: severitySample.counts[level],
        pct:
          severitySample.withSeverity > 0
            ? Math.round((severitySample.counts[level] / severitySample.withSeverity) * 100)
            : 0,
        color: severityColor(level),
      })),
    [severitySample]
  );

  // Top areas from the same newest-100 sample, grouped by area and
  // city so same-named areas in different cities stay separate. Equal
  // counts share a rank and are listed alphabetically; ties at the
  // cut-off are all shown instead of being silently dropped.
  const topAreas = useMemo(() => {
    const areaMap = new Map();
    reports.forEach((r) => {
      const area = r.areaName || r.area || r.district || 'Unknown area';
      const city = r.city || 'City not recorded';
      const key = `${area}\u0000${city}`;
      const entry = areaMap.get(key) || { area, city, count: 0 };
      entry.count++;
      areaMap.set(key, entry);
    });
    const sorted = [...areaMap.values()].sort(
      (a, b) => b.count - a.count || a.area.localeCompare(b.area) || a.city.localeCompare(b.city)
    );
    const cutoff = sorted[5]?.count;
    const shown = cutoff == null ? sorted : sorted.filter((e, i) => i < 6 || e.count === cutoff);
    let rank = 0;
    return shown.map((entry, i) => {
      if (i === 0 || entry.count !== shown[i - 1].count) rank = i + 1;
      return { ...entry, rank };
    });
  }, [reports]);

  // Compute Average Severity: only over reports that actually have one.
  // Reports without a severity are excluded, never defaulted to 3.
  const avgSeverity = useMemo(() => {
    const withSev = reports.filter(
      (r) => parseSeverityLevel(r.severityLevel ?? r.severity) != null
    );
    if (withSev.length === 0) return null;
    const sum = withSev.reduce(
      (acc, r) => acc + parseSeverityLevel(r.severityLevel ?? r.severity),
      0
    );
    return (sum / withSev.length).toFixed(1);
  }, [reports]);

  const showValue = (value) => (value == null ? 'Unavailable' : value);
  const sampleNote = `Sample: newest ${severitySample.sampleSize} report${severitySample.sampleSize === 1 ? '' : 's'} (API limit 100), all statuses.`;

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Loading analytics.' : Object.keys(errors).length > 0 ? 'Some analytics data could not load.' : 'Analytics loaded.'}
      </p>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b-2 border-green-800 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="shrink-0 border border-slate-200 bg-green-50 p-2 text-green-800">
            <BarChart3 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-widest text-green-800">Administration</p>
            <h1 className="mt-1 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Analytics</h1>
            <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
              Aggregated report and moderation data
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadAnalytics}
          disabled={loading}
          className={`inline-flex min-h-11 items-center gap-2 self-start border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 sm:self-auto ${FOCUS_RING}`}
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-green-800' : ''}`} aria-hidden="true" />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* KPI totals */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading analytics totals" />
      ) : (
        <div
          className="grid grid-cols-1 divide-y divide-slate-200 border border-slate-300 bg-white sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0"
          role="group"
          aria-label="Analytics totals"
        >
          {[
            {
              title: 'Total Submissions',
              value: showValue(stats.totalReports),
              note:
                stats.approvedReports == null
                  ? 'Verified count could not load'
                  : statsBasis === 'sample'
                    ? `${showValue(stats.approvedReports)} verified in the newest-100 sample`
                    : `${showValue(stats.approvedReports)} verified in system`,
              icon: FileText,
              iconClass: 'text-green-800',
            },
            {
              title: 'Average Severity',
              value: errors.reports ? 'Unavailable' : avgSeverity == null ? 'Not recorded' : `${avgSeverity} / 5`,
              note: `Mean of ${severitySample.withSeverity} of ${severitySample.sampleSize} sampled reports with severity recorded, all statuses (newest 100)`,
              icon: Flame,
              iconClass: 'text-amber-800',
            },
            {
              title: 'Active Hotspots',
              value: showValue(stats.activeHotspots),
              note: stats.criticalHotspots == null ? 'Critical count could not load' : `${stats.criticalHotspots} critical by severity, ${stats.criticalRiskTierHotspots ?? 'not recorded'} critical by Thermal Vulnerability Index (TVI)`,
              icon: AlertTriangle,
              iconClass: 'text-red-700',
            },
            {
              title: 'Registered Citizens',
              value: showValue(stats.totalUsers),
              note: stats.activeUsers == null ? 'Active count could not load' : `${stats.activeUsers} active accounts`,
              icon: Users,
              iconClass: 'text-green-800',
            },
          ].map(({ title, value, note, icon: Icon, iconClass }) => (
            <div key={title} className="min-w-0 bg-white p-4 sm:p-5">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                {title}
              </p>
              <p className="mt-1 break-words font-serif text-3xl font-bold text-slate-900">{value}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{note}</p>
            </div>
          ))}
        </div>
      )}

      {/* Analytics Breakdown Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Severity Distribution */}
        <CivicPanel
          title="Severity Level Distribution"
          subtitle={`Counts sum to ${severitySample.withSeverity}, the reports with severity recorded. Percentages use that as the denominator.`}
          icon={Flame}
          iconClass="bg-amber-50 text-amber-800"
        >
          {errors.reports ? (
            <PanelError title="Severity data could not load" onRetry={loadAnalytics} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={5} label="Loading severity distribution" />
          ) : severitySample.withSeverity === 0 ? (
            <p className="border border-dashed border-slate-300 px-4 py-12 text-center text-sm text-slate-600">
              No sampled report has a recorded severity yet. {sampleNote}
            </p>
          ) : (
          <>
          <div className="space-y-4 py-1">
            {severityDistribution.map((item) => (
              <div key={item.label} className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-sm">
                  <span className="font-semibold text-slate-800">{item.label}</span>
                  <span className="font-mono text-slate-600">
                    {item.count} reports ({item.pct}%)
                  </span>
                </div>
                <div
                  className="h-2.5 w-full overflow-hidden border border-slate-200 bg-slate-100"
                  role="progressbar"
                  aria-label={`${item.label}: ${item.count} reports, ${item.pct} percent`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.pct}
                >
                  <div
                    className="h-full transition-all duration-500"
                    style={{
                      width: `${barWidthPct(item.pct)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 border-t border-slate-200 pt-3 text-xs leading-relaxed text-slate-600">
            {sampleNote} {severitySample.sampleSize - severitySample.withSeverity} sampled report
            {severitySample.sampleSize - severitySample.withSeverity === 1 ? ' has' : 's have'} no severity recorded and
            {severitySample.sampleSize - severitySample.withSeverity === 1 ? ' is' : ' are'} excluded from the percentages.
          </p>
          </>
          )}
        </CivicPanel>

        {/* Moderation Status Pipeline */}
        <CivicPanel
          title="Moderation Pipeline Health"
          subtitle={statsBasis === 'sample' ? 'Status counts from the newest-100 report sample, because system totals could not load' : 'Status breakdown of all community reports in the system'}
          icon={CheckCircle}
        >
          {stats.totalReports == null ? (
            <PanelError title="Moderation counts could not load" onRetry={loadAnalytics} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={3} label="Loading moderation pipeline" />
          ) : (
          <>
          <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
            <div className="min-w-0 border border-amber-200 bg-amber-50 p-3 text-center sm:p-3.5">
              <p className="break-words font-serif text-2xl font-bold text-amber-800">{showValue(stats.pendingReports)}</p>
              <p className="mt-0.5 text-xs font-semibold text-amber-900">
                Pending
              </p>
            </div>
            <div className="min-w-0 border border-green-200 bg-green-50 p-3 text-center sm:p-3.5">
              <p className="break-words font-serif text-2xl font-bold text-green-800">{showValue(stats.approvedReports)}</p>
              <p className="mt-0.5 text-xs font-semibold text-green-900">
                Verified
              </p>
            </div>
            <div className="min-w-0 border border-red-200 bg-red-50 p-3 text-center sm:p-3.5">
              <p className="break-words font-serif text-2xl font-bold text-red-700">{showValue(stats.rejectedReports)}</p>
              <p className="mt-0.5 text-xs font-semibold text-red-800">
                Rejected
              </p>
            </div>
          </div>

          <div className="space-y-2.5 border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>Verified share of {statsBasis === 'sample' ? 'sampled reports' : 'all reports'} ({stats.approvedReports ?? 0} of {stats.totalReports ?? 0}):</span>
              <span className="font-bold text-slate-900">
                {stats.totalReports > 0 && stats.approvedReports != null
                  ? Math.round((stats.approvedReports / stats.totalReports) * 100)
                  : 'Not recorded'}
                {stats.totalReports > 0 ? '%' : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>Rejected share ({stats.rejectedReports ?? 0} of {stats.totalReports ?? 0}):</span>
              <span className="font-bold text-slate-900">
                {stats.totalReports > 0 && stats.rejectedReports != null
                  ? Math.round((stats.rejectedReports / stats.totalReports) * 100)
                  : 'Not recorded'}
                {stats.totalReports > 0 ? '%' : ''}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>Waiting for review:</span>
              <span className="font-bold text-amber-800">{showValue(stats.pendingReports)} reports</span>
            </div>
          </div>
          </>
          )}
        </CivicPanel>
      </div>

      {/* Top Reported Geographic Areas */}
      <CivicPanel
        title="Top Reported Geographic Areas"
        subtitle={`Areas with the most reports in the sample. Equal counts share a rank and are listed alphabetically. ${sampleNote}`}
        icon={MapPin}
      >
        {errors.reports ? (
          <PanelError title="Area data could not load" onRetry={loadAnalytics} />
        ) : loading && !hasLoaded ? (
          <SkeletonRows count={3} label="Loading top areas" />
        ) : topAreas.length === 0 ? (
          <p className="border border-dashed border-slate-300 px-4 py-12 text-center text-sm text-slate-600">
            No reports in the sample yet, so there are no areas to rank.
          </p>
        ) : (
          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {topAreas.map(({ area, city, count, rank }) => (
              <li
                key={`${area}-${city}`}
                className="flex min-w-0 items-center justify-between gap-3 border border-slate-300 bg-white p-3.5 transition-colors hover:bg-slate-50"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center border border-green-200 bg-green-50 text-xs font-bold text-green-900">
                    {rank}
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-bold text-slate-900" title={area}>{area}</span>
                    <span className="block break-words text-xs text-slate-600" title={city}>{city}</span>
                  </span>
                </span>
                <span className="shrink-0 border border-green-200 bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">
                  {count} report{count === 1 ? '' : 's'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CivicPanel>
    </div>
  );
}
