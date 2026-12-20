import { useEffect, useId, useRef, useState, useMemo } from 'react';
import L from '../../utils/geo/leafletSetup.js';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/Card';
import { Map, Eye, EyeOff, RotateCcw, Maximize, Minimize, Navigation } from 'lucide-react';
import { toast } from 'react-hot-toast';
import useFullscreen from '../../hooks/ui/useFullscreen';
import useUserLocationStore from '../../stores/userLocationStore';
import { buildHotspotPopup, buildReportPopup } from '../../utils/popupBuilders';
import {
  formatHeatmapPoints,
  HEATMAP_CONFIG,
  heatOptionsForZoom,
} from '../../utils/geo/heatmapLayer';
import { createUserLocationMarker } from '../../utils/geo/userLocationMarker';
import {
  getHotspotRadius,
  getHotspotColor,
  TVI_TIER_COLORS,
} from '../../utils/geo/hotspotUtils';
import {
  severityColor,
  severityTextColor,
  severityLegendItems,
  parseSeverityLevel,
} from '../../utils/reportLabels.js';

// Hotspot risk tiers, coloured by the same tier palette the map
// circles use (utils/geo/hotspotUtils), named for the legend.
const HOTSPOT_TIER_LEGEND = [
  { key: 'critical', label: 'Critical risk hotspot' },
  { key: 'high', label: 'High risk hotspot' },
  { key: 'moderate', label: 'Moderate risk hotspot' },
  { key: 'low', label: 'Low risk hotspot' },
];

const hotspotKeyOf = (hs) => String(hs?.id ?? hs?._id ?? hs?.clusterId ?? '');

const PAKISTAN_CENTER = [30.3753, 69.3451];
const PAKISTAN_ZOOM = 5.5;

