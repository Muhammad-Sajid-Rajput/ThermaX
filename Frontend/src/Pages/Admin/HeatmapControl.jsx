import { useState, useEffect, useMemo, useCallback } from 'react';
import { PriorityBadge, PanelError, SkeletonCards, SkeletonRows } from '../../components/admin';
import MapSection from '../../components/dashboard/MapSection';
import { toast } from 'react-hot-toast';
import {
  Map as MapIcon,
  RefreshCw,
  Flame,
  Activity,
  Zap,
  MapPin,
} from 'lucide-react';
import { fetchHeatmap, fetchHotspots, fetchReports } from '../../services/api';
import { getHotspotColor } from '../../utils/geo/hotspotUtils';
import { parseSeverityLevel } from '../../utils/reportLabels.js';

// Static province list, module-level so its identity is stable across
// renders. (Defined inside the component it would be a fresh array every
// render, defeating the useMemo hooks that depend on it.)
const PROVINCES = [
    {
      id: 'all',
      name: 'Pakistan (All)',
      coords: [30.3753, 69.3451],
      zoom: 6,
      bounds: { minLat: 23.5, maxLat: 37.1, minLng: 60.8, maxLng: 77.8 },
    },
    {
      id: 'punjab',
      name: 'Punjab',
      coords: [31.1704, 72.7097],
      zoom: 7,
      bounds: { minLat: 27.7, maxLat: 34.0, minLng: 69.3, maxLng: 75.4 },
    },
    {
      id: 'sindh',
      name: 'Sindh',
      coords: [25.8943, 68.5247],
      zoom: 7,
      bounds: { minLat: 23.5, maxLat: 28.5, minLng: 66.5, maxLng: 71.2 },
    },
    {
      id: 'kpk',
      name: 'Khyber Pakhtunkhwa',
      coords: [34.0151, 71.5249],
      zoom: 7,
      bounds: { minLat: 31.2, maxLat: 36.9, minLng: 69.2, maxLng: 74.1 },
    },
    {
      id: 'balochistan',
      name: 'Balochistan',
      coords: [28.4907, 65.0958],
      zoom: 6.5,
      bounds: { minLat: 24.8, maxLat: 32.1, minLng: 60.8, maxLng: 70.3 },
    },
    {
      id: 'islamabad',
      name: 'Islamabad Capital Territory',
      coords: [33.6844, 73.0479],
      zoom: 11,
      bounds: { minLat: 33.4, maxLat: 33.9, minLng: 72.8, maxLng: 73.4 },
    },
    {
      id: 'gilgit',
      name: 'Gilgit-Baltistan',
      coords: [35.8026, 74.9832],
      zoom: 7.5,
      bounds: { minLat: 34.8, maxLat: 37.1, minLng: 72.5, maxLng: 77.8 },
    },
    {
      id: 'ajk',
      name: 'Azad Jammu & Kashmir',
      coords: [33.9259, 73.7810],
      zoom: 8,
      bounds: { minLat: 32.9, maxLat: 35.1, minLng: 73.4, maxLng: 75.3 },
    },
];

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

