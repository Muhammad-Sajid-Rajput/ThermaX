import { create } from 'zustand';

async function reverseGeocodeCity(latitude, longitude) {
  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`,
      controller ? { signal: controller.signal } : undefined
    );
    if (!res.ok) return null;
    const data = await res.json();
    const raw =
      data.address?.city ||
      data.address?.town ||
      data.address?.municipality ||
      data.address?.village ||
      data.address?.county ||
      data.address?.state_district ||
      data.address?.state ||
      null;
    return raw
      ? raw.replace(/\s+(District|Tehsil|Taluka|Sub-Division)$/i, '').trim()
      : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getPositionWithFallback() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        // Desktops/laptops without GPS hardware often fail enableHighAccuracy with
        // POSITION_UNAVAILABLE (2) or TIMEOUT (3); fall back to Wi-Fi/network accuracy.
        if (err.code === 2 || err.code === 3) {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 5 * 60 * 1000,
          });
          return;
        }
        reject(err);
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60 * 1000,
      }
    );
  });
}

const useUserLocationStore = create((set, get) => ({
  lat: null,
  lng: null,
  cityName: null,
  accuracy: null,
  status: 'idle',
  error: null,
  requested: false,
  promptDismissed: false,

  setPromptDismissed: (dismissed) => set({ promptDismissed: Boolean(dismissed) }),
  openPrompt: () => set({ promptDismissed: false }),

  requestLocation: async (options = {}) => {
    const { force = false, onlyIfGranted = false } = options;
    const state = get();

    if (
      !force &&
      state.status === 'ready' &&
      state.lat != null &&
      state.lng != null
    ) {
      return { lat: state.lat, lng: state.lng, cityName: state.cityName };
    }

    if (!force && !onlyIfGranted && state.requested && state.status !== 'idle') {
      return null;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      set({
        status: 'unsupported',
        error: 'Geolocation is not supported by your browser',
        requested: true,
      });
      return null;
    }

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      set({
        status: 'unsupported',
        error: 'Location requires a secure HTTPS connection',
        requested: true,
      });
      return null;
    }

    // Background/mount checks only proceed when permission is already granted so
    // desktop/mobile browsers don't suppress unsolicited prompts before user click.
    if (onlyIfGranted) {
      if (!navigator.permissions?.query) {
        return null;
      }
      try {
        const perm = await navigator.permissions.query({ name: 'geolocation' });
        if (perm.state === 'denied') {
          set({
            status: 'denied',
            error: 'Location permission denied',
            requested: true,
          });
          return null;
        }
        if (perm.state !== 'granted') {
          return null;
        }
      } catch {
        return null;
      }
    }

    set({ status: 'loading', error: null, requested: true });

    try {
      // Called synchronously in the click microtask when onlyIfGranted=false (required by iOS Safari).
      const position = await getPositionWithFallback();
      const { latitude, longitude, accuracy } = position.coords;

      set({
        lat: latitude,
        lng: longitude,
        accuracy,
        status: 'ready',
        error: null,
        promptDismissed: false,
      });

      const cityName = await reverseGeocodeCity(latitude, longitude);
      if (cityName) {
        set({ cityName });
      }
      return { lat: latitude, lng: longitude, cityName };
    } catch (err) {
      const message =
        err?.code === 1
          ? 'Location permission denied'
          : err?.code === 2
            ? 'Device location is turned off or unavailable'
            : err?.code === 3
              ? 'Location request timed out'
              : err?.message || 'Failed to get location';
      const status = err?.code === 1 ? 'denied' : 'unavailable';
      set({
        status,
        error: message,
      });
      return null;
    }
  },

  clearLocation: () =>
    set({
      lat: null,
      lng: null,
      cityName: null,
      accuracy: null,
      status: 'idle',
      error: null,
      requested: false,
      promptDismissed: false,
    }),
}));

export default useUserLocationStore;
