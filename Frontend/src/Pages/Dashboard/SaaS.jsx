import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  AlertCircle,
  Flame,
} from 'lucide-react';
import KpiCards from '../../components/dashboard/KpiCards';
import MapSection from '../../components/dashboard/MapSection';
import { getHotspotColor } from '../../utils/geo/hotspotUtils';
import {
  fetchDashboardSnapshot,
  fetchHotspots,
  fetchHeatmap,
  fetchReports,
  formatTimestamp,
} from '../../services/api.js';
import LiveWeatherCard from '../../components/weather/LiveWeatherCard';
import AdvisoryBanner from '../../components/advisory/AdvisoryBanner';
import { toast } from 'react-hot-toast';
import useUserLocationStore from '../../stores/userLocationStore';

const SCOPE_RADIUS_KM = 50;

const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const hotspotDistanceKm = (hotspot, lat, lng) => {
  const c = hotspot?.centroid;
  if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lng)) return null;
  return haversineKm(lat, lng, c.lat, c.lng);
};

const PRIORITY_BORDER = {
  Critical: 'border-l-red-500 bg-red-50',
  High: 'border-l-orange-500 bg-orange-50',
  Moderate: 'border-l-amber-500 bg-amber-50',
  Medium: 'border-l-amber-500 bg-amber-50',
  Low: 'border-l-yellow-500 bg-yellow-50',
  Unknown: 'border-l-slate-400 bg-slate-50',
};
const PRIORITY_PILL = {
  Critical: 'bg-red-100 text-red-800',
  High: 'bg-orange-100 text-orange-800',
  Moderate: 'bg-amber-100 text-amber-800',
  Medium: 'bg-amber-100 text-amber-800',
  Low: 'bg-yellow-100 text-yellow-800',
  Unknown: 'bg-slate-100 text-slate-700',
};
// ─── Loading skeleton ──────────────────────────────────────────────────────
const SkeletonPulse = ({ className = '' }) => (
  <div className={`animate-pulse motion-reduce:animate-none bg-slate-200 ${className}`} />
);
// Mirrors the loaded layout below: advisory bar, KPI row (2 then 4
// across), then map and side column at lg 2/1. The weather card above
// renders during loading too, so it needs no skeleton.
const LoadingSkeleton = () => (
  <div className="space-y-6" aria-hidden="true">
    <SkeletonPulse className="h-16" />
    <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-300 bg-white divide-x divide-y lg:divide-y-0">
      {[...Array(4)].map((_, i) => (
        <SkeletonPulse key={i} className="h-28" />
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <SkeletonPulse className="lg:col-span-2 h-[560px] sm:h-[600px] lg:h-[640px]" />
      <div className="space-y-4">
        <SkeletonPulse className="h-64" />
        <SkeletonPulse className="h-64" />
      </div>
    </div>
  </div>
);
// ─── Main dashboard ────────────────────────────────────────────────────────
const SaaSDashboard = () => {
  const [snapshot, setSnapshot] = useState(null);
  const [hotspots, setHotspots] = useState([]);
  const [heatmap, setHeatmap] = useState([]);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  // Per-section load failures, kept distinct from genuinely empty data.
  const [sectionErrors, setSectionErrors] = useState({});
  const [loadedOnce, setLoadedOnce] = useState(false);
  const { lat, lng, cityName, status: locationStatus } = useUserLocationStore();
  const isUserLocated =
    locationStatus === 'ready' && Number.isFinite(lat) && Number.isFinite(lng);
  const placeName = cityName || 'your area';
  const loadSnapshot = useCallback(
    async (showRefreshing = false) => {
      try {
        if (showRefreshing) setRefreshing(true);
        else setLoading(true);
        setError(null);
        const [snapshotResult, hsResult, hmResult, rptsResult] =
          await Promise.allSettled([
            fetchDashboardSnapshot({
              range: '7d',
              severity: 'all',
              area: 'all',
              ...(isUserLocated
                ? { lat, lng, radiusKm: SCOPE_RADIUS_KM }
                : {}),
            }),
            fetchHotspots(),
            fetchHeatmap(),
            fetchReports({ status: 'verified', limit: 1000 }),
          ]);
        const failures = {};
        if (snapshotResult.status === 'fulfilled' && snapshotResult.value) {
          setSnapshot(snapshotResult.value);
        } else {
          failures.snapshot = true;
        }
        if (hsResult.status === 'fulfilled') setHotspots(hsResult.value?.data || []);
        else failures.hotspots = true;
        if (hmResult.status === 'fulfilled') setHeatmap(hmResult.value?.data || []);
        else failures.heatmap = true;
        if (rptsResult.status === 'fulfilled') setReports(rptsResult.value?.data || []);
        else failures.reports = true;
        setSectionErrors(failures);
        if (Object.keys(failures).length === 4) {
          throw new Error('Failed to load dashboard data');
        }
        setLoadedOnce(true);
        if (failures.snapshot) {
          setError('Summary figures could not be loaded. Please try again.');
        }
      } catch {
        setError('Failed to load dashboard data. Please try again.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    // Location in deps: when it becomes known, reload once so the
    // KPI strip can switch from Pakistan totals to near-you figures.
    [isUserLocated, lat, lng]
  );
  const loadedOnceRef = useRef(false);
  useEffect(() => {
    loadSnapshot(loadedOnceRef.current);
    loadedOnceRef.current = true;
  }, [loadSnapshot]);
  // Section errors are top-right notifications with the same message and
  // retry, not banner boxes that push the page down.
  useEffect(() => {
    if (loading || !loadedOnce) return;
    const notify = (id, message) => {
      toast.custom(
        (t) => (
          <div className="flex items-start gap-3 border border-l-4 border-red-300 bg-white px-4 py-3 shadow-md" role="alert">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
            <div className="text-sm text-slate-800">
              <p>{message}</p>
              <button type="button" onClick={() => { toast.dismiss(t.id); loadSnapshot(true); }} className="mt-2 min-h-11 border border-red-300 bg-white px-3 font-semibold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
                Try again
              </button>
            </div>
            <button type="button" aria-label="Dismiss notification" onClick={() => toast.dismiss(t.id)} className="min-h-11 min-w-11 text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">×</button>
          </div>
        ),
        { id, duration: 8000 }
      );
    };
    if (error && snapshot) notify('dashboard-stale', `${error} Showing the last data that loaded.`);
    if (sectionErrors.snapshot) notify('dashboard-snapshot', 'Summary figures could not be loaded. This does not mean they are zero.');
    if (sectionErrors.heatmap || sectionErrors.reports) {
      notify('dashboard-map-data', sectionErrors.heatmap && sectionErrors.reports
        ? 'The heatmap and report markers could not be loaded.'
        : sectionErrors.heatmap
          ? 'The heatmap layer could not be loaded.'
          : 'The report markers could not be loaded.');
    }
    if (sectionErrors.hotspots) notify('dashboard-hotspots', 'Hotspots could not be loaded. This does not mean there are none.');
  }, [loading, loadedOnce, error, snapshot, sectionErrors, loadSnapshot]);
  const local = isUserLocated ? snapshot?.local : null;
  const displayKpis = local?.kpis ?? snapshot?.kpis ?? [];
  const localEmpty =
    local && local.totalReports === 0 && local.activeHotspots === 0;
  const hotspotRows = useMemo(() => {
    const withDistance = hotspots.map((h) => ({
      hotspot: h,
      distanceKm: isUserLocated ? hotspotDistanceKm(h, lat, lng) : null,
    }));
    const bySeverity = (a, b) => {
      const sev = (h) => {
        const v = Number(h.avgSeverity ?? h.severity ?? h.severityLevel);
        return Number.isFinite(v) ? v : -Infinity;
      };
      return (
        sev(b.hotspot) - sev(a.hotspot) ||
        (b.hotspot.reportCount ?? 0) - (a.hotspot.reportCount ?? 0)
      );
    };
    if (!isUserLocated) {
      return { mode: 'pakistan', rows: [...withDistance].sort(bySeverity) };
    }
    const inScope = withDistance.filter(
      (r) => r.distanceKm != null && r.distanceKm <= SCOPE_RADIUS_KM
    );
    if (inScope.length) {
      return { mode: 'near', rows: inScope.sort(bySeverity) };
    }
    // Area only: no nearest fallback from across Pakistan.
    return { mode: 'area-empty', rows: [] };
  }, [hotspots, isUserLocated, lat, lng]);
  const title = 'Heat reports and hotspots';
  const desc = 'Where the heat is worst in Pakistan, based on submitted reports';
  // ── Error state ─────────────────────────────────────────────────────────
  if (error && !loadedOnce) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4 p-6">
        <div className="w-16 h-16 border border-red-200 bg-red-50 flex items-center justify-center">
          <AlertCircle className="w-8 h-8 text-red-500" />
        </div>
        <div className="text-center">
          <h1 className="font-[Georgia,serif] text-2xl font-semibold text-slate-900 mb-1">
            Dashboard Unavailable
          </h1>
          <p className="text-sm text-slate-500">{error}</p>
        </div>
        <button
          onClick={() => loadSnapshot()}
          className="theme-btn-primary min-h-11 px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="border-b-2 border-green-900 pb-4">
        <div>
          <h1 className="font-[Georgia,serif] text-3xl sm:text-4xl font-semibold text-slate-900">
            {title}
          </h1>
          <p className="text-slate-500 mt-1 text-sm sm:text-base leading-snug max-w-xl">
            {desc}
          </p>
          {snapshot?.lastUpdated &&
            !Number.isNaN(new Date(snapshot.lastUpdated).getTime()) && (
              <p className="text-sm text-slate-600 mt-1 tabular-nums">
                Last updated: {formatTimestamp(snapshot.lastUpdated)}
              </p>
            )}
        </div>
      </div>
      <LiveWeatherCard />
      {/* ── Loading ────────────────────────────────────────────────────── */}
      {loading ? (
        <LoadingSkeleton />
      ) : (
        <div className="space-y-6">
              {/* Phase 6: citizen heat advisory for the user's city */}
              <AdvisoryBanner />
              {/* KPI Row */}
              {sectionErrors.snapshot ? (
                <p className="border border-slate-300 bg-white px-4 py-3 text-sm text-slate-700">
                  Summary figures could not be loaded. This does not mean they are zero.
                </p>
              ) : (
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-700">
                    {local
                      ? `Near ${placeName}, within ${SCOPE_RADIUS_KM} km`
                      : 'Pakistan totals'}
                  </p>
                  <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-300 bg-white divide-x divide-y lg:divide-y-0" role="group" aria-label="Summary figures">
                    <KpiCards kpis={displayKpis} />
                  </div>
                  {localEmpty && (
                    <p className="mt-2 text-sm text-slate-600">
                      No reports near you yet within {SCOPE_RADIUS_KM} km.
                      Pakistan total: {snapshot.totalReports} reports,{' '}
                      {snapshot.activeHotspots} hotspots.
                    </p>
                  )}
                </div>
              )}

              {/* Map + Recommendations */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Map */}
                <div className="lg:col-span-2 h-[560px] sm:h-[600px] lg:h-[640px] flex flex-col overflow-hidden [&>div]:rounded-none [&>div]:border-slate-300">
                  <MapSection
                    heatmap={heatmap}
                    reports={reports}
                    hotspots={hotspots}
                    title="Urban Heat Map: Pakistan (All)"
                    showHeatmap={true}
                  />
                </div>
                {/* Hotspot breakdown */}
                <div className="lg:col-span-1 h-[560px] sm:h-[600px] lg:h-[640px] flex flex-col overflow-hidden">
                  <div className="bg-white border border-slate-300 p-5 space-y-4 h-full flex flex-col min-h-0">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h2 className="font-[Georgia,serif] font-semibold text-slate-900 text-xl flex items-center gap-2">
                          <Flame className="w-5 h-5 text-orange-500" />
                          Hotspot breakdown
                        </h2>
                        <span className="text-xs font-semibold text-green-900 bg-green-50 border border-green-200 px-2.5 py-1">
                          Priority Zones
                        </span>
                      </div>
                      <p className="text-sm text-slate-600">
                        {hotspotRows.mode === 'near' || hotspotRows.mode === 'area-empty'
                          ? `Hotspots in your area, within ${SCOPE_RADIUS_KM} km of ${placeName}, ranked by average severity, highest first.`
                          : 'Pakistan hotspots, ranked by average severity, highest first.'}
                      </p>
                    </div>

                    <div className="flex-1 overflow-y-auto min-h-0">
                      {sectionErrors.hotspots ? (
                        <p className="px-1 py-3 text-sm text-slate-700">
                          Hotspots could not be loaded. This does not mean there are none.
                        </p>
                      ) : (
                        <>
                          {hotspotRows.rows
                            .map(({ hotspot, distanceKm }, idx) => {
                              const rawPriority = hotspot.priority || hotspot.riskTier || '';
                              const normalised = String(rawPriority).trim().toLowerCase();
                              const priority =
                                normalised && normalised !== 'unknown'
                                  ? normalised === 'medium'
                                    ? 'Moderate'
                                    : normalised.charAt(0).toUpperCase() + normalised.slice(1)
                                  : null;
                              const borderStyle = priority
                                ? (PRIORITY_BORDER[priority] ?? PRIORITY_BORDER.Unknown)
                                : PRIORITY_BORDER.Unknown;
                              const pillStyle = priority
                                ? (PRIORITY_PILL[priority] ?? PRIORITY_PILL.Unknown)
                                : PRIORITY_PILL.Unknown;
                              const avgT = Number(hotspot.avgTemperature ?? hotspot.avgTemp ?? hotspot.peakTemp);
                              const avgSev = Number(hotspot.avgSeverity ?? hotspot.severity ?? hotspot.severityLevel);
                              const areaName = hotspot.area || hotspot.city || 'Area not recorded';
                              const placeLabel =
                                hotspot.area && hotspot.city && hotspot.area !== hotspot.city
                                  ? `${hotspot.area}, ${hotspot.city}`
                                  : areaName;
                              const count = hotspot.reportCount;
                              return (
                                <div
                                  key={hotspot.id || hotspot._id || `${hotspot.clusterId || 'hs'}-${idx}`}
                                  className={`border-l-4 border-b border-slate-200 p-3 ${borderStyle}`}
                                  style={{ borderLeftColor: getHotspotColor(hotspot) }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <p className="font-semibold text-slate-900 text-sm truncate" title={placeLabel}>
                                      <span className="mr-2 font-[Georgia,serif] text-base tabular-nums text-green-900">{idx + 1}.</span>
                                      {placeLabel}
                                    </p>
                                    <span className={`inline-flex items-center font-semibold px-2.5 py-1 text-xs shrink-0 ${pillStyle}`}>
                                      {priority || 'Priority not recorded'}
                                    </span>
                                  </div>
                                  <p className="text-sm text-slate-600 tabular-nums">
                                    {count == null
                                      ? 'Report count not recorded'
                                      : `${count} ${count === 1 ? 'report' : 'reports'}`}
                                    {' \u00b7 '}
                                    {Number.isFinite(avgT)
                                      ? `${avgT.toFixed(1)}\u00b0C average`
                                      : 'Average temperature not recorded'}
                                    {Number.isFinite(avgSev) && (
                                      <>
                                        {' \u00b7 '}Average severity {avgSev.toFixed(1)} of 5
                                      </>
                                    )}
                                    {hotspotRows.mode === 'near' &&
                                      distanceKm != null && (
                                        <>
                                          {' \u00b7 '}
                                          {Math.round(distanceKm)} km away
                                        </>
                                      )}
                                  </p>
                                </div>
                              );
                            })}
                          {hotspotRows.mode === 'area-empty' && (
                            <div className="px-4 py-8 text-center">
                              <p className="text-sm font-semibold text-slate-800">
                                No hotspots within {SCOPE_RADIUS_KM} km of you yet.
                              </p>
                              <p className="mt-2 text-sm text-slate-600">
                                Hotspots appear here when enough heat reports
                                are submitted in your area. Report the heat
                                where you live to help map it.
                              </p>
                              <a
                                href="/report"
                                className="mt-4 inline-flex min-h-11 items-center bg-green-800 px-4 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                              >
                                Submit Report
                              </a>
                            </div>
                          )}
                          {!hotspots.length && hotspotRows.mode !== 'area-empty' && (
                            <div className="h-32 flex items-center justify-center text-slate-600 text-sm text-center px-4">
                              No active hotspots identified in this window.
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
      )}
    </div>
  );
};
export default SaaSDashboard;
