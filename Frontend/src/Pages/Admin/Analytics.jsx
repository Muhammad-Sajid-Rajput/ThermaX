import { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminPanel, PanelError, SkeletonCards, SkeletonRows } from '../../components/admin';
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <BarChart3 className="w-6 h-6 text-emerald-600" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Analytics</h1>
          </div>
          <p className="text-sm text-slate-500">
            Aggregated report and moderation data
          </p>
        </div>

        <button
          onClick={loadAnalytics}
          disabled={loading}
          className="inline-flex min-h-10 items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 transition-colors text-xs font-semibold shadow-xs disabled:opacity-50 self-start sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
          <span>Refresh Metrics</span>
        </button>
      </div>

      {/* KPI cards */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading analytics totals" />
      ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Total Submissions
            </span>
            <FileText className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{showValue(stats.totalReports)}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.approvedReports == null
              ? 'Verified count could not load'
              : statsBasis === 'sample'
                ? `${showValue(stats.approvedReports)} verified in the newest-100 sample`
                : `${showValue(stats.approvedReports)} verified in system`}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Average Severity
            </span>
            <Flame className="w-4 h-4 text-orange-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{errors.reports ? 'Unavailable' : avgSeverity == null ? 'Not recorded' : `${avgSeverity} / 5`}</p>
          <p className="text-[11px] text-slate-500 mt-1">Mean of {severitySample.withSeverity} of {severitySample.sampleSize} sampled reports with severity recorded, all statuses (newest 100)</p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Active Hotspots
            </span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{showValue(stats.activeHotspots)}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.criticalHotspots == null ? 'Critical count could not load' : `${stats.criticalHotspots} critical by severity, ${stats.criticalRiskTierHotspots ?? 'not recorded'} critical by Thermal Vulnerability Index (TVI)`}
          </p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Registered Citizens
            </span>
            <Users className="w-4 h-4 text-purple-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900">{showValue(stats.totalUsers)}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.activeUsers == null ? 'Active count could not load' : `${stats.activeUsers} active accounts`}
          </p>
        </div>
      </div>
      )}

      {/* Analytics Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Severity Distribution */}
        <AdminPanel
          title="Severity Level Distribution"
          subtitle={`Counts sum to ${severitySample.withSeverity}, the reports with severity recorded. Percentages use that as the denominator.`}
          icon={Flame}
          iconColor="orange"
        >
          {errors.reports ? (
            <PanelError title="Severity data could not load" onRetry={loadAnalytics} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={5} label="Loading severity distribution" />
          ) : severitySample.withSeverity === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No sampled report has a recorded severity yet. {sampleNote}</p>
          ) : (
          <>
          <div className="space-y-3.5 py-1">
            {severityDistribution.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{item.label}</span>
                  <span className="font-mono text-slate-500">
                    {item.count} reports ({item.pct}%)
                  </span>
                </div>
                <div
                  className="h-2 w-full bg-slate-100 rounded-full overflow-hidden"
                  role="progressbar"
                  aria-label={`${item.label}: ${item.count} reports, ${item.pct} percent`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.pct}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${barWidthPct(item.pct)}%`,
                      backgroundColor: item.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">
            {sampleNote} {severitySample.sampleSize - severitySample.withSeverity} sampled report
            {severitySample.sampleSize - severitySample.withSeverity === 1 ? ' has' : 's have'} no severity recorded and
            {severitySample.sampleSize - severitySample.withSeverity === 1 ? ' is' : ' are'} excluded from the percentages.
          </p>
          </>
          )}
        </AdminPanel>

        {/* Moderation Status Pipeline */}
        <AdminPanel
          title="Moderation Pipeline Health"
          subtitle={statsBasis === 'sample' ? 'Status counts from the newest-100 report sample, because system totals could not load' : 'Status breakdown of all community reports in the system'}
          icon={CheckCircle}
          iconColor="green"
        >
          {stats.totalReports == null ? (
            <PanelError title="Moderation counts could not load" onRetry={loadAnalytics} />
          ) : loading && !hasLoaded ? (
            <SkeletonRows count={3} label="Loading moderation pipeline" />
          ) : (
          <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-5">
            <div className="p-3 sm:p-3.5 rounded-xl bg-amber-50 border border-amber-100 text-center">
              <p className="text-xl font-bold text-amber-700">{showValue(stats.pendingReports)}</p>
              <p className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider mt-0.5">
                Pending
              </p>
            </div>
            <div className="p-3 sm:p-3.5 rounded-xl bg-emerald-50 border border-emerald-100 text-center">
              <p className="text-xl font-bold text-emerald-700">{showValue(stats.approvedReports)}</p>
              <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider mt-0.5">
                Verified
              </p>
            </div>
            <div className="p-3 sm:p-3.5 rounded-xl bg-red-50 border border-red-100 text-center">
              <p className="text-xl font-bold text-red-700">{showValue(stats.rejectedReports)}</p>
              <p className="text-[11px] font-semibold text-red-800 uppercase tracking-wider mt-0.5">
                Rejected
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-600 space-y-2">
            <div className="flex items-center justify-between">
              <span>Verified share of {statsBasis === 'sample' ? 'sampled reports' : 'all reports'} ({stats.approvedReports ?? 0} of {stats.totalReports ?? 0}):</span>
              <span className="font-bold text-slate-900">
                {stats.totalReports > 0 && stats.approvedReports != null
                  ? Math.round((stats.approvedReports / stats.totalReports) * 100)
                  : 'Not recorded'}
                {stats.totalReports > 0 ? '%' : ''}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Rejected share ({stats.rejectedReports ?? 0} of {stats.totalReports ?? 0}):</span>
              <span className="font-bold text-slate-900">
                {stats.totalReports > 0 && stats.rejectedReports != null
                  ? Math.round((stats.rejectedReports / stats.totalReports) * 100)
                  : 'Not recorded'}
                {stats.totalReports > 0 ? '%' : ''}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Waiting for review:</span>
              <span className="font-bold text-amber-700">{showValue(stats.pendingReports)} reports</span>
            </div>
          </div>
          </>
          )}
        </AdminPanel>
      </div>

      {/* Top Reported Geographic Areas */}
      <AdminPanel
        title="Top Reported Geographic Areas"
        subtitle={`Areas with the most reports in the sample. Equal counts share a rank and are listed alphabetically. ${sampleNote}`}
        icon={MapPin}
        iconColor="blue"
      >
        {errors.reports ? (
          <PanelError title="Area data could not load" onRetry={loadAnalytics} />
        ) : loading && !hasLoaded ? (
          <SkeletonRows count={3} label="Loading top areas" />
        ) : topAreas.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            No reports in the sample yet, so there are no areas to rank.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {topAreas.map(({ area, city, count, rank }) => (
              <div
                key={`${area}-${city}`}
                className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors shadow-2xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                    {rank}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-800 break-words" title={area}>{area}</span>
                    <span className="block text-[11px] text-slate-500 break-words" title={city}>{city}</span>
                  </span>
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  {count} report{count === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        )}
      </AdminPanel>
    </div>
  );
}
