import React, { useState, useEffect } from 'react';
import {
  Navigation,
  MapPin,
  SlidersHorizontal,
  Loader2,
  X,
  Smartphone,
  Laptop,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import useUserLocationStore from '../../stores/userLocationStore';

/**
 * Post-login location prompt modal.
 * Shows only for authenticated users when location is off / not yet enabled.
 * Works across mobile (iOS Safari, Android Chrome) and desktop/laptop browsers.
 */
export default function LocationPromptModal() {
  const { isAuthenticated } = useAuth();
  const lat = useUserLocationStore((s) => s.lat);
  const lng = useUserLocationStore((s) => s.lng);
  const status = useUserLocationStore((s) => s.status);
  const error = useUserLocationStore((s) => s.error);
  const promptDismissed = useUserLocationStore((s) => s.promptDismissed);
  const setPromptDismissed = useUserLocationStore((s) => s.setPromptDismissed);
  const requestLocation = useUserLocationStore((s) => s.requestLocation);

  const [isEnabling, setIsEnabling] = useState(false);

  const hasCoords = lat != null && lng != null;
  // Never show while a location request is in progress: the button already
  // shows its own spinner, and popping the modal up mid-request is the
  // flicker seen on the report page.
  const shouldShow =
    isAuthenticated &&
    status !== 'loading' &&
    !(hasCoords && status === 'ready') &&
    !promptDismissed;

  // Listen for browser permission toggles (e.g. toggling Location ON in URL bar menu)
  // and tab focus return (e.g. turning ON phone/Windows GPS in Settings and returning).
  useEffect(() => {
    if (!shouldShow) return undefined;

    let permStatus = null;
    const handlePermChange = () => {
      if (permStatus?.state === 'granted') {
        requestLocation({ force: true });
      } else if (permStatus?.state === 'denied') {
        useUserLocationStore.setState({
          status: 'denied',
          error: 'Location permission denied',
        });
      }
    };

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          permStatus = perm;
          // Do not start a location request here: the modal appearing must
          // never fire its own request (it duplicated the click's request
          // and flickered). The user starts one with the Enable button.
          if (perm.state === 'denied') {
            useUserLocationStore.setState({
              status: 'denied',
              error: 'Location permission denied',
            });
          }
          perm.addEventListener('change', handlePermChange);
        })
        .catch(() => {});
    }

    const handleReturnToTab = () => {
      if (document.visibilityState === 'hidden') return;
      requestLocation({ onlyIfGranted: true });
    };

    window.addEventListener('focus', handleReturnToTab);
    document.addEventListener('visibilitychange', handleReturnToTab);

    return () => {
      if (permStatus) {
        permStatus.removeEventListener('change', handlePermChange);
      }
      window.removeEventListener('focus', handleReturnToTab);
      document.removeEventListener('visibilitychange', handleReturnToTab);
    };
  }, [shouldShow, requestLocation]);

  if (!shouldShow) return null;

  const handleEnableLocation = async () => {
    setIsEnabling(true);
    try {
      const res = await requestLocation({ force: true });
      if (res?.lat != null && res?.lng != null) {
        toast.success(
          res.cityName
            ? `Location enabled: ${res.cityName}`
            : 'Location enabled successfully!',
          { icon: '📍', id: 'geo-enabled-toast' }
        );
        return;
      }

      const latest = useUserLocationStore.getState();
      if (latest.status === 'denied') {
        toast.error(
          'Location is set to "Not allowed" in your browser. Turn on Location in the address bar icon.',
          { id: 'geo-denied-toast', duration: 5000 }
        );
      } else if (latest.status === 'unavailable' || latest.status === 'unsupported') {
        toast.error(
          latest.error || 'Please turn on Location Services in your device settings.',
          { id: 'geo-unavailable-toast', duration: 5000 }
        );
      }
    } finally {
      setIsEnabling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-9999 flex items-center justify-center overflow-y-auto p-4 bg-slate-900/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-prompt-title"
    >
      <div className="relative my-auto w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 text-center">
        {/* Close Button */}
        <button
          type="button"
          onClick={() => setPromptDismissed(true)}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
          title="Dismiss for now"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Beacon Icon */}
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-inner mb-4">
          <Navigation className="h-7 w-7 text-emerald-600" />
        </div>

        <h3
          id="location-prompt-title"
          className="text-lg font-bold text-slate-900"
        >
          Enable Location Access
        </h3>
        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
          Your location is currently off. Turn on location access to see
          heat alerts, local weather, and nearby hotspots for where you are.
        </p>

        {/* Browser Blocked / "Not allowed" Help */}
        {status === 'denied' && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-left text-xs text-amber-950 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold">
              <SlidersHorizontal className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Browser Location is “Not allowed”</span>
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              Your browser blocked automatic location popups. Turn it on once:
            </p>
            <div className="space-y-1.5 text-[11px] text-amber-900">
              <div className="flex items-start gap-1.5">
                <Laptop className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
                <span>
                  <strong>Desktop / Laptop:</strong> Click the{' '}
                  <strong>site settings icon</strong> (left of the URL) or{' '}
                  <strong>pin icon</strong> (right of URL), switch{' '}
                  <strong>Location</strong> ON, and ensure Windows/Mac Location is ON.
                </span>
              </div>
              <div className="flex items-start gap-1.5">
                <Smartphone className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
                <span>
                  <strong>Mobile:</strong> Tap the URL bar icon (
                  <strong>⚙️ / aA</strong>) → <strong>Permissions / Settings</strong> →{' '}
                  allow <strong>Location</strong>, and turn ON phone GPS.
                </span>
              </div>
            </div>
          </div>
        )}

        {/* OS / Device GPS Turned Off Help */}
        {(status === 'unavailable' || status === 'unsupported') && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 text-left text-xs text-amber-950 space-y-1.5">
            <p className="font-semibold">Device location is turned off</p>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              {error ||
                'Turn on Location / GPS in your Windows, Mac, Android, or iPhone settings, then return to this tab.'}
            </p>
          </div>
        )}

        {/* Action Button: shown only when browser can still prompt */}
        {status !== 'denied' &&
          status !== 'unavailable' &&
          status !== 'unsupported' && (
            <div className="mt-6">
              <button
                type="button"
                onClick={handleEnableLocation}
                disabled={isEnabling}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 px-4 text-xs sm:text-sm font-semibold text-white shadow-md hover:bg-emerald-700 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {isEnabling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enabling Location…</span>
                  </>
                ) : (
                  <>
                    <MapPin className="w-4 h-4" />
                    <span>Enable Location</span>
                  </>
                )}
              </button>
            </div>
          )}
      </div>
    </div>
  );
}
