import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { AdminPanel, PanelError, SkeletonCards, SkeletonRows } from '../../components/admin';
import MapSection from '../../components/dashboard/MapSection';
import { toast } from 'react-hot-toast';
import {
  Map as MapIcon,
  RefreshCw,
  Flame,
  Activity,
  Zap,
  MapPin,
  ChevronDown,
  Check,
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

function HeatmapControl() {
  const [selectedProvince, setSelectedProvince] = useState('all');
  const [customCenter, setCustomCenter] = useState(null);
  const [loading, setLoading] = useState(true);

  const [heatmapData, setHeatmapData] = useState([]);
  const [hotspotsData, setHotspotsData] = useState([]);
  const [reportsData, setReportsData] = useState([]);
  const [provinceMenuOpen, setProvinceMenuOpen] = useState(false);
  const [selectedHotspotKey, setSelectedHotspotKey] = useState(null);
  const [errors, setErrors] = useState({});
  const [hasLoaded, setHasLoaded] = useState(false);
  const provinceMenuRef = useRef(null);

  useEffect(() => {
    if (!provinceMenuOpen) return;
    const handleClickOutside = (e) => {
      if (provinceMenuRef.current && !provinceMenuRef.current.contains(e.target)) {
        setProvinceMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setProvinceMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [provinceMenuOpen]);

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
      toast.error('Some map layers could not load. The affected panels show a retry.', {
        position: 'bottom-right',
      });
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
      toast.success(`Centered on ${hs.name || hs.area || 'the selected hotspot'}`, { position: 'bottom-right', duration: 4000 });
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">Heatmap &amp; Hotspots</h1>
          <p className="text-sm text-slate-500 mt-1">
            Live urban heat intensity, cluster hotspots, and geolocated citizen reports
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative" ref={provinceMenuRef}>
            <button
              type="button"
              onClick={() => setProvinceMenuOpen((o) => !o)}
              aria-haspopup="listbox"
              aria-expanded={provinceMenuOpen}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-emerald-400 text-xs text-slate-700 font-semibold focus:outline-none focus:border-emerald-600 shadow-2xs transition-colors cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate max-w-45">{currentProvince.name}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-150 ${
                  provinceMenuOpen ? 'rotate-180 text-emerald-600' : ''
                }`}
              />
            </button>

            {provinceMenuOpen && (
              <ul
                role="listbox"
                aria-label="Select province"
                className="absolute right-0 mt-1.5 w-60 rounded-xl bg-white border border-slate-200 shadow-lg py-1.5 z-1000 overflow-hidden"
              >
                {provinces.map((prov) => {
                  const isSelected = prov.id === selectedProvince;
                  return (
                    <li key={prov.id} role="option" aria-selected={isSelected}>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectProvince(prov.id);
                          setProvinceMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 text-emerald-700 font-semibold'
                            : 'text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <span className="truncate">{prov.name}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors text-xs font-semibold shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Map (2 Cols) + Active Hotspots (1 Col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Map */}
        <div className="lg:col-span-2 flex flex-col gap-2">
          {(errors.heatmap || errors.hotspots || errors.reports) && (
            <PanelError
              title="Some map layers could not load"
              message="Missing layers are not shown as empty. Counts below say unavailable where their data failed."
              onRetry={loadData}
            />
          )}
          {loading && !hasLoaded ? (
            <div role="status" aria-label="Loading map" className="h-[540px] sm:h-[580px] lg:h-160 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
          ) : (
          <div className="h-[540px] sm:h-[580px] lg:h-160 flex flex-col overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-white">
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

        {/* Hotspots Feed Panel */}
        <AdminPanel
          title="Active Hotspot Zones"
          subtitle={errors.hotspots ? 'Hotspots could not load' : loading && !hasLoaded ? 'Loading hotspots' : `${filteredHotspots.length} hotspot${filteredHotspots.length === 1 ? '' : 's'} in ${currentProvince.name}, most severe first`}
          icon={Flame}
          iconColor="orange"
          className="flex flex-col h-[540px] sm:h-[580px] lg:h-160"
        >
          {selectedHotspotKey && (
            <button
              type="button"
              onClick={handleClearSelection}
              className="mb-3 inline-flex items-center justify-center gap-1.5 min-h-10 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              Clear selection and reset map view
            </button>
          )}
          <div className="space-y-3 overflow-y-auto flex-1 pr-1" aria-label="Active hotspot zones list, scrollable">
            {errors.hotspots ? (
              <PanelError title="Hotspots could not load" onRetry={loadData} />
            ) : loading && !hasLoaded ? (
              <SkeletonRows count={4} label="Loading hotspots" />
            ) : filteredHotspots.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No active hotspot clusters in {currentProvince.name}.
              </div>
            ) : (
              sortedHotspots.map((hs, idx) => {
                const priority = hs.priority || (hs.riskTier ? hs.riskTier.charAt(0).toUpperCase() + hs.riskTier.slice(1) : 'Priority not recorded');
                const badgeColor =
                  priority === 'Critical'
                    ? 'bg-red-50 text-red-700 border-red-200'
                    : priority === 'High'
                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                    : priority === 'Priority not recorded'
                    ? 'bg-slate-100 text-slate-600 border-slate-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200';
                const hsKey = hs.id || hs._id || hs.clusterId || idx;
                const isSelected = selectedHotspotKey === String(hsKey);
                return (
                  <button
                    type="button"
                    key={hsKey}
                    aria-pressed={isSelected}
                    onClick={() => handleFocusHotspot(hs)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all duration-150 cursor-pointer shadow-2xs group ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500'
                        : 'border-slate-200 hover:border-emerald-300 bg-white hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          aria-hidden="true"
                          className="w-3 h-3 rounded-full border-2 border-white shadow-sm shrink-0"
                          style={{ background: getHotspotColor(hs) }}
                        />
                        <span className="font-semibold text-xs text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                          {hs.name || hs.area || 'Hotspot Zone'}
                        </span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badgeColor}`}>
                        {priority}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{hs.reportCount == null ? 'Report count not recorded' : `${hs.reportCount} report${hs.reportCount === 1 ? '' : 's'} in this hotspot`}</span>
                      <span className="font-mono font-medium text-slate-700">
                        {(hs.avgTemp ?? hs.avgTemperature) != null ? `${hs.avgTemp ?? hs.avgTemperature}°C average` : 'Temperature not recorded'}
                      </span>
                    </div>
                    {isSelected && (
                      <span className="mt-1.5 block text-[11px] font-semibold text-emerald-700">
                        Selected on map
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
          {sortedHotspots.length > 5 && (
            <p className="pt-2 text-[11px] text-slate-500">Scroll the list to see all {sortedHotspots.length} hotspots.</p>
          )}
        </AdminPanel>
      </div>

      {/* Map statistics, each with its basis stated */}
      {loading && !hasLoaded ? (
        <SkeletonCards count={4} label="Loading map statistics" />
      ) : (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-1.5">
            <Flame className="w-4 h-4 text-orange-500" />
            <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Active Hotspots
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900">{errors.hotspots ? 'Unavailable' : stats.activeHotspots}</p>
          <p className="mt-1 text-[11px] text-slate-500">Published hotspots in {currentProvince.name}</p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-1.5">
            <Zap className="w-4 h-4 text-red-500" />
            <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Critical Clusters
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900">{errors.hotspots ? 'Unavailable' : stats.criticalHotspots}</p>
          <p className="mt-1 text-[11px] text-slate-500">Critical priority or severity level 4 and above</p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-1.5">
            <Activity className="w-4 h-4 text-emerald-600" />
            <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Reports Mapped
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900">{errors.reports ? 'Unavailable' : stats.totalReports}</p>
          <p className="mt-1 text-[11px] text-slate-500">Verified reports with coordinates, plotted as markers</p>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-1.5">
            <MapIcon className="w-4 h-4 text-blue-500" />
            <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">
              Heat Points
            </span>
          </div>
          <p className="text-2xl font-bold text-slate-900">{errors.heatmap ? 'Unavailable' : stats.heatPoints}</p>
          <p className="mt-1 text-[11px] text-slate-500">Heat layer points: verified reports with severity and a location, so this can differ from reports mapped</p>
        </div>
      </div>
      )}
    </div>
  );
}

export default HeatmapControl;
