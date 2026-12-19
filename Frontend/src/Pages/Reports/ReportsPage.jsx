import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import MapSection from '../../components/dashboard/MapSection';
import { ErrorState, SkeletonBlocks } from '../../components/ui/DataState';
import Panel from '../../components/ui/Panel';
import SectionHeading from '../../components/ui/SectionHeading';
import { fetchReportsCenter, formatTimestamp } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  SYNTHETIC_LABEL,
  canonicalStatus,
  humaniseCategory,
  isSyntheticReport,
  severityLabel,
  statusLabel,
} from '../../utils/reportLabels.js';
import {
  Flame,
  MapPin,
  AlertTriangle,
  CheckCircle,
  Clock,
  XCircle,
  ArrowRight,
  ThermometerSun,
  FileText,
} from 'lucide-react';
// Status icons keyed by the shared lifecycle vocabulary
// (utils/reportLabels.js); labels come from statusLabel there.
const STATUS_ICON = { verified: CheckCircle, pending: Clock, flagged: AlertTriangle, rejected: XCircle };
const STATUS_COLOR = {
  verified: 'text-green-700',
  pending: 'text-amber-700',
  flagged: 'text-orange-700',
  rejected: 'text-red-700',
};
// ── Stat bubble ───────────────────────────────────────────────────────────────
const StatBubble = ({ label, value, icon: Icon, color = 'text-slate-700' }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 gap-1">
    <Icon className={`w-5 h-5 ${color} mb-0.5`} />
    <p className={`text-lg font-bold ${color}`}>{value}</p>
    <p className="text-xs text-slate-500">{label}</p>
  </div>
);
// ── Main component ────────────────────────────────────────────────────────────
function ReportsPage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    fetchReportsCenter()
      .then((result) => {
        // Only a total failure is a page error; partial failures are
        // shown per section so they are not mistaken for empty data.
        if (result.errors?.reports && result.errors?.hotspots && result.errors?.heatmap) {
          setLoadError(true);
        } else {
          setData(result);
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reports = data?.reports ?? [];
  const hotspots = data?.hotspots ?? [];
  const severityValues = reports
    .map((r) => Number(r.severityLevel ?? r.severity))
    .filter((v) => Number.isFinite(v) && v >= 1 && v <= 5);
  const sortedReports = [...reports].sort((a, b) => {
    const time = (r) => {
      const t = new Date(r.createdAt || r.timestamp || '').getTime();
      return Number.isNaN(t) ? -Infinity : t;
    };
    return time(b) - time(a);
  });
  const lastUpdatedDate = data?.lastUpdated ? new Date(data.lastUpdated) : null;
  const hasLastUpdated =
    lastUpdatedDate && !Number.isNaN(lastUpdatedDate.getTime());
  return (
    <div className="space-y-6">
      {/* ── Page Header ────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-green-600 mb-1">
            Heat Intelligence
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Heat Reports and Hotspots
          </h1>
          <p className="text-slate-500 mt-1 max-w-xl leading-snug">
            Heat reports and identified hotspots across Pakistan.
          </p>
        </div>
        {/* CTA (auth-aware) */}
        <button
          onClick={() =>
            isAuthenticated
              ? navigate('/report')
              : navigate('/login', { state: { from: '/report' } })
          }
          className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors shadow-sm"
        >
          <Flame className="w-4 h-4" />
          {isAuthenticated ? 'Submit a Report' : 'Sign in to Report'}
        </button>
      </div>
      {/* ── Loading / Error ─────────────────────────────────────────────── */}
      {loading && !data ? <SkeletonBlocks count={3} /> : null}
      {loadError ? (
        <ErrorState
          message="Reports and hotspots could not be loaded. Please try again."
          onRetry={load}
        />
      ) : null}
      {data ? (
        <div className="space-y-8">
          {/* ── Summary Stats ───────────────────────────────────────────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatBubble
              label="Reports shown"
              value={data.errors?.reports ? 'Not available' : reports.length}
              icon={FileText}
              color="text-slate-700"
            />
            <StatBubble
              label="Hotspots shown"
              value={data.errors?.hotspots ? 'Not available' : hotspots.length}
              icon={Flame}
              color="text-green-700"
            />
            <StatBubble
              label="Critical hotspots shown"
              value={
                data.errors?.hotspots
                  ? 'Not available'
                  : hotspots.filter(
                      (h) => String(h.priority || h.riskTier || '').toLowerCase() === 'critical'
                    ).length
              }
              icon={AlertTriangle}
              color="text-red-600"
            />
            <StatBubble
              label="Average severity shown"
              value={
                data.errors?.reports || !severityValues.length
                  ? 'Not recorded'
                  : (
                      severityValues.reduce((sum, v) => sum + v, 0) /
                      severityValues.length
                    ).toFixed(1)
              }
              icon={ThermometerSun}
              color="text-amber-600"
            />
          </div>
          {/* ── Map ──────────────────────────────────────────────────────── */}
          <Panel className="space-y-4">
            <SectionHeading
              eyebrow="Map"
              title="Hotspot distribution"
              description={
                data.errors?.hotspots
                  ? 'Hotspot data could not be loaded.'
                  : `Showing ${hotspots.length} identified heat ${hotspots.length === 1 ? 'cluster' : 'clusters'} across Pakistan.` +
                    (hasLastUpdated
                      ? ` Last updated: ${formatTimestamp(data.lastUpdated)}.`
                      : '')
              }
            />
            {(data.errors?.hotspots || data.errors?.heatmap) && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="status">
                <span>
                  {data.errors.hotspots && data.errors.heatmap
                    ? 'Hotspots and the heatmap layer could not be loaded. This does not mean there are none.'
                    : data.errors.hotspots
                      ? 'Hotspots could not be loaded. This does not mean there are none.'
                      : 'The heatmap layer could not be loaded.'}
                </span>
                <button type="button" onClick={load} className="min-h-10 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800">
                  Try again
                </button>
              </div>
            )}
            <div className="h-[540px] sm:h-[580px] lg:h-[70vh] flex flex-col">
              <MapSection
                heatmap={data.heatmap ?? []}
                reports={data.reports ?? []}
                hotspots={data.hotspots ?? []}
                showHeatmap={true}
                showHotspots={true}
                showMarkers={true}
                title="Heat & Hotspots Map"
              />
            </div>
          </Panel>
          {/* ── Recent community reports ─────────────────────────────────── */}
          <Panel className="space-y-4">
            <SectionHeading
              eyebrow="Community Reports"
              title="Community submissions"
              description={
                data.errors?.reports
                  ? 'Community reports could not be loaded.'
                  : reports.length > 8
                    ? `Showing 8 of ${reports.length} reports shown, newest first.`
                    : 'Heat reports submitted by ThermaX users, newest first.'
              }
            />
            {data.errors?.reports ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="status">
                <span>Community reports could not be loaded. This does not mean there are none.</span>
                <button type="button" onClick={load} className="min-h-10 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800">
                  Try again
                </button>
              </div>
            ) : reports.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
                No verified community reports to show yet.
              </p>
            ) : null}
            <div className="space-y-3">
              {sortedReports.slice(0, 8).map((rpt, idx) => {
                const statusKey = canonicalStatus(rpt.status);
                const SIcon = STATUS_ICON[statusKey] ?? Clock;
                return (
                  <div
                    key={rpt.id || rpt._id || `rpt-${idx}`}
                    className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50"
                  >
                    {/* Severity dot */}
                    <div className="flex flex-col items-center pt-0.5 shrink-0">
                      <span
                        className={`w-3 h-3 rounded-full shrink-0 ${
                          !severityLabel(rpt.severityLevel ?? rpt.severity)
                            ? 'bg-slate-400'
                            : (rpt.severityLevel ?? rpt.severity) >= 5
                              ? 'bg-red-500'
                              : (rpt.severityLevel ?? rpt.severity) >= 4
                                ? 'bg-orange-400'
                                : (rpt.severityLevel ?? rpt.severity) >= 3
                                  ? 'bg-yellow-400'
                                  : 'bg-green-500'
                        }`}
                      />
                    </div>
                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-0.5">
                        <p
                          className="font-semibold text-slate-900 text-sm truncate"
                          title={
                            rpt.area && rpt.city && rpt.area !== rpt.city
                              ? `${rpt.area}, ${rpt.city}`
                              : rpt.area || rpt.city || 'Area not recorded'
                          }
                        >
                          {rpt.area && rpt.city && rpt.area !== rpt.city
                            ? `${rpt.area}, ${rpt.city}`
                            : rpt.area || rpt.city || 'Area not recorded'}
                        </p>
                        {isSyntheticReport(rpt) && (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300">
                            {SYNTHETIC_LABEL}
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] text-slate-600 flex flex-wrap items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        {[
                          humaniseCategory(rpt.category),
                          rpt.ambientTemp != null && Number.isFinite(Number(rpt.ambientTemp))
                            ? `${rpt.ambientTemp}\u00b0C`
                            : null,
                          formatTimestamp(rpt.createdAt || rpt.timestamp),
                        ]
                          .filter(Boolean)
                          .join(' \u00b7 ')}
                      </p>
                    </div>
                    {/* Status + severity badge */}
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-200 text-slate-800">
                        {severityLabel(rpt.severityLevel ?? rpt.severity) ||
                          'Severity not recorded'}
                      </span>
                      <span
                        className={`text-xs flex items-center gap-1 ${STATUS_COLOR[statusKey] ?? 'text-slate-600'}`}
                      >
                        <SIcon className="w-3.5 h-3.5" />
                        {statusLabel(rpt.status)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
          {/* ── User CTA banners ─────────────────────────────────────────── */}
          {!isAuthenticated && (
            <div className="rounded-2xl border border-green-200 bg-green-50 p-6 flex flex-col sm:flex-row items-center gap-4 justify-between">
              <div>
                <p className="font-bold text-slate-900 mb-1">
                  Spotted a heat vulnerability?
                </p>
                <p className="text-sm text-slate-600">
                  Sign in to submit a report and help map urban heat risks in
                  your neighbourhood.
                </p>
              </div>
              <Link
                to="/login"
                className="shrink-0 flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
          {isAuthenticated && (
            <div className="rounded-2xl border border-green-200 bg-green-50 p-6 flex flex-col sm:flex-row items-center gap-4 justify-between">
              <div>
                <p className="font-bold text-slate-900 mb-1">
                  Track your submitted reports
                </p>
                <p className="text-sm text-slate-600">
                  View the moderation status and history of your own heat
                  reports.
                </p>
              </div>
              <Link
                to="/my-reports"
                className="shrink-0 flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors"
              >
                My Reports
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
export default ReportsPage;
