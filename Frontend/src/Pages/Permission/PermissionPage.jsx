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
      <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <div className="w-16 h-16 bg-green-100 text-green-700 rounded-full flex items-center justify-center mx-auto mb-6">
          <MapPin className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-4">
          Enable Location Access
        </h1>
        <p className="text-slate-600 mb-6">
          ThermaX maps reported urban heat across Pakistan. Your location
          lets us attach your report to the right neighbourhood and show
          you the heat risk near you. Public maps use snapped,
          grid-anonymised coordinates, not your exact position.
        </p>
        <ul className="text-left text-sm text-slate-600 space-y-3 mb-8 bg-slate-50 p-4 rounded-xl">
          <li className="flex items-start gap-2">
            <Thermometer className="w-4 h-4 mt-0.5 text-orange-500 shrink-0" />
            <span>Place your heat report on the map</span>
          </li>
          <li className="flex items-start gap-2">
            <MapPin className="w-4 h-4 mt-0.5 text-green-700 shrink-0" />
            <span>Show hotspots and advisories near you</span>
          </li>
          <li className="flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 mt-0.5 text-green-700 shrink-0" />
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
            onClick={handleGrant}
            disabled={requesting}
            className="w-full py-3 px-4 bg-green-700 hover:bg-green-800 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {requesting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Requesting…
              </>
            ) : (
              <>
                Grant location access <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
          {showHint && (
            <p role="status" className="text-sm text-slate-600">
              Still waiting. Check for a location prompt from your browser,
              usually near the address bar, and choose Allow. If no prompt
              appears, location may be blocked for this site in your
              browser settings.
            </p>
          )}
          <button
            onClick={() => navigate('/')}
            className="w-full py-3 px-4 text-slate-600 font-medium hover:bg-slate-50 rounded-xl transition-colors flex items-center justify-center gap-2 border border-slate-200"
          >
            <Home className="w-4 h-4" /> Return Home
          </button>
        </div>
      </div>
    </div>
  );
};

export default PermissionPage;
