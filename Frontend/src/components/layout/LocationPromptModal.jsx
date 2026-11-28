import React, { useState, useEffect } from 'react';
import { Navigation, MapPin, Lock, Loader2, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import useUserLocationStore from '../../stores/userLocationStore';

/**
 * Post-login location prompt modal.
 * Only displays for authenticated users when their location is off / not yet granted.
 * Clicking "Enable Location" invokes native browser geolocation to prompt the user
 * and automatically enables coordinates.
 */
export default function LocationPromptModal() {
  const { isAuthenticated } = useAuth();
  const lat = useUserLocationStore((s) => s.lat);
  const lng = useUserLocationStore((s) => s.lng);
  const status = useUserLocationStore((s) => s.status);
  const requestLocation = useUserLocationStore((s) => s.requestLocation);

  const [isDismissed, setIsDismissed] = useState(() => {
    return sessionStorage.getItem('thermax_location_prompt_dismissed') === 'true';
  });
  const [isEnabling, setIsEnabling] = useState(false);

  const hasCoords = lat != null && lng != null;

  // Listen for browser permission change (e.g. user toggles 🔒 lock icon to Allow)
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      let permStatus;
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          permStatus = perm;
          const handleChange = () => {
            if (perm.state === 'granted') {
              requestLocation({ force: true });
            }
          };
          perm.addEventListener('change', handleChange);
        })
        .catch(() => {});

      return () => {
        if (permStatus) {
          permStatus.onchange = null;
        }
      };
    }
  }, [requestLocation]);

  // Only display for authenticated users whose location is off / not ready
  if (!isAuthenticated) return null;
  if (hasCoords && status === 'ready') return null;
  if (isDismissed) return null;

  const handleEnableLocation = async () => {
    setIsEnabling(true);
    try {
      const res = await requestLocation({ force: true });
      if (res?.lat && res?.lng) {
        toast.success(
          res.cityName
            ? `Location enabled: ${res.cityName}`
            : 'Location enabled successfully!',
          { icon: '📍', id: 'geo-enabled-toast' }
        );
      } else {
        if (status === 'denied') {
          toast.error(
            'Location is blocked in browser settings. Please allow access via the 🔒 lock icon.',
            { id: 'geo-denied-toast' }
          );
        }
      }
    } catch (err) {
      console.error('Error enabling location:', err);
    } finally {
      setIsEnabling(false);
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    sessionStorage.setItem('thermax_location_prompt_dismissed', 'true');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-prompt-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl border border-slate-100 text-center">
        {/* Close Button */}
        <button
          type="button"
          onClick={handleDismiss}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors cursor-pointer"
          title="Dismiss for now"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Pulse Beacon Icon */}
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600 shadow-inner mb-4">
          <Navigation className="h-7 w-7 text-emerald-600" />
        </div>

        {/* Content */}
        <h3
          id="location-prompt-title"
          className="text-lg font-bold text-slate-900"
        >
          Enable Location Access
        </h3>
        <p className="mt-2 text-xs text-slate-600 leading-relaxed">
          ThermaX needs your device location to provide real-time neighborhood heat
          warnings, live weather conditions, and microclimate hotspots around your area.
        </p>

        {/* Browser Blocked Warning Guide */}
        {status === 'denied' && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-left text-xs text-amber-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-900">
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <span>Location is blocked in your browser</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              To allow access: click the <strong>🔒 lock / site settings</strong> icon next to the URL in your browser address bar, set <strong>Location</strong> to <strong>Allow</strong>, and then click below.
            </p>
          </div>
        )}

        {/* Action Button */}
        <div className="mt-6 flex flex-col gap-2">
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
                <span>{status === 'denied' ? 'Try Enabling Location Again' : 'Enable Location'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            className="text-xs font-medium text-slate-500 hover:text-slate-700 hover:underline cursor-pointer py-1"
          >
            Remind me later
          </button>
        </div>
      </div>
    </div>
  );
}