// ─── Inner map component ───────────────────────────────────────────────────
const LeafletMapInner = ({
  heatmapData,
  hotspotsData,
  reportsData,
  focus,
  layers,
  resetTrigger,
  center = PAKISTAN_CENTER,
  zoom = PAKISTAN_ZOOM,
  isFullscreen = false,
  isNativeFullscreen = false,
  isPseudoFullscreen = false,
  userLocation = null,
  selectedHotspotKey = null,
  onScrollZoomChange = null,
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const zoomControlRef = useRef(null);
  const layerRefs = useRef({
    heat: null,
    hotspotLayers: [],
    reportCluster: null,
    userLocationMarker: null,
  });

  // Init map once. The heat and cluster plugins read a global L, so
  // they load dynamically here, after leafletSetup has set it. Static
  // imports get hoisted into shared chunks that run too early and
  // throw "L is not defined", crashing every map page.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let cleanup = null;

    (async () => {
      await Promise.all([import('leaflet.heat'), import('leaflet.markercluster')]);
      if (cancelled || !containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: center || PAKISTAN_CENTER,
      zoom: zoom || PAKISTAN_ZOOM,
      zoomControl: false,
      // Off until the map is clicked or focused, so wheeling over the
      // map scrolls the page instead of trapping the reader. The hint
      // pill under the map says how to turn it on.
      scrollWheelZoom: false,
      // No tile fade or marker zoom animation: those repaints are
      // what made panning and zooming feel janky.
      fadeAnimation: false,
      markerZoomAnimation: false,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      keyboard: true,
    });

    // OpenStreetMap basemap
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      // Load tiles when movement settles instead of churning
      // requests and repaints through every zoom frame.
      updateWhenIdle: true,
      updateWhenZooming: false,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    // Zoom control in bottom right
    const zoomCtrl = L.control.zoom({ position: 'bottomright' }).addTo(map);
    zoomControlRef.current = zoomCtrl;

    mapRef.current = map;

    const enableScrollZoom = () => {
      if (!map.scrollWheelZoom.enabled()) {
        map.scrollWheelZoom.enable();
        onScrollZoomChange?.(true);
      }
    };
    const disableScrollZoom = () => {
      if (map.scrollWheelZoom.enabled()) {
        map.scrollWheelZoom.disable();
        onScrollZoomChange?.(false);
      }
    };
    map.on('click', enableScrollZoom);
    const containerEl = containerRef.current;
    containerEl.addEventListener('mouseleave', disableScrollZoom);
    containerEl.addEventListener('focusout', disableScrollZoom);

    // Invalidate only on a real size change, coalesced to one call
    // per frame. Invalidating on every observer tick forced tile
    // redraws during ordinary layout and made the map stutter.
    let lastSize = { w: 0, h: 0 };
    let resizeFrame = null;
    const resizeObserver = new ResizeObserver(() => {
      const w = containerRef.current?.offsetWidth ?? 0;
      const h = containerRef.current?.offsetHeight ?? 0;
      if (w <= 0 || h <= 0) return;
      if (w === lastSize.w && h === lastSize.h) return;
      lastSize = { w, h };
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => map.invalidateSize({ pan: false, animate: false }));
    });
    resizeObserver.observe(containerRef.current);
    setMapReady(true);

    cleanup = () => {
      containerEl.removeEventListener('mouseleave', disableScrollZoom);
      containerEl.removeEventListener('focusout', disableScrollZoom);
      if (resizeFrame) cancelAnimationFrame(resizeFrame);
      resizeObserver.disconnect();
      if (mapRef.current) {
        mapRef.current.stop();
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
    // `center`/`zoom` are intentionally init-only here: layer effects below
    // react to prop changes via setView. Re-running this effect would destroy
    // and recreate the Leaflet map on every pan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Heatmap layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layerRefs.current.heat) {
      map.removeLayer(layerRefs.current.heat);
      layerRefs.current.heat = null;
    }

    if (layers.heat && heatmapData?.length > 0) {
      const points = heatmapData
        .map((p) => {
          const lat = p.lat ?? p[0];
          const lng = p.lng ?? p[1];
          // Gentle ambient weight so the heatmap is soft and non-overpowering
          const rawWeight = p.intensity ?? p.weight ?? p[2] ?? 0.5;
          const weight = Math.min(1, Math.max(0.1, Number(rawWeight) * 0.7));
          return [lat, lng, weight];
        })
        .filter((p) => p[0] != null && p[1] != null);

      const heatLayer = L.heatLayer(points, heatOptionsForZoom(map.getZoom()));
      heatLayer.addTo(map);
      layerRefs.current.heat = heatLayer;
      // leaflet.heat only repositions its canvas on moveend. A
      // container resize (taller map, fullscreen) without a move
      // leaves the canvas offset from the tiles, so the heat blob
      // drifts away from the markers. Reset it after every resize
      // and once the size settles after adding.
      const resetHeat = () => {
        requestAnimationFrame(() => heatLayer._reset?.());
      };
      const scaleHeat = () => {
        heatLayer.setOptions?.(heatOptionsForZoom(map.getZoom()));
        resetHeat();
      };
      map.on('resize', resetHeat);
      map.on('zoomend', scaleHeat);
      resetHeat();
      const settle = setTimeout(resetHeat, 350);
      return () => {
        clearTimeout(settle);
        map.off('resize', resetHeat);
        map.off('zoomend', scaleHeat);
      };
    }
    return undefined;
  }, [heatmapData, layers.heat, mapReady]);

  // Hotspot rendering (Polygons from API OR Circles from DBSCAN)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    layerRefs.current.hotspotLayers.forEach((l) => map.removeLayer(l));
    layerRefs.current.hotspotLayers = [];

    if (layers.hotspots && (!focus || focus === 'hotspots')) {
      const newLayers = hotspotsData
        .flatMap((hs) => {
          const color = getHotspotColor(hs);
          const isSelected =
            selectedHotspotKey != null &&
            selectedHotspotKey !== '' &&
            hotspotKeyOf(hs) === String(selectedHotspotKey);
          const popupContent = buildHotspotPopup(hs, color);
          const created = [];

          const hasValidCentroid =
            hs.centroid &&
            Number.isFinite(Number(hs.centroid.lat)) &&
            Number.isFinite(Number(hs.centroid.lng));

          if (hasValidCentroid) {
            // Hotspot perimeter envelope: balanced radius (450m - 1200m) scaled to cluster report density
            const radius = getHotspotRadius(hs.reportCount);
            const circle = L.circle([hs.centroid.lat, hs.centroid.lng], {
              color,
              fillColor: color,
              fillOpacity: isSelected ? 0.5 : focus === 'hotspots' ? 0.38 : 0.28,
              weight: isSelected ? 4 : focus === 'hotspots' ? 3 : 2,
              radius,
              dashArray: isSelected || focus === 'hotspots' ? null : '5 4',
            });
            circle.bindPopup(popupContent);

            // Hover effect
            circle.on('mouseover', function () {
              this.setStyle({ fillOpacity: 0.55 });
            });
            circle.on('mouseout', function () {
              this.setStyle({
                fillOpacity: isSelected ? 0.5 : focus === 'hotspots' ? 0.42 : 0.32,
              });
            });
            circle.addTo(map);
            created.push(circle);

            // Centroid beacon to pinpoint hotspot center
            const centerMarker = L.circleMarker([hs.centroid.lat, hs.centroid.lng], {
              radius: isSelected ? 9 : 7,
              color: '#ffffff',
              weight: 2.5,
              fillColor: color,
              fillOpacity: 1.0,
            });
            centerMarker.bindPopup(popupContent);
            centerMarker.addTo(map);
            created.push(centerMarker);

            if (isSelected) {
              // Visible selection ring around the chosen hotspot centre.
              const selectionRing = L.circleMarker([hs.centroid.lat, hs.centroid.lng], {
                radius: 16,
                color: '#0f172a',
                weight: 3,
                fill: false,
                interactive: false,
              });
              selectionRing.addTo(map);
              created.push(selectionRing);
            }
          } else if (hs.geojson) {
            // Fallback: Render polygon/boundary if centroid is missing
            const poly = L.geoJSON(hs.geojson, {
              style: {
                color,
                weight: isSelected ? 4.5 : focus === 'hotspots' ? 3.5 : 2.5,
                fillColor: color,
                fillOpacity: isSelected ? 0.45 : focus === 'hotspots' ? 0.35 : 0.25,
                dashArray: isSelected || focus === 'hotspots' ? null : '6 4',
              },
            });
            poly.bindPopup(popupContent);

            poly.on('mouseover', function () {
              this.setStyle({ fillOpacity: 0.5 });
            });
            poly.on('mouseout', function () {
              this.setStyle({
                fillOpacity: isSelected ? 0.45 : focus === 'hotspots' ? 0.35 : 0.25,
              });
            });
            poly.addTo(map);
            created.push(poly);
          }

          return created;
        })
        .filter(Boolean);

      layerRefs.current.hotspotLayers = newLayers;
    }
  }, [hotspotsData, layers.hotspots, focus, selectedHotspotKey, mapReady]);

  // Report markers, clustered so nearby reports collapse into one
  // numbered circle (the count of reports inside, explained in the
  // legend) instead of overlapping severity pins. Clicking a cluster
  // zooms in until the individual reports separate.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layerRefs.current.reportCluster) {
      map.removeLayer(layerRefs.current.reportCluster);
      layerRefs.current.reportCluster = null;
    }

    if (layers.reports && reportsData?.length > 0) {
      const verifiedReports = reportsData.filter(
        (rpt) => (rpt.status || '').toLowerCase() === 'verified'
      );

      const clusterGroup = L.markerClusterGroup({
        showCoverageOnHover: false,
        spiderfyOnMaxZoom: true,
        // Add markers in chunks and skip cluster animation so
        // zooming does not block on hundreds of marker repaints.
        chunkedLoading: true,
        animate: false,
        animateAddingMarkers: false,
        removeOutsideVisibleBounds: true,
        iconCreateFunction: (cluster) => {
          const children = cluster.getAllChildMarkers();
          const count = children.length;
          // Colour the cluster by the highest severity inside it, so
          // the shared severity palette still carries the meaning.
          const maxSev = Math.max(
            ...children.map((m) => m.options.severityLevel || 1)
          );
          const color = severityColor(maxSev) ?? '#475569';
          const size = count >= 25 ? 48 : count >= 10 ? 42 : 36;
          return L.divIcon({
            html: `<div style="
              width:${size}px;height:${size}px;border-radius:50%;
              background:${color};border:3px solid white;
              box-shadow:0 3px 8px rgba(0,0,0,0.4),0 0 0 1px rgba(0,0,0,0.15);
              display:flex;align-items:center;justify-content:center;
              color:${severityTextColor(maxSev)};font-size:13px;font-weight:800;
              font-family:Inter,sans-serif">${count}</div>`,
            className: '',
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2],
          });
        },
      });

      verifiedReports.forEach((rpt) => {
        // Public DTO carries the snapped (anonymized) location; admin
        // documents carry exact coordinates via the `coordinates` virtual.
        const loc = rpt.location ?? {};
        const lat = loc.lat ?? rpt.coordinates?.[0] ?? rpt.lat;
        const lng = loc.lng ?? rpt.coordinates?.[1] ?? rpt.lng;
        if (!lat || !lng) return;

        // Coerce: a non-numeric severity must never reach the icon HTML.
        // An unrecorded severity gets a neutral grey pin with no number,
        // never a guessed level.
        const sev = parseSeverityLevel(rpt.severity ?? rpt.severityLevel);
        const color = severityColor(sev) ?? '#94a3b8';
        const size = 10 + (sev ?? 2) * 3;

        const icon = L.divIcon({
          html: `
            <div style="
              width:${size * 2}px;height:${size * 2}px;border-radius:50%;
              background:${color};border:2px solid white;
              box-shadow:0 3px 8px rgba(0,0,0,0.4),0 0 0 1px rgba(0,0,0,0.15);
              display:flex;align-items:center;justify-content:center;
              color:${severityTextColor(sev)};font-size:11px;font-weight:700;
              font-family:Inter,sans-serif">${sev ?? ''}</div>`,
          className: '',
          iconSize: [size * 2, size * 2],
          iconAnchor: [size, size],
        });

        const marker = L.marker([lat, lng], {
          icon,
          zIndexOffset: 1000,
          severityLevel: sev ?? 1,
        }).bindPopup(buildReportPopup(rpt));
        clusterGroup.addLayer(marker);
      });

      clusterGroup.addTo(map);
      layerRefs.current.reportCluster = clusterGroup;
    }
  }, [reportsData, layers.reports, focus, mapReady]);

  // User location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (layerRefs.current.userLocationMarker) {
      map.removeLayer(layerRefs.current.userLocationMarker);
      layerRefs.current.userLocationMarker = null;
    }

    if (userLocation?.lat != null && userLocation?.lng != null) {
      const marker = createUserLocationMarker(
        userLocation.lat,
        userLocation.lng,
        {
          cityName: userLocation.cityName,
          accuracy: userLocation.accuracy,
        }
      );
      marker.addTo(map);
      layerRefs.current.userLocationMarker = marker;
    }
  }, [userLocation?.lat, userLocation?.lng, userLocation?.cityName, userLocation?.accuracy, mapReady]);

  // Update the view only when the target centre/zoom or reset
  // actually changes. Re-renders (hover state, data refresh, layer
  // toggles) must never re-apply setView and jump the view.
  const appliedViewRef = useRef(null);
  useEffect(() => {
    const map = mapRef.current;
    if (map && map._mapPane && center) {
      const viewKey = `${center[0]},${center[1]},${zoom},${resetTrigger}`;
      if (appliedViewRef.current === viewKey) return;
      appliedViewRef.current = viewKey;
      const current = map.getCenter();
      const alreadyThere =
        Math.abs(current.lat - center[0]) < 0.0001 &&
        Math.abs(current.lng - center[1]) < 0.0001 &&
        Math.abs(map.getZoom() - zoom) < 0.01;
      if (alreadyThere) return;
      map.stop();
      // Instant move: a one second flight across Pakistan loaded
      // tiles for every place in between and felt unsmooth.
      map.setView(center, zoom, { animate: false });
    }
  }, [center, zoom, resetTrigger, mapReady]);

  // Handle fullscreen map resize. In fullscreen there is no page
  // behind the map to trap, so scroll zoom stays on.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (isFullscreen) {
      map.scrollWheelZoom.enable();
      onScrollZoomChange?.(true);
    }
    const frame = requestAnimationFrame(() => {
      map.invalidateSize({ pan: false, animate: false });
      layerRefs.current.heat?._reset?.();
    });
    const settle = setTimeout(() => {
      map.invalidateSize({ pan: false, animate: false });
      layerRefs.current.heat?._reset?.();
    }, 300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
    // Depend on the mode, not just isFullscreen: pseudo-fullscreen
    // engages first and native upgrades it later, so isFullscreen
    // stays true through the upgrade while the element size changes
    // (scrollbar gone, true screen size). Without re-invalidating
    // here Leaflet keeps the stale size and a grey strip of empty
    // container appears on the right, which looks like the map
    // shifted when the cursor moves over it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen, isNativeFullscreen, isPseudoFullscreen]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 block w-full h-full overflow-hidden z-0 rounded-b-xl"
    />
  );
};

