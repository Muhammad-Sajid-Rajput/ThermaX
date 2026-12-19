import React, { useState, useEffect } from 'react';
import {
  Navigation,
  MapPin,
  SlidersHorizontal,
  Loader2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import useUserLocationStore from '../../stores/userLocationStore';
import Modal from '../ui/Modal';
import { useMediaQuery } from '../../hooks/useOverlay';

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
  // One instruction set for the device in hand, never desktop and mobile
  // side by side.
  const isTouchDevice = useMediaQuery('(pointer: coarse)');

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
          { id: 'geo-enabled-toast' }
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

  const canPrompt =
    status !== 'denied' &&
    status !== 'unavailable' &&
    status !== 'unsupported';

  return (
    <Modal
      title="Enable location access"
      onClose={() => setPromptDismissed(true)}
      closeLabel="Dismiss location prompt"
      zClassName="z-[9999]"
      footer={
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            data-autofocus={canPrompt ? undefined : true}
            onClick={() => setPromptDismissed(true)}
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            Not now
          </button>
          {canPrompt && (
            <button
              type="button"
              data-autofocus
              onClick={handleEnableLocation}
              disabled={isEnabling}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
            >
              {isEnabling ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Enabling location...</span>
                </>
              ) : (
                <>
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Enable location</span>
                </>
              )}
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
          <Navigation className="h-7 w-7" aria-hidden="true" />
        </div>
        <p className="text-sm leading-relaxed text-slate-600">
          Your location is currently off. Turn on location access to see
          heat alerts, local weather, and nearby hotspots for where you are.
        </p>
      </div>

      {/* Browser blocked help: plain steps for this device only */}
      {status === 'denied' && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left text-sm text-amber-950">
          <p className="flex items-center gap-1.5 font-semibold">
            <SlidersHorizontal
              className="h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
            Location is blocked in your browser
          </p>
          <p className="mt-1.5 leading-relaxed text-amber-900">
            {isTouchDevice
              ? 'Tap the site settings icon in the address bar, open Permissions, and allow Location. Also check that Location is turned on in your phone settings, then come back to this tab.'
              : 'Click the site settings icon at the left of the address bar and set Location to Allow. Also check that location is turned on in your computer settings, then come back to this tab.'}
          </p>
        </div>
      )}

      {/* Device location turned off help */}
      {(status === 'unavailable' || status === 'unsupported') && (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-left text-sm text-amber-950">
          <p className="font-semibold">Device location is turned off</p>
          <p className="mt-1.5 leading-relaxed text-amber-900">
            {error ||
              'Turn on Location in your device settings, then return to this tab.'}
          </p>
        </div>
      )}
    </Modal>
  );
}
