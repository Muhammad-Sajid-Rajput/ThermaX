import { create } from 'zustand';

const API_BASE_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
    ? import.meta.env.VITE_API_BASE_URL
    : '';


// "Not now" on the location prompt is remembered for 30 days in this
// browser, so the prompt asks once instead of reappearing on every page,
// reload, and auth state change. After 30 days it may ask again.
export const LOCATION_PROMPT_DISMISSED_KEY =
  'thermax_location_prompt_dismissed_at';
export const LOCATION_PROMPT_DISMISS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function isLocationPromptDismissed(now = Date.now()) {
  try {
    const raw = localStorage.getItem(LOCATION_PROMPT_DISMISSED_KEY);
    const dismissedAt = Number(raw);
    if (!raw || !Number.isFinite(dismissedAt)) return false;
    return now - dismissedAt < LOCATION_PROMPT_DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

function persistLocationPromptDismissed(dismissed) {
  try {
    if (dismissed) {
      localStorage.setItem(LOCATION_PROMPT_DISMISSED_KEY, String(Date.now()));
    } else {
      localStorage.removeItem(LOCATION_PROMPT_DISMISSED_KEY);
    }
  } catch {
    // Storage can be unavailable (private mode, quota). The in-memory
    // flag still covers this session.
  }
}

const reverseCityCache = new Map();
let inFlightLocationRequest = null;

async function reverseGeocodeCity(latitude, longitude) {
  const key = `${Number(latitude).toFixed(2)},${Number(longitude).toFixed(2)}`;
  if (reverseCityCache.has(key)) {
    return reverseCityCache.get(key);
  }

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 5000) : null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/geocode/reverse?lat=${latitude}&lon=${longitude}&zoom=10`,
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
    const cleaned = raw
      ? raw.replace(/\s+(District|Tehsil|Taluka|Sub-Division)$/i, '').trim()
      : null;
    if (cleaned) reverseCityCache.set(key, cleaned);
    return cleaned;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getPositionWithFallback() {
  // Watchdog: some browsers never call either geolocation callback
  // (blocked permission prompt, automation), which left the card on
  // "Detecting your location…" forever. Resolve as unavailable.
  const watchdog = new Promise((_, reject) => {
    setTimeout(() => {
      const err = new Error('Location request timed out');
      err.code = 3;
      reject(err);
    }, 12000);
  });
  return Promise.race([watchdog, getPositionAttempt()]);
}

function getPositionAttempt() {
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
  promptDismissed: isLocationPromptDismissed(),

  setPromptDismissed: (dismissed) => {
    persistLocationPromptDismissed(Boolean(dismissed));
    set({ promptDismissed: Boolean(dismissed) });
  },
  // Called on every auth state change. It must respect a remembered
  // dismissal, never reset it, or the prompt returns on the next page.
  openPrompt: () => set({ promptDismissed: isLocationPromptDismissed() }),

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

    // A request already in flight is shared by every caller, forced or not:
    // overlapping getCurrentPosition calls are what made the location modal
    // flicker (each one flips status loading/ready at a different time).
    if (inFlightLocationRequest) {
      return inFlightLocationRequest;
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
        // permissions.query can hang in some browsers; do not wait forever.
        const perm = await Promise.race([
          navigator.permissions.query({ name: 'geolocation' }),
          new Promise((resolve) =>
            setTimeout(() => resolve({ state: 'unavailable' }), 3000)
          ),
        ]);
        if (perm.state === 'unavailable') {
          set({
            status: 'unavailable',
            error: 'Location is unavailable in this browser',
            requested: true,
          });
          return null;
        }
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

    const run = (async () => {
      try {
        // Called synchronously in the click microtask when onlyIfGranted=false (required by iOS Safari).
        const position = await getPositionWithFallback();
        const { latitude, longitude, accuracy } = position.coords;

        persistLocationPromptDismissed(false);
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
      } finally {
        if (inFlightLocationRequest === run) {
          inFlightLocationRequest = null;
        }
      }
    })();

    inFlightLocationRequest = run;
    return run;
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
      // Logout clears coordinates, not the remembered dismissal.
      promptDismissed: isLocationPromptDismissed(),
    }),
}));

export default useUserLocationStore;