// ─── Legend ──────────────────────────────────────────────────────────────
// Colour carries meaning on this map, so every layer that is on gets a
// plain-words legend entry, all from the shared palettes.
const LegendSection = ({ title, children }) => (
  <section className="py-3 first:pt-0 last:pb-0">
    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-700">
      {title}
    </h3>
    {children}
  </section>
);

const SeverityLegend = () => (
  <LegendSection title="Report severity">
    <p className="mb-2 text-xs text-slate-500">Number on marker</p>
    <ul className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
      {severityLegendItems().map(({ level, label, color, textColor }) => (
        <li key={level} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex shrink-0 items-center justify-center rounded-full border border-white text-[11px] font-bold"
            style={{ background: color, color: textColor, width: 20, height: 20 }}
          >
            {level}
          </span>
          <span className="text-xs leading-snug text-slate-700">{label}</span>
        </li>
      ))}
    </ul>
    <div className="mt-3 flex items-start gap-2">
      <span
        aria-hidden="true"
        className="flex shrink-0 items-center justify-center rounded-full border-2 border-white bg-slate-700 text-[11px] font-semibold text-white"
        style={{ width: 24, height: 24 }}
      >
        12
      </span>
      <p className="text-xs leading-snug text-slate-600">
        Numbered circle: that many reports grouped here, click to zoom in
      </p>
    </div>
  </LegendSection>
);