// Civic panel for this page only, matching AdminDashboard and
// ReportManagement. The shared AdminPanel stays untouched.
function CivicPanel({ title, subtitle, icon: Icon, iconClass = 'bg-green-50 text-green-800', className = '', children }) {
  return (
    <section className={`flex min-w-0 flex-col border border-slate-300 bg-white ${className}`}>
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

function HeatmapControl() {
  const [selectedProvince, setSelectedProvince] = useState('all');
  const [customCenter, setCustomCenter] = useState(null);
  const [loading, setLoading] = useState(true);

  const [heatmapData, setHeatmapData] = useState([]);
  const [hotspotsData, setHotspotsData] = useState([]);
  const [reportsData, setReportsData] = useState([]);
  const [selectedHotspotKey, setSelectedHotspotKey] = useState(null);
  const [errors, setErrors] = useState({});
  const [hasLoaded, setHasLoaded] = useState(false);

  // Stable identity (module-level PROVINCES) so dependent useMemos work.
  const provinces = PROVINCES;

  const loadData = useCallback(async () => {
    setLoading(true);
    const requests = {
      heatmap: fetchHeatmap(),
      hotspots: fetchHotspots(),
      reports: fetchReports({ status: 'verified', limit: 1000 }),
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
    if (!nextErrors.heatmap) setHeatmapData(result.heatmap?.data || []);
    if (!nextErrors.hotspots) setHotspotsData(result.hotspots?.data || []);
    if (!nextErrors.reports) setReportsData(result.reports?.data || []);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Some map layers could not load. The affected panels show a retry.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentProvince = useMemo(() => {
    return provinces.find((p) => p.id === selectedProvince) || provinces[0];
  }, [selectedProvince, provinces]);

  const formattedReports = useMemo(() => {
    return reportsData
      .filter((r) => (r.status || '').toLowerCase() === 'verified')
      .map((r) => ({
        ...r,
        id: r._id || r.id || 'Report',
        area: r.areaName || r.area || 'Unknown area',
        severity: parseSeverityLevel(r.severityLevel ?? r.severity),
        coordinates: [
          r.latitude ?? r.location?.lat ?? null,
          r.longitude ?? r.location?.lng ?? null,
        ],
      }))
      // Never pin reports without coordinates at a fabricated city center:
      // they are not plotted on the map at all.
      .filter(
        (r) =>
          Number.isFinite(r.coordinates[0]) && Number.isFinite(r.coordinates[1])
      );
  }, [reportsData]);

  // Honest breakdown of what the map cannot show: not verified yet is
  // a different thing from verified without location data.
  const notShownReports = useMemo(() => {
    const verifiedCount = reportsData.filter(
      (r) => (r.status || '').toLowerCase() === 'verified'
    ).length;
    return {
      notVerified: reportsData.length - verifiedCount,
      verifiedNoLocation: verifiedCount - formattedReports.length,
    };
  }, [reportsData, formattedReports]);

  // Spatial filters according to selected province bounds
  const filteredHotspots = useMemo(() => {
    if (selectedProvince === 'all') return hotspotsData;
    const b = currentProvince.bounds;
    if (!b) return hotspotsData;
    return hotspotsData.filter((hs) => {
      const lat = hs.latitude || hs.location?.lat || hs.centroid?.lat || hs.lat;
      const lng = hs.longitude || hs.location?.lng || hs.centroid?.lng || hs.lng;
      if (!lat || !lng) return false;
      return lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
    });
  }, [selectedProvince, currentProvince, hotspotsData]);

  const filteredReports = useMemo(() => {
    if (selectedProvince === 'all') return formattedReports;
    const b = currentProvince.bounds;
    if (!b) return formattedReports;
    return formattedReports.filter((r) => {
      const [lat, lng] = r.coordinates || [];
      if (!lat || !lng) return false;
      return lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
    });
  }, [selectedProvince, currentProvince, formattedReports]);

  const filteredHeatmap = useMemo(() => {
    if (selectedProvince === 'all') return heatmapData;
    const b = currentProvince.bounds;
    if (!b) return heatmapData;
    return heatmapData.filter((p) => {
      const lat = p.lat ?? p[0];
      const lng = p.lng ?? p[1];
      if (lat == null || lng == null) return false;
      return lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
    });
  }, [selectedProvince, currentProvince, heatmapData]);

  const sortedHotspots = useMemo(() => {
    const rank = (h) => {
      const p = String(h.priority || h.riskTier || '').toLowerCase();
      return p === 'critical' ? 0 : p === 'high' ? 1 : p === 'moderate' ? 2 : p === 'low' ? 3 : 4;
    };
    return [...filteredHotspots].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        Number(b.tvi ?? -1) - Number(a.tvi ?? -1) ||
        Number(b.avgSeverity ?? b.severity ?? -1) - Number(a.avgSeverity ?? a.severity ?? -1) ||
        Number(b.reportCount ?? -1) - Number(a.reportCount ?? -1)
    );
  }, [filteredHotspots]);

  const stats = useMemo(() => {
    const criticalHotspots = filteredHotspots.filter(
      (h) => h.priority === 'Critical' || (h.severity && h.severity >= 4)
    ).length;

    return {
      heatPoints: filteredHeatmap.length,
      activeHotspots: filteredHotspots.length,
      criticalHotspots,
      totalReports: filteredReports.length,
    };
  }, [filteredHeatmap, filteredHotspots, filteredReports]);

  const handleSelectProvince = (provinceId) => {
    setSelectedProvince(provinceId);
    setCustomCenter(null);
    setSelectedHotspotKey(null);
  };

  const handleFocusHotspot = (hs) => {
    const lat = hs.latitude || hs.location?.lat || hs.centroid?.lat || hs.lat;
    const lng = hs.longitude || hs.location?.lng || hs.centroid?.lng || hs.lng;
    if (lat && lng) {
      // No remount: MapSection flies to the new centre, keeping the
      // map (and its layers) alive.
      setCustomCenter([lat, lng]);
      setSelectedHotspotKey(String(hs.id ?? hs._id ?? hs.clusterId ?? ''));
      toast.success(`Centered on ${hs.name || hs.area || 'the selected hotspot'}`, { duration: 4000 });
    }
  };

  const handleClearSelection = () => {
    setSelectedHotspotKey(null);
    setCustomCenter(null);
  };

  const activeCenter = customCenter || currentProvince.coords;
  const activeZoom = customCenter ? 14 : currentProvince.zoom;

  const selectedHotspot = sortedHotspots.find(
    (h) => String(h.id ?? h._id ?? h.clusterId ?? '') === String(selectedHotspotKey)
  );

  return (
    <div className="space-y-6" aria-busy={loading || undefined}>
      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Loading map data.' : Object.keys(errors).length > 0 ? 'Some map layers could not load.' : 'Map data loaded.'}
      </p>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b-2 border-green-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-green-800">Administration</p>
          <h1 className="mt-1 font-serif text-3xl font-bold text-slate-900 sm:text-4xl">Heatmap &amp; Hotspots</h1>
          <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
            Live urban heat intensity, cluster hotspots, and geolocated citizen reports
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor="heatmap-province" className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Province
            </label>
            <div className="relative min-w-0">
              <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-green-800" aria-hidden="true" />
              <select
                id="heatmap-province"
                value={selectedProvince}
                onChange={(e) => handleSelectProvince(e.target.value)}
                className={`min-h-11 w-full max-w-full border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm font-semibold text-slate-800 transition-colors hover:border-green-700 sm:w-64 ${FOCUS_RING}`}
              >
                {provinces.map((prov) => (
                  <option key={prov.id} value={prov.id}>
                    {prov.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className={`inline-flex min-h-11 items-center gap-2 border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 ${FOCUS_RING}`}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-green-800' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Map (2 Cols) + Active Hotspots (1 Col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Map */}
        <div className="flex min-w-0 flex-col gap-2 lg:col-span-2">
          {(errors.heatmap || errors.hotspots || errors.reports) && (
            <PanelError
              title="Some map layers could not load"
              message="Missing layers are not shown as empty. Counts below say unavailable where their data failed."
              onRetry={loadData}
            />
          )}
          {loading && !hasLoaded ? (
            <div role="status" aria-label="Loading map" className="h-[540px] animate-pulse border border-slate-300 bg-slate-100 sm:h-[580px] lg:h-160" />
          ) : (
          <div className="flex h-[540px] min-w-0 flex-col overflow-hidden border border-slate-300 bg-white sm:h-[580px] lg:h-160">
            <MapSection
              heatmap={filteredHeatmap}
              hotspots={filteredHotspots}
              reports={filteredReports}
              title={`Urban Heat Map: ${currentProvince.name}${selectedHotspot ? ` (focused on ${selectedHotspot.area || selectedHotspot.name || 'selected hotspot'})` : ''}`}
              initialCenter={activeCenter}
              initialZoom={activeZoom}
              showHeatmap={true}
              showHotspots={true}
              showMarkers={true}
              selectedHotspotKey={selectedHotspotKey}
            />
          </div>
          )}
          {!errors.reports && (notShownReports.notVerified > 0 || notShownReports.verifiedNoLocation > 0) && (
            <p className="px-1 text-xs leading-relaxed text-slate-600">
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

        {/* Hotspots Feed Panel */}
        <CivicPanel
          title="Active Hotspot Zones"
          subtitle={errors.hotspots ? 'Hotspots could not load' : loading && !hasLoaded ? 'Loading hotspots' : `${filteredHotspots.length} hotspot${filteredHotspots.length === 1 ? '' : 's'} in ${currentProvince.name}, most severe first`}
          icon={Flame}
          iconClass="bg-amber-50 text-amber-800"
          className="h-[540px] sm:h-[580px] lg:h-160"
        >
          {selectedHotspotKey && (
            <button
              type="button"
              onClick={handleClearSelection}
              className={`mb-3 inline-flex min-h-11 items-center justify-center gap-1.5 border border-slate-300 bg-slate-50 px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 ${FOCUS_RING}`}
            >
              Clear selection and reset map view
            </button>
          )}
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1" aria-label="Active hotspot zones list, scrollable">
            {errors.hotspots ? (
              <PanelError title="Hotspots could not load" onRetry={loadData} />
            ) : loading && !hasLoaded ? (
              <SkeletonRows count={4} label="Loading hotspots" />
            ) : filteredHotspots.length === 0 ? (
              <div className="border border-dashed border-slate-300 px-4 py-12 text-center text-sm text-slate-600">
                No active hotspot clusters in {currentProvince.name}.
              </div>
            ) : (
              sortedHotspots.map((hs, idx) => {
                const priority = hs.priority || hs.riskTier;
                const hsKey = hs.id || hs._id || hs.clusterId || idx;
                const isSelected = selectedHotspotKey === String(hsKey);
                return (
                  <button
                    type="button"
                    key={hsKey}
                    aria-pressed={isSelected}
                    onClick={() => handleFocusHotspot(hs)}
                    className={`group min-h-11 w-full border p-3.5 text-left transition-colors ${FOCUS_RING} ${
                      isSelected
                        ? 'border-green-800 bg-green-50 ring-1 ring-green-800'
                        : 'border-slate-300 bg-white hover:border-green-700 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-3 h-3 rounded-full border-2 border-white shrink-0"
                          style={{ background: getHotspotColor(hs) }}
                        />
                        <span className="break-words text-sm font-semibold text-slate-900 transition-colors group-hover:text-green-800" title={hs.name || hs.area || 'Hotspot Zone'}>
                          {hs.name || hs.area || 'Hotspot Zone'}
                        </span>
                      </span>
                      <PriorityBadge priority={priority} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>{hs.reportCount == null ? 'Report count not recorded' : `${hs.reportCount} report${hs.reportCount === 1 ? '' : 's'} in this hotspot`}</span>
                      <span className="font-medium text-slate-800">
                        {(hs.avgTemp ?? hs.avgTemperature) != null ? `${hs.avgTemp ?? hs.avgTemperature}°C average` : 'Temperature not recorded'}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="mt-1.5 block text-xs font-semibold text-green-800">
                        Selected on map
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
          {sortedHotspots.length > 5 && (
            <p className="pt-2 text-xs text-slate-600">Scroll the list to see all {sortedHotspots.length} hotspots.</p>
          )}
        </CivicPanel>
      </div>

      {/* Map statistics, each with its basis stated */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading map statistics" />
      ) : (
      <div
        className="grid grid-cols-1 divide-y border border-slate-300 bg-white sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0"
        role="group"
        aria-label="Map statistics"
      >
        {[
          {
            title: 'Active Hotspots',
            value: errors.hotspots ? 'Unavailable' : stats.activeHotspots,
            note: `Published hotspots in ${currentProvince.name}`,
            icon: Flame,
            iconClass: 'text-amber-800',
          },
          {
            title: 'Critical Clusters',
            value: errors.hotspots ? 'Unavailable' : stats.criticalHotspots,
            note: 'Critical priority or severity level 4 and above',
            icon: Zap,
            iconClass: 'text-red-700',
          },
          {
            title: 'Reports Mapped',
            value: errors.reports ? 'Unavailable' : stats.totalReports,
            note: 'Verified reports with coordinates, plotted as markers',
            icon: Activity,
            iconClass: 'text-green-800',
          },
          {
            title: 'Heat Points',
            value: errors.heatmap ? 'Unavailable' : stats.heatPoints,
            note: 'Heat layer points: verified reports with severity and a location, so this can differ from reports mapped',
            icon: MapIcon,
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
    </div>
  );
}

export default HeatmapControl;
