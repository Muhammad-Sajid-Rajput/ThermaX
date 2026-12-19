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

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white shadow-sm ${
        locationError && !hasCoords ? 'p-3' : 'p-4'
      } ${className}`}
      role="region"
      aria-label="Live weather at your location"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Conditions right now
          </p>
          <h2 className="text-base font-bold text-slate-900 mt-0.5">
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
          className="shrink-0 min-h-10 min-w-10 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          title="Refresh location and weather"
          aria-label="Refresh location and weather"
        >
          <Navigation className="w-4 h-4" />
        </button>
      </div>

      {isLocating && !hasCoords && (
        <p className="mt-3 text-sm text-slate-500 flex items-center gap-2">
          <span className="w-4 h-4 border-2 border-green-500/30 border-t-green-600 rounded-full animate-spin" />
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
        <div className="mt-3 flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <CloudOff className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Weather unavailable</p>
            <p className="mt-0.5">{weatherError}</p>
            <button
              type="button"
              onClick={() => refetchWeather()}
              className="mt-2 min-h-10 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {hasCoords && !isLoadingWeather && weather && !weatherError && (
        <div className="mt-4 space-y-3">
          {weather.alerts?.extremeHeat && (
            <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {weather.alerts.message}
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-lg bg-orange-50 px-3 py-2">
              <div className="flex items-center gap-1 text-xs text-orange-700">
                <Thermometer className="w-3.5 h-3.5" /> Temperature
              </div>
              <p className="text-lg font-bold text-orange-900">
                {weather.temperature != null ? `${weather.temperature}\u00b0C` : 'Not recorded'}
              </p>
            </div>
            <div className="rounded-lg bg-green-50 px-3 py-2">
              <div className="flex items-center gap-1 text-xs text-green-700">
                <Droplets className="w-3.5 h-3.5" /> Humidity
              </div>
              <p className="text-lg font-bold text-green-900">
                {weather.humidity != null ? `${weather.humidity}%` : 'Not recorded'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="flex items-center gap-1 text-xs text-slate-600">
                <Wind className="w-3.5 h-3.5" /> Wind
              </div>
              <p className="text-lg font-bold text-slate-900">
                {weather.windKph != null ? `${weather.windKph} km/h` : 'Not recorded'}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 sm:col-span-1 col-span-2">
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