const HotspotLegend = () => (
  <LegendSection title="Hotspots">
    <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
      {HOTSPOT_TIER_LEGEND.map(({ key, label }) => (
        <li key={key} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="shrink-0 rounded-full border-2"
            style={{
              width: 16,
              height: 16,
              borderColor: TVI_TIER_COLORS[key],
              background: `${TVI_TIER_COLORS[key]}33`,
            }}
          />
          <span className="text-xs leading-snug text-slate-700">{label}</span>
        </li>
      ))}
    </ul>
  </LegendSection>
);

// The heat layer value is a normalised intensity (report severity
// divided by 5, see Backend/routes/heatmap.js), not a temperature,
// so the scale is labelled Low to High heat intensity, never degrees.
const HeatGradient = () => {
  const stops = Object.entries(HEATMAP_CONFIG.gradient)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([stop, color]) => `${color} ${Number(stop) * 100}%`)
    .join(', ');
  return (
    <LegendSection title="Heat intensity">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-600">Low</span>
        <div
          aria-hidden="true"
          className="h-2.5 min-w-24 flex-1 rounded-full border border-slate-200"
          style={{ background: `linear-gradient(to right, ${stops})` }}
        />
        <span className="text-xs text-slate-600">High</span>
      </div>
      <p className="mt-1.5 text-xs text-slate-500">
        (from report severity, not temperature)
      </p>
    </LegendSection>
  );
};

