import {
  Navigation,
  Thermometer,
  Droplets,
  Wind,
  AlertTriangle,
  CloudOff,
  MapPinOff,
} from 'lucide-react';
import useLocationWeather from '../../hooks/data/useLocationWeather';
import useUserLocationStore from '../../stores/userLocationStore';
import { formatTimestamp } from '../../services/api.js';
import { useEffect } from 'react';
import { toast } from 'react-hot-toast';

export default function LiveWeatherCard({ className = '' }) {
  const {
    lat,
    lon,
    weather,
    isLocating,
    isLoadingWeather,
    locationError,
    weatherError,
    requestLocation,
    refetchWeather,
  } = useLocationWeather({ autoLocate: true });

  const hasCoords = lat != null && lon != null;
  // One location presentation at a time: while the location prompt modal
  // is up (not dismissed) it carries the message, so this card stays quiet
  // behind it. After "Not now" the compact line below is the only one.
  const promptDismissed = useUserLocationStore((s) => s.promptDismissed);

  // Errors are top-right notifications, not boxes inside the card.
  useEffect(() => {
    if (!weatherError) return;
    toast.custom(
      (t) => (
        <div className="flex items-start gap-3 border border-l-4 border-red-300 bg-white px-4 py-3 shadow-md" role="alert">
          <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
          <div className="text-sm text-slate-800">
            <p className="font-semibold">Weather unavailable</p>
            <p className="mt-0.5">{weatherError}</p>
            <button type="button" onClick={() => { toast.dismiss(t.id); refetchWeather(); }} className="mt-2 min-h-11 border border-red-300 bg-white px-3 font-semibold text-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
              Try again
            </button>
          </div>
          <button type="button" aria-label="Dismiss notification" onClick={() => toast.dismiss(t.id)} className="min-h-11 min-w-11 text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">×</button>
        </div>
      ),
      { id: 'dashboard-weather-error', duration: 8000 }
    );
  }, [weatherError, refetchWeather]);

  return (
    <div
      className={`border border-slate-300 bg-white ${
        locationError && !hasCoords ? 'p-3' : 'p-4'
      } ${className}`}
      role="region"
      aria-label="Live weather at your location"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            Conditions right now
          </p>
          <h2 className="font-[Georgia,serif] text-xl font-semibold text-slate-900 mt-0.5">
            {weather?.location ?? (hasCoords ? 'Loading area…' : 'Your location')}
          </h2>
        </div>
        <button
          type="button"
          onClick={() =>
            requestLocation({ force: true }).then((res) => {
              if (res?.lat) {
                refetchWeather();
              } else {
                useUserLocationStore.getState().openPrompt();
              }
            })
          }
          className="shrink-0 min-h-11 min-w-11 flex items-center justify-center border border-slate-300 text-slate-700 hover:bg-green-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          title="Refresh location and weather"
          aria-label="Refresh location and weather"
        >
          <Navigation className="w-4 h-4" />
        </button>
      </div>

      {isLocating && !hasCoords && (
        <p className="mt-3 text-sm text-slate-500 flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-green-500/30 border-t-green-600 rounded-full animate-spin motion-reduce:animate-none" />
          Detecting your location…
        </p>
      )}

      {locationError && !hasCoords && promptDismissed && (
        <p className="mt-2 flex items-start gap-2 text-sm text-slate-600">
          <MapPinOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            <span className="font-medium text-slate-700">Location unavailable.</span>{' '}
            {locationError}
          </span>
        </p>
      )}

      {hasCoords && isLoadingWeather && (
        <p className="mt-3 text-sm text-slate-500">Loading weather from ThermaX API…</p>
      )}

      {weatherError && (
        <p className="mt-3 text-sm text-slate-600">Weather unavailable. See the notification for details.</p>
      )}

      {hasCoords && !isLoadingWeather && weather && !weatherError && (
        <div className="mt-4 space-y-3">
          {weather.alerts?.extremeHeat && (
            <div className="flex gap-2 border border-l-4 border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {weather.alerts.message}
            </div>
          )}
          <div className="grid grid-cols-2 border border-slate-200 divide-x divide-y sm:grid-cols-4 sm:divide-y-0">
            <div className="bg-white px-3 py-2.5">
              <div className="flex items-center gap-1 text-xs text-orange-700">
                <Thermometer className="w-3.5 h-3.5" /> Temperature
              </div>
              <p className="font-[Georgia,serif] text-xl font-semibold tabular-nums text-orange-900">
                {weather.temperature != null ? `${weather.temperature}\u00b0C` : 'Not recorded'}
              </p>
            </div>
            <div className="bg-white px-3 py-2.5">
              <div className="flex items-center gap-1 text-xs text-green-700">
                <Droplets className="w-3.5 h-3.5" /> Humidity
              </div>
              <p className="font-[Georgia,serif] text-xl font-semibold tabular-nums text-green-900">
                {weather.humidity != null ? `${weather.humidity}%` : 'Not recorded'}
              </p>
            </div>
            <div className="bg-white px-3 py-2.5">
              <div className="flex items-center gap-1 text-xs text-slate-600">
                <Wind className="w-3.5 h-3.5" /> Wind
              </div>
              <p className="font-[Georgia,serif] text-xl font-semibold tabular-nums text-slate-900">
                {weather.windKph != null ? `${weather.windKph} km/h` : 'Not recorded'}
              </p>
            </div>
            <div className="bg-white px-3 py-2.5">
              <p className="text-xs text-slate-500">Condition</p>
              <p className="text-sm font-semibold text-slate-900 leading-snug">
                {weather.condition || 'Not recorded'}
              </p>
            </div>
          </div>
          {(() => {
            const observedAt =
              weather.observedAt || weather.observationTime || weather.timestamp || weather.updatedAt;
            const observedDate = observedAt ? new Date(observedAt) : null;
            const details = [
              weather.heatIndex != null ? `Heat index ${weather.heatIndex}\u00b0C` : null,
              weather.uv != null ? `UV index ${weather.uv}` : null,
              weather.cached ? 'Cached reading' : null,
              observedDate && !Number.isNaN(observedDate.getTime())
                ? `Observed ${formatTimestamp(observedAt)}`
                : null,
            ].filter(Boolean);
            return details.length ? (
              <p className="text-[13px] text-slate-600">{details.join(' \u00b7 ')}</p>
            ) : null;
          })()}
        </div>
      )}
    </div>
  );
}
