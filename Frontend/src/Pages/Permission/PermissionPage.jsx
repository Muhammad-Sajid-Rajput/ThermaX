import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { MapPin, ShieldCheck, Thermometer, ArrowRight, Home } from 'lucide-react';
import useUserLocationStore from '../../stores/userLocationStore';

/**
 * `/permission`: location permission explainer + request page.
 *
 * Linked from PermissionDeniedPage's "Try Again" button. Explains why
 * ThermaX needs geolocation, then triggers the browser permission prompt.
 * Success → back to where the user came from (default /report).
 * Denial → /permission/denied with recovery instructions.
 */
const PermissionPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const requestLocation = useUserLocationStore((s) => s.requestLocation);
  const [requesting, setRequesting] = useState(false);
  const [showHint, setShowHint] = useState(false);

  // If the browser prompt is ignored, say where to look instead of
  // spinning forever with no explanation.
  useEffect(() => {
    if (!requesting) {
      setShowHint(false);
      return undefined;
    }
    const timer = setTimeout(() => setShowHint(true), 8000);
    return () => clearTimeout(timer);
  }, [requesting]);

  const returnTo = location.state?.from || '/report';

  const handleGrant = async () => {
    setRequesting(true);
    try {
      const result = await requestLocation();
      if (result) {
        navigate(returnTo, { replace: true });
      } else {
        navigate('/permission/denied', { replace: true, state: { from: returnTo } });
      }
    } finally {
      setRequesting(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4">
      <div className="w-full max-w-md border border-slate-300 border-t-4 border-t-green-800 bg-white p-6 text-center sm:p-8">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-green-100 text-green-800" aria-hidden="true">
          <MapPin className="w-8 h-8" />
        </div>
        <h1 className="mb-4 font-serif text-3xl font-bold text-slate-900">
          Enable Location Access
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-slate-600 sm:text-base">
          ThermaX maps reported urban heat across Pakistan. Your location
          lets us attach your report to the right neighbourhood and show
          you the heat risk near you. Public maps use snapped,
          grid-anonymised coordinates, not your exact position.
        </p>
        <ul className="mb-8 space-y-3 border border-slate-200 bg-slate-50 p-4 text-left text-sm leading-relaxed text-slate-700">
          <li className="flex items-start gap-2">
            <Thermometer className="w-4 h-4 mt-0.5 text-amber-700 shrink-0" aria-hidden="true" />
            <span>Place your heat report on the map</span>
          </li>
          <li className="flex items-start gap-2">
            <MapPin className="w-4 h-4 mt-0.5 text-green-800 shrink-0" aria-hidden="true" />
            <span>Show hotspots and advisories near you</span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 mt-0.5 text-green-800 shrink-0" aria-hidden="true" />
            <span>
              Your reports appear publicly with snapped, coarsened
              coordinates only. No name, identity, or precise trail is ever
              shown on the public map. Your account stays linked to the
              report privately so moderators can review it and follow up if
              needed.
            </span>
          </li>
        </ul>
        <div className="space-y-3">
          <button
            type="button"
            onClick={handleGrant}
            disabled={requesting}
            className="flex min-h-11 w-full items-center justify-center gap-2 bg-green-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {requesting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" aria-hidden="true" />
                Requesting…
              </>
            ) : (
              <>
                Grant location access <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            )}
          </button>
          {showHint && (
            <p role="status" className="border border-slate-200 bg-slate-50 p-3 text-left text-sm leading-relaxed text-slate-700">
              Still waiting. Check for a location prompt from your browser,
              usually near the address bar, and choose Allow. If no prompt
              appears, location may be blocked for this site in your
              browser settings.
            </p>
          )}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <Home className="w-4 h-4" aria-hidden="true" /> Return Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default PermissionPage;