// ─── Layer toggle panel ──────────────────────────────────────────────────
const LayerToggle = ({ layers, onChange }) => (
  <div className="flex items-center gap-2 text-xs" role="group" aria-label="Map layers">
    {[
      { key: 'heat', label: 'Heatmap', color: 'text-orange-600' },
      { key: 'hotspots', label: 'Hotspots', color: 'text-red-600' },
      { key: 'reports', label: 'Reports', color: 'text-green-700' },
    ].map(({ key, label, color }) => (
      <button
        key={key}
        type="button"
        aria-pressed={Boolean(layers[key])}
        aria-label={`${label} layer`}
        onClick={() => onChange(key, !layers[key])}
        className={`flex items-center gap-1.5 min-h-10 px-3 rounded-lg transition-colors font-medium ${
          layers[key]
            ? `${color} bg-slate-100`
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        {layers[key] ? (
          <Eye className="w-4 h-4" aria-hidden="true" />
        ) : (
          <EyeOff className="w-4 h-4" aria-hidden="true" />
        )}
        {label}
      </button>
    ))}
  </div>
);

// ─── Public MapSection wrapper ─────────────────────────────────────────────
const MapSection = ({
  heatmap = [],
  hotspots = [],
  reports = [],
  points = [],
  focus = null,
  _eps = 0.015,
  _minPts = 2,
  hideControls = false,
  title = null,
  showHeatmap = true,
  showHotspots = true,
  showMarkers = true,
  initialCenter = null,
  initialZoom = null,
  selectedHotspotKey = null,
}) => {
  const { lat, lng, cityName, accuracy, status: locationStatus, requestLocation } = useUserLocationStore();

  const isUserLocated = locationStatus === 'ready' && lat != null && lng != null;

  const [centerOverride, setCenterOverride] = useState(null);
  const [zoomOverride, setZoomOverride] = useState(null);
  const [scrollZoomOn, setScrollZoomOn] = useState(false);

  const initialCenterKey = initialCenter ? initialCenter.join(',') : null;
  const stableInitialCenter = useMemo(
    () =>
      initialCenterKey
        ? initialCenterKey.split(',').map(Number)
        : null,
    [initialCenterKey]
  );

  const mapCenter = useMemo(() => {
    if (centerOverride) return centerOverride;
    if (stableInitialCenter) return stableInitialCenter;
    return PAKISTAN_CENTER;
  }, [centerOverride, stableInitialCenter]);

  const mapZoom = useMemo(() => {
    if (zoomOverride) return zoomOverride;
    if (initialZoom) return initialZoom;
    return PAKISTAN_ZOOM;
  }, [zoomOverride, initialZoom]);

  const displayTitle = useMemo(() => {
    if (!stableInitialCenter && isUserLocated) {
      return `Urban Heat Map: ${cityName || 'Your area'}`;
    }
    if (title) return title;
    return 'Urban Heat Map: Pakistan (All)';
  }, [title, stableInitialCenter, isUserLocated, cityName]);

  // Legend is fullscreen only. Shown by default on entering
  // fullscreen; the toggle choice is remembered for the session, so
  // re-entering fullscreen keeps the last shown or hidden choice.
  const [showLegend, setShowLegend] = useState(true);
  const legendId = useId();
  // A layer is on when the page asked for it and either no focus is
  // set or the focus names that layer. In particular the reports
  // layer is on whenever markers were requested with no focus.
  const defaultLayers = useMemo(
    () => ({
      heat: showHeatmap && (focus === 'heatmap' || !focus),
      hotspots: showHotspots && (focus === 'hotspots' || !focus),
      reports: showMarkers && (focus === 'reports' || !focus),
    }),
    [showHeatmap, showHotspots, showMarkers, focus]
  );
  const [layers, setLayers] = useState(defaultLayers);

  useEffect(() => {
    setLayers(defaultLayers);
  }, [defaultLayers]);

  useEffect(() => {
    if (stableInitialCenter) {
      setCenterOverride(null);
      setZoomOverride(null);
    }
  }, [stableInitialCenter, initialZoom]);

  const mapCardRef = useRef(null);
  const { isFullscreen, isNativeFullscreen, isPseudoFullscreen, toggleFullscreen } = useFullscreen({
    targetRef: mapCardRef,
  });

  const [resetTrigger, setResetTrigger] = useState(0);

  // When the user's location is known and the page did not ask for a
  // specific centre, open on their area instead of all Pakistan.
  // Once per mount, so later location updates never yank the map
  // away from where the user has panned. Pages that pass an explicit
  // initial centre (admin, heatmap control) keep that centre.
  const autoCenteredRef = useRef(false);
  useEffect(() => {
    if (autoCenteredRef.current || stableInitialCenter) return;
    if (!isUserLocated) return;
    autoCenteredRef.current = true;
    setCenterOverride([lat, lng]);
    setZoomOverride(11);
    setResetTrigger((prev) => prev + 1);
  }, [isUserLocated, lat, lng, stableInitialCenter]);

  const handleLayerToggle = (key, value) => {
    setLayers((prev) => ({ ...prev, [key]: value }));
  };

  const handleLocateMe = () => {
    if (isUserLocated) {
      setCenterOverride([lat, lng]);
      setZoomOverride(12);
      setResetTrigger((prev) => prev + 1);
    } else {
      requestLocation({ force: true }).then((res) => {
        if (res?.lat && res?.lng) {
          setCenterOverride([res.lat, res.lng]);
          setZoomOverride(12);
          setResetTrigger((prev) => prev + 1);
        } else {
          toast.error(
            'Location is blocked in your browser. Click the lock icon in the address bar, allow location for this site, then try Locate Me again.',
            { duration: 9000 }
          );
        }
      });
    }
  };

  const handleResetView = () => {
    if (!stableInitialCenter && isUserLocated) {
      setCenterOverride([lat, lng]);
      setZoomOverride(11);
    } else {
      setCenterOverride(stableInitialCenter || PAKISTAN_CENTER);
      setZoomOverride(initialZoom || PAKISTAN_ZOOM);
    }
    setResetTrigger((prev) => prev + 1);
  };

  // Honest data resolution: server-published hotspots only. Never fabricate
  // client-side clusters as official hotspots when none exist.
  const { finalHeatmap, finalHotspots, finalReports } = useMemo(() => {
    let finalHeatmap = heatmap || [];
    let finalHotspots = hotspots || [];
    let rawReports = points?.length > 0 ? points : reports || [];

    if (points?.length > 0) {
      finalHeatmap = formatHeatmapPoints(points);
    }

    // Only verified reports should be displayed on the map
    const finalReports = rawReports.filter(
      (r) => (r.status || '').toLowerCase() === 'verified'
    );

    return {
      finalHeatmap,
      finalHotspots,
      finalReports,
    };
  }, [heatmap, hotspots, reports, points]);

  return (
    <Card
      ref={mapCardRef}
      className={`flex flex-col overflow-hidden h-full ${isFullscreen ? 'fixed inset-0 z-50 h-dvh max-h-none rounded-none bg-white' : ''}`}
    >
      {/* Header */}
      <CardHeader className="pb-3 shrink-0">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Map className="w-5 h-5 text-green-700" />
            {displayTitle}
          </CardTitle>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleLocateMe}
              aria-label={isUserLocated ? 'Center map on your location' : 'Locate me on the map'}
              className={`flex items-center gap-1.5 min-h-10 text-xs font-semibold px-3 rounded-lg border transition-all ${
                isUserLocated
                  ? 'text-green-800 bg-green-50 border-green-200 hover:bg-green-100 hover:border-green-300'
                  : 'text-slate-700 bg-slate-50 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
              }`}
              title={isUserLocated ? 'Center on your location' : 'Detect your current location'}
            >
              <Navigation aria-hidden="true" className={`w-4 h-4 ${isUserLocated ? 'text-green-700 fill-green-700' : 'text-slate-500'}`} />
              {isUserLocated ? cityName || 'My Location' : 'Locate Me'}
            </button>
            {isFullscreen && (
              <button
                type="button"
                aria-pressed={showLegend}
                aria-expanded={showLegend}
                aria-controls={legendId}
                aria-label={showLegend ? 'Hide map legend' : 'Show map legend'}
                onClick={() => setShowLegend((v) => !v)}
                className="flex items-center gap-1.5 min-h-11 px-3 rounded-lg text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
              >
                {showLegend ? (
                  <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" aria-hidden="true" />
                )}
                Legend
              </button>
            )}

            <button
              type="button"
              aria-label={isFullscreen ? 'Exit fullscreen map' : 'Show map fullscreen'}
              onClick={async () => {
                const ok = await toggleFullscreen();
                if (!ok) {
                  toast.error(
                    'Fullscreen could not be opened in this browser.'
                  );
                }
              }}
              className="flex items-center gap-1.5 min-h-10 px-3 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors font-medium"
            >
              {isFullscreen ? (
                <Minimize className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Maximize className="w-4 h-4" aria-hidden="true" />
              )}
              {isFullscreen ? 'Exit' : 'Fullscreen'}
            </button>
            {hideControls && (
              <button
                type="button"
                aria-label="Reset map view"
                onClick={handleResetView}
                className="flex items-center gap-1.5 min-h-10 px-3 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors font-medium"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Reset View
              </button>
            )}
          </div>
        </div>

        {/* Layer toggles & Map Controls */}
        {!hideControls && (
          <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
            <LayerToggle layers={layers} onChange={handleLayerToggle} />
            <button
              type="button"
              aria-label="Reset map view"
              onClick={handleResetView}
              className="flex items-center gap-1.5 min-h-10 px-3 rounded-lg text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors font-medium"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reset View
            </button>
          </div>
        )}

      </CardHeader>

      {/* Map */}
      <CardContent className={`p-0 flex-1 min-h-0 overflow-hidden relative ${isFullscreen ? 'rounded-none' : 'rounded-b-xl'}`}>
        {/* Legend: fullscreen only, one entry per layer switched on.
            Overlay panel, scrollable when tall, toggle in the header
            above stays visible for the whole fullscreen session. */}
        {isFullscreen && showLegend && (
          <div
            id={legendId}
            role="region"
            aria-label="Map legend"
            className="absolute left-3 top-3 z-[600] max-h-[calc(100%-1.5rem)] w-[min(22rem,calc(100%-1.5rem))] divide-y divide-slate-200 overflow-y-auto rounded-lg border border-slate-300 bg-white/95 px-4 py-3 shadow"
          >
            {layers.reports && <SeverityLegend />}
            {layers.hotspots && <HotspotLegend />}
            {layers.heat && <HeatGradient />}
          </div>
        )}
        {!scrollZoomOn && !isFullscreen && (
          <p
            aria-hidden="true"
            className="absolute bottom-3 left-3 z-[500] pointer-events-none rounded-full bg-white/90 border border-slate-200 px-3 py-1.5 text-[11px] font-medium text-slate-600"
          >
            Click the map to zoom with your scroll wheel
          </p>
        )}
        <LeafletMapInner
          heatmapData={finalHeatmap}
          hotspotsData={finalHotspots}
          reportsData={finalReports}
          focus={focus}
          layers={layers}
          resetTrigger={resetTrigger}
          center={mapCenter}
          zoom={mapZoom}
          isFullscreen={isFullscreen}
          isNativeFullscreen={isNativeFullscreen}
          isPseudoFullscreen={isPseudoFullscreen}
          userLocation={isUserLocated ? { lat, lng, cityName, accuracy } : null}
          selectedHotspotKey={selectedHotspotKey}
          onScrollZoomChange={setScrollZoomOn}
        />
      </CardContent>
    </Card>
  );
};

export default MapSection;
