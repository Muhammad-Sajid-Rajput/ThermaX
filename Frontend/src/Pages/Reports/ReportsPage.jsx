import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import MapSection from '../../components/dashboard/MapSection';
import { ErrorState, SkeletonBlocks } from '../../components/ui/DataState';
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
  AlertCircle,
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
// Severity pill tints. The words carry the meaning, colour only supports
// them, so a level is never read from colour alone.
const SEVERITY_PILL = {
  5: 'bg-red-100 text-red-800 border-red-300',
  4: 'bg-orange-100 text-orange-800 border-orange-300',
  3: 'bg-amber-100 text-amber-800 border-amber-300',
  2: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  1: 'bg-green-100 text-green-800 border-green-300',
};
const SEVERITY_DOT = {
  5: 'bg-red-500',
  4: 'bg-orange-400',
  3: 'bg-yellow-400',
  2: 'bg-green-500',
  1: 'bg-green-500',
};
const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';
// One figure in the divided summary strip, matching the dashboard.
const SummaryFigure = ({ label, value, icon: Icon, color = 'text-slate-700' }) => (
  <div className="bg-white p-4 sm:p-5">
    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
      <Icon className={`h-4 w-4 shrink-0 ${color}`} aria-hidden="true" />
      {label}
    </p>
    <p className="mt-2 font-[Georgia,serif] text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl">
      {value}
    </p>
  </div>
);
// Section heading in the civic style used on the dashboard: serif title,
// plain description underneath, square panel below.
const CivicHeading = ({ eyebrow, title, description }) => (
  <div>
    <p className="text-xs font-semibold uppercase tracking-wide text-green-700">{eyebrow}</p>
    <h2 className="mt-1 font-[Georgia,serif] text-xl font-semibold text-slate-900 sm:text-2xl">
      {title}
    </h2>
    {description ? <p className="mt-1 max-w-2xl text-sm leading-snug text-slate-600">{description}</p> : null}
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

  // Section errors are top-right notifications with the same message and
  // retry, not banner boxes that push the page down. The section text
  // still says the data could not be loaded, so nothing reads as empty.
  useEffect(() => {
    if (!data?.errors) return;
    const notify = (id, message) => {
      toast.custom(
        (t) => (
          <div className="flex items-start gap-3 border border-l-4 border-red-300 bg-white px-4 py-3 shadow-md" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div className="text-sm text-slate-800">
              <p>{message}</p>
              <button
                type="button"
                onClick={() => { toast.dismiss(t.id); load(); }}
                className={`mt-2 min-h-11 border border-red-300 bg-white px-3 font-semibold text-red-800 ${FOCUS_RING}`}
              >
                Try again
              </button>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => toast.dismiss(t.id)}
              className={`min-h-11 min-w-11 text-slate-600 ${FOCUS_RING}`}
            >
              ×
            </button>
          </div>
        ),
        { id, duration: 8000 }
      );
    };
    if (data.errors.hotspots || data.errors.heatmap) {
      notify(
        'reports-map-data',
        data.errors.hotspots && data.errors.heatmap
          ? 'Hotspots and the heatmap layer could not be loaded. This does not mean there are none.'
          : data.errors.hotspots
            ? 'Hotspots could not be loaded. This does not mean there are none.'
            : 'The heatmap layer could not be loaded.'
      );
    }
    if (data.errors.reports) {
      notify('reports-list-data', 'Community reports could not be loaded. This does not mean there are none.');
    }
  }, [data, load]);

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
      {/* ── Page header ────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-green-900 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-green-700">
            Heat reports
          </p>
          <h1 className="mt-1 font-[Georgia,serif] text-3xl font-semibold text-slate-900 sm:text-4xl">
            Heat Reports and Hotspots
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
            Heat reports and identified hotspots across Pakistan.
          </p>
          <p className="mt-2 inline-block border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-900">
            Scope: Pakistan, all areas. This page is not limited to your location.
          </p>
        </div>
        {/* CTA (auth-aware) */}
        <button
          type="button"
          onClick={() =>
            isAuthenticated
              ? navigate('/report')
              : navigate('/login', { state: { from: '/report' } })
          }
          className={`flex min-h-11 items-center gap-2 bg-green-800 px-4 text-sm font-semibold text-white transition-colors hover:bg-green-900 ${FOCUS_RING}`}
        >
          <Flame className="h-4 w-4" aria-hidden="true" />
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
          {/* ── Summary figures ─────────────────────────────────────────── */}
          <div>
            <p className="mb-2 text-sm font-semibold text-slate-700">
              Pakistan totals shown on this page
            </p>
            <div
              className="grid grid-cols-2 border border-slate-300 bg-white divide-x divide-y lg:grid-cols-4 lg:divide-y-0"
              role="group"
              aria-label="Summary figures"
            >
              <SummaryFigure
                label="Reports shown"
                value={data.errors?.reports ? 'Not available' : reports.length}
                icon={FileText}
                color="text-slate-700"
              />
              <SummaryFigure
                label="Hotspots shown"
                value={data.errors?.hotspots ? 'Not available' : hotspots.length}
                icon={Flame}
                color="text-green-700"
              />
              <SummaryFigure
                label="Critical hotspots shown"
                value={
                  data.errors?.hotspots
                    ? 'Not available'
                    : hotspots.filter(
                        (h) => String(h.priority || h.riskTier || '').toLowerCase() === 'critical'
                      ).length
                }
                icon={AlertTriangle}
                color="text-red-700"
              />
              <SummaryFigure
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
                color="text-amber-700"
              />
            </div>
          </div>
          {/* ── Map ──────────────────────────────────────────────────────── */}
          <section className="space-y-4" aria-label="Hotspot map">
            <CivicHeading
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
            <div className="flex h-[560px] flex-col overflow-hidden sm:h-[600px] lg:h-[640px] [&>div]:rounded-none [&>div]:border-slate-300">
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
          </section>
          {/* ── Recent community reports ─────────────────────────────────── */}
          <section className="space-y-4" aria-label="Community reports">
            <CivicHeading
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
              <p className="border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700">
                Community reports could not be loaded. This does not mean there are none.
              </p>
            ) : reports.length === 0 ? (
              <p className="border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-600">
                No verified community reports to show yet.
              </p>
            ) : (
              <div className="border border-slate-300 bg-white">
                <div
                  className="hidden grid-cols-[1fr_auto_auto] gap-4 border-b-2 border-green-900 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600 sm:grid"
                  aria-hidden="true"
                >
                  <span>Area</span>
                  <span>Severity</span>
                  <span className="min-w-24 text-right">Status</span>
                </div>
                <ul className="divide-y divide-slate-200">
                  {sortedReports.slice(0, 8).map((rpt, idx) => {
                    const statusKey = canonicalStatus(rpt.status);
                    const SIcon = STATUS_ICON[statusKey] ?? Clock;
                    const level = Number(rpt.severityLevel ?? rpt.severity);
                    const levelLabel = severityLabel(rpt.severityLevel ?? rpt.severity);
                    const place =
                      rpt.area && rpt.city && rpt.area !== rpt.city
                        ? `${rpt.area}, ${rpt.city}`
                        : rpt.area || rpt.city || 'Area not recorded';
                    return (
                      <li
                        key={rpt.id || rpt._id || `rpt-${idx}`}
                        className="grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_auto_auto]"
                      >
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
                            <span
                              className={`h-3 w-3 shrink-0 rounded-full ${levelLabel ? (SEVERITY_DOT[level] ?? 'bg-slate-400') : 'bg-slate-400'}`}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 break-words" title={place}>{place}</span>
                            {isSyntheticReport(rpt) && (
                              <span className="border border-slate-300 bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                                {SYNTHETIC_LABEL}
                              </span>
                            )}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-1 pl-5 text-[13px] tabular-nums text-slate-600">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
                        <span
                          className={`inline-flex items-center border px-2.5 py-1 text-xs font-semibold ${levelLabel ? (SEVERITY_PILL[level] ?? 'border-slate-300 bg-slate-100 text-slate-800') : 'border-slate-300 bg-slate-100 text-slate-800'}`}
                        >
                          {levelLabel || 'Severity not recorded'}
                        </span>
                        <span
                          className={`col-span-2 flex items-center gap-1 pl-5 text-xs font-semibold sm:col-span-1 sm:min-w-24 sm:justify-end sm:pl-0 sm:pt-1 ${STATUS_COLOR[statusKey] ?? 'text-slate-600'}`}
                        >
                          <SIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {statusLabel(rpt.status)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
          {/* ── User CTA banners ─────────────────────────────────────────── */}
          {!isAuthenticated && (
            <div className="flex flex-col items-start justify-between gap-4 border border-l-4 border-slate-300 border-l-green-800 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <p className="mb-1 font-[Georgia,serif] text-lg font-semibold text-slate-900">
                  Spotted a heat vulnerability?
                </p>
                <p className="text-sm text-slate-600">
                  Sign in to submit a report and help map urban heat risks in
                  your neighbourhood.
                </p>
              </div>
              <Link
                to="/login"
                className={`flex min-h-11 shrink-0 items-center gap-2 bg-green-800 px-5 text-sm font-semibold text-white transition-colors hover:bg-green-900 ${FOCUS_RING}`}
              >
                Get Started
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
          {isAuthenticated && (
            <div className="flex flex-col items-start justify-between gap-4 border border-l-4 border-slate-300 border-l-green-800 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <p className="mb-1 font-[Georgia,serif] text-lg font-semibold text-slate-900">
                  Track your submitted reports
                </p>
                <p className="text-sm text-slate-600">
                  View the moderation status and history of your own heat
                  reports.
                </p>
              </div>
              <Link
                to="/my-reports"
                className={`flex min-h-11 shrink-0 items-center gap-2 bg-green-800 px-5 text-sm font-semibold text-white transition-colors hover:bg-green-900 ${FOCUS_RING}`}
              >
                My Reports
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
export default ReportsPage;
