import L from 'leaflet';

// leaflet.heat and leaflet.markercluster are old plugins that read a
// global L. The bundled Leaflet module does not set one, so importing
// a plugin before this file runs throws "L is not defined" and the
// whole map page crashes. Import this first, then the plugins.
if (typeof globalThis !== 'undefined' && !globalThis.L) {
  globalThis.L = L;
}

export default L;
