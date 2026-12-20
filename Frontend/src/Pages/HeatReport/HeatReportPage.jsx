import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import MiniMap from './MiniMap';
import { detectAreaName, submitHeatReport, buildReportFormData, getSubmissionErrorMessage, formatTimestamp } from '../../services/api';
import { fetchCurrentWeather } from '../../services/weatherService';
import useWeather from '../../hooks/data/useWeather';
import useUserLocationStore from '../../stores/userLocationStore';
import UploadProgress from '../../components/ui/UploadProgress';
import Modal from '../../components/ui/Modal';
import {
  validateReportStep,
  validateReportForm,
  DESCRIPTION_MAX_LENGTH,
} from './reportValidation';
import { severityLabel, humaniseCategory } from '../../utils/reportLabels.js';
import {
  MapPin,
  Clock,
  AlertTriangle,
  CheckCircle,
  Thermometer,
  FileText,
  Flame,
  Navigation,
  Check,
  Camera,
  Pencil,
  Smile,
  Meh,
  Frown,
  ThermometerSun,
} from 'lucide-react';
import { isLocationInPakistan } from '../../utils/city';

const getLocalDateTimeString = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};
const steps = [
  { id: 1, label: 'Location' },
  { id: 2, label: 'Severity' },
  { id: 3, label: 'Evidence' },
  { id: 4, label: 'Review' },
];
const causes = [
  'Lack of trees or shade',
  'Hot asphalt or paved roads',
  'Metal roofs reflecting heat',
  'Crowded bus or transit stop',
  'Blocked breeze or trapped heat',
];

// Labels and colours match utils/reportLabels.js (Level 3 is High).
const SEVERITY_LEVELS = [
  {
    level: 1,
    label: 'Mild',
    icon: Smile,
    colorBar: 'bg-green-500',
    activeBorder: 'border-green-500 ring-2 ring-green-700/20',
    activeBg: 'bg-green-50/60',
    activeTile: 'bg-green-100 text-green-800',
    activeText: 'text-green-900',
  },
  {
    level: 2,
    label: 'Moderate',
    icon: Meh,
    colorBar: 'bg-amber-400',
    activeBorder: 'border-amber-400 ring-2 ring-amber-400/20',
    activeBg: 'bg-amber-50/60',
    activeTile: 'bg-amber-100 text-amber-800',
    activeText: 'text-amber-900',
  },
  {
    level: 3,
    label: 'High',
    icon: Frown,
    colorBar: 'bg-amber-500',
    activeBorder: 'border-amber-500 ring-2 ring-amber-500/20',
    activeBg: 'bg-amber-50/70',
    activeTile: 'bg-amber-100 text-amber-900',
    activeText: 'text-amber-950',
  },
  {
    level: 4,
    label: 'Severe',
    icon: ThermometerSun,
    colorBar: 'bg-orange-500',
    activeBorder: 'border-orange-500 ring-2 ring-orange-500/20',
    activeBg: 'bg-orange-50/70',
    activeTile: 'bg-orange-100 text-orange-950',
    activeText: 'text-orange-950',
  },
  {
    level: 5,
    label: 'Extreme',
    icon: Flame,
    colorBar: 'bg-red-500',
    activeBorder: 'border-red-500 ring-2 ring-red-500/20',
    activeBg: 'bg-red-50/70',
    activeTile: 'bg-red-100 text-red-950',
    activeText: 'text-red-950',
  },
];

// Which error keys to clear when a field changes, so an error disappears
// as soon as the user starts fixing that field.
const ERROR_KEYS_BY_FIELD = {
  latitude: ['latitude', 'location'],
  longitude: ['longitude', 'location'],
  severity: ['severity'],
  observedAt: ['observedAt'],
  description: ['description'],
};

const inputClass = (hasError) =>
  `w-full min-h-11 rounded-none border bg-white px-4 py-3 text-sm font-medium text-slate-700 outline-none transition-all focus-visible:ring-2 ${
    hasError
      ? 'border-red-500 focus:border-red-500 focus-visible:ring-red-500/20'
      : 'border-slate-200 focus:border-green-500 focus-visible:ring-green-700/20'
  }`;

const helperClass = 'text-sm text-slate-600';
const errorTextClass = 'text-sm font-medium text-red-700';

function RequiredMark() {
  return (
    <span aria-hidden="true" className="text-red-600">
      *
    </span>
  );
}

// True at the lg breakpoint and up, where the map lives in the sidebar.
// Below lg the map renders inside step 1 instead, above Continue. Only
// one MiniMap is mounted at a time so Leaflet never initialises inside
// a display:none container.
function useIsDesktop() {
  const query = '(min-width: 1024px)';
  const [isDesktop, setIsDesktop] = useState(
    () =>
      typeof window === 'undefined' ||
      typeof window.matchMedia !== 'function' ||
      window.matchMedia(query).matches
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const onChange = (event) => setIsDesktop(event.matches);
    setIsDesktop(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

const initialForm = () => ({
  latitude: '',
  longitude: '',
  areaName: '',
  severity: '',
  causes: [],
  observedAt: getLocalDateTimeString(),
  description: '',
});

function HeatReport() {
  const { isAuthenticated, requireAuth } = useAuth();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const [step, setStep] = useState(1);
  // Check if user is authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      requireAuth('/login');
      return;
    }
  }, [isAuthenticated, requireAuth]);
  const [isLocating, setIsLocating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState(null); // safe message string after a failed submission
  const [uploadProgress, setUploadProgress] = useState(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState(initialForm);
  // Where the coordinates came from, so weather copy never claims the
  // report point is "your location" when it was typed or pinned.
  const [locationSource, setLocationSource] = useState(null);
  // Last reverse-geocoded area name, kept separate from the field value
  // so Review can explain entered vs detected instead of silently
  // replacing what the user typed.
  const [detectedArea, setDetectedArea] = useState('');
  const detectedAreaRef = useRef('');
  const [isDirty, setIsDirty] = useState(false);
  const errorSummaryRef = useRef(null);
  const [errorFocusCount, setErrorFocusCount] = useState(0);
  const userLat = useUserLocationStore((s) => s.lat);
  const userLng = useUserLocationStore((s) => s.lng);
  const geoStatus = useUserLocationStore((s) => s.status);
  const requestLocation = useUserLocationStore((s) => s.requestLocation);
  const appliedUserGeo = useRef(false);

  const hasCoords =
    form.latitude !== '' &&
    form.longitude !== '' &&
    form.latitude != null &&
    form.longitude != null &&
    Number.isFinite(Number(form.latitude)) &&
    Number.isFinite(Number(form.longitude));

  const mapCenter = useMemo(
    () => [
      hasCoords ? Number(form.latitude) : userLat || 30.3753,
      hasCoords ? Number(form.longitude) : userLng || 69.3451,
    ],
    [hasCoords, form.latitude, form.longitude, userLat, userLng]
  );

  const reportPin = hasCoords
    ? [Number(form.latitude), Number(form.longitude)]
    : null;

  const isInPakistan = useMemo(
    () => hasCoords && isLocationInPakistan(form.latitude, form.longitude),
    [hasCoords, form.latitude, form.longitude]
  );
  const outsidePakistan = hasCoords && !isInPakistan;

  const updateForm = (patch, { userEdit = false } = {}) => {
    setForm((current) => ({ ...current, ...patch }));
    if (userEdit) setIsDirty(true);
    setErrors((current) => {
      const next = { ...current };
      let changed = false;
      for (const field of Object.keys(patch)) {
        for (const key of ERROR_KEYS_BY_FIELD[field] || []) {
          if (next[key]) {
            delete next[key];
            changed = true;
          }
        }
      }
      return changed ? next : current;
    });
  };

  // Fill the area field from reverse geocoding only when it is empty or
  // still holds the previous detected name. A name the user typed is
  // never overwritten; the detected name is remembered for Review.
  const applyDetectedArea = (areaName) => {
    if (!areaName) return;
    const previousDetected = detectedAreaRef.current;
    detectedAreaRef.current = areaName;
    setDetectedArea(areaName);
    setForm((current) =>
      !current.areaName || current.areaName === previousDetected
        ? { ...current, areaName }
        : current
    );
  };

  const showErrors = (nextErrors, jumpToStep) => {
    // Popup summary plus inline field errors and the focused summary.
    const first = Object.values(nextErrors)[0];
    if (first) toast.error(first);
    setErrors(nextErrors);
    if (jumpToStep) setStep(jumpToStep);
    setErrorFocusCount((count) => count + 1);
  };

  // Move focus to the error summary after a failed Continue or Submit,
  // so the failure is announced and visible even on mobile where the
  // button sits far below the summary.
  useEffect(() => {
    if (errorFocusCount > 0) {
      errorSummaryRef.current?.focus();
    }
  }, [errorFocusCount, step, errors]);

  // Warn before leaving with unsaved changes. In-app route blocking
  // needs a data router (the app uses BrowserRouter), so this covers
  // tab close, reload and leaving the site.
  useEffect(() => {
    if (!isDirty || showSuccessModal) return undefined;
    const onBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty, showSuccessModal]);

  useEffect(() => {
    requestLocation({ onlyIfGranted: true });
  }, [requestLocation]);

  useEffect(() => {
    if (userLat == null || userLng == null || appliedUserGeo.current) {
      return;
    }
    appliedUserGeo.current = true;
    const applyLocation = async () => {
      updateForm({ latitude: userLat, longitude: userLng });
      setLocationSource('device');
      try {
        const areaName = await detectAreaName(userLat, userLng);
        applyDetectedArea(areaName);
      } catch {
        /* area name optional */
      }
    };
    applyLocation();
  }, [userLat, userLng]);

  const {
    data: ambientWeather,
    isLoading: weatherLoading,
    isError: weatherError,
  } = useWeather(form.latitude, form.longitude, {
    save: false,
    // Never query with an empty or half-typed coordinate, and do not
    // fetch weather for a point the form will reject as outside Pakistan.
    enabled: hasCoords && isInPakistan,
  });

  const handleNext = () => {
    const stepErrors = validateReportStep(form, step);
    if (Object.keys(stepErrors).length > 0) {
      showErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((current) => Math.min(current + 1, 4));
  };

  const handleGetLocation = async () => {
    setIsLocating(true);
    appliedUserGeo.current = false;
    const coords = await requestLocation({ force: true });
    if (!coords) {
      const err = useUserLocationStore.getState().error;
      toast.error(err || 'Failed to get location');
      setIsLocating(false);
      return;
    }
    updateForm({ latitude: coords.lat, longitude: coords.lng }, { userEdit: true });
    setLocationSource('device');
    try {
      const areaName = await detectAreaName(coords.lat, coords.lng);
      applyDetectedArea(areaName);
      toast.success(areaName ? `Location: ${areaName}` : 'Location updated');
    } catch {
      toast.success('Coordinates updated');
    } finally {
      setIsLocating(false);
      appliedUserGeo.current = true;
    }
  };

  const handleCoordsBlur = async () => {
    if (hasCoords && isInPakistan) {
      try {
        const areaName = await detectAreaName(Number(form.latitude), Number(form.longitude));
        applyDetectedArea(areaName);
      } catch {
        /* optional */
      }
    }
  };

  const handlePinClick = async ({ lat, lng }) => {
    updateForm(
      { latitude: lat.toFixed(6), longitude: lng.toFixed(6) },
      { userEdit: true }
    );
    setLocationSource('map');
    if (isLocationInPakistan(lat, lng)) {
      try {
        const areaName = await detectAreaName(lat, lng);
        applyDetectedArea(areaName);
      } catch {
        /* optional */
      }
    }
  };

  const resetForm = () => {
    setForm(initialForm());
    setStep(1);
    setErrors({});
    setDetectedArea('');
    detectedAreaRef.current = '';
    setLocationSource(null);
    setIsDirty(false);
    setUploadError(null);
    setUploadProgress(null);
    appliedUserGeo.current = true;
  };

  const handleSubmit = async () => {
    // Revalidate every step, not just Review: coordinates or severity
    // may have become invalid after their step was completed.
    const { errors: allErrors, firstInvalidStep } = validateReportForm(form);
    if (firstInvalidStep != null) {
      showErrors(allErrors, firstInvalidStep);
      return;
    }
    setErrors({});
    setIsSubmitting(true);
    setUploadError(null);
    setUploadProgress(0);
    try {
      let temperature;
      try {
        const weather = await fetchCurrentWeather(
          Number(form.latitude),
          Number(form.longitude),
          { save: true }
        );
        temperature = weather.heatIndex ?? weather.temperature;
      } catch {
        temperature = ambientWeather?.heatIndex ?? ambientWeather?.temperature;
      }

      // Validation has already rejected a future observation time, so
      // the value is sent as entered, never silently clamped.
      const observed = new Date(form.observedAt);
      const reportPayload = {
        ...form,
        description: form.description.trim(),
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        observedAt: observed.toISOString(),
        temperature,
      };
      const body = buildReportFormData(reportPayload);

      await submitHeatReport(body, {
        onUploadProgress: (event) => {
          if (event.total) {
            setUploadProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
      });
      setUploadProgress(100);
      setIsDirty(false);
      setShowSuccessModal(true);
    } catch (err) {
      // Distinguish network failure / server error / validation error with
      // safe, meaningful text, only the status code and a server-provided
      // message string ever reach the UI (see getSubmissionErrorMessage).
      const message = getSubmissionErrorMessage(err);
      setUploadError(message);
      setUploadProgress(null);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const errorMessages = Object.values(errors);
  const areaWasAutoFilled =
    Boolean(detectedArea) && form.areaName === detectedArea;
  const areaDiffersFromDetected =
    Boolean(detectedArea) &&
    Boolean(form.areaName) &&
    form.areaName !== detectedArea;
  const observedDate = form.observedAt ? new Date(form.observedAt) : null;
  const observedLabel =
    observedDate && !Number.isNaN(observedDate.getTime())
      ? formatTimestamp(form.observedAt)
      : 'Not set';

  const mapBlock = (
    <div>
      <MiniMap
        center={mapCenter}
        zoom={reportPin ? 15 : 6}
        pin={reportPin}
        pinSeverity={form.severity || null}
        onPinClick={handlePinClick}
        label={
          reportPin
            ? `Map preview with the report pin at ${form.latitude}, ${form.longitude}`
            : 'Map preview. No report pin placed yet.'
        }
      />
      <p className={`${helperClass} mt-2`}>
        {reportPin
          ? 'The pin marks your report location. Click the map to move it, or edit the coordinates.'
          : 'Click the map to place the report pin, or type the coordinates.'}
      </p>
    </div>
  );

  const editButton = (targetStep, sectionName) => (
    <button
      type="button"
      onClick={() => setStep(targetStep)}
      aria-label={`Edit ${sectionName}`}
      className="ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-sm font-semibold text-green-700 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700/30"
    >
      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
      Edit
    </button>
  );

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b-2 border-green-900 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-green-700">
            Report heat
          </p>
          <h1 className="mt-1 font-[Georgia,serif] text-3xl font-semibold text-slate-900 sm:text-4xl">
            Submit Heat Report
          </h1>
          <p className="mt-1 max-w-xl text-sm leading-snug text-slate-600 sm:text-base">
            Report urban heat observations and help identify problem areas.
            Four short steps. Your answers stay if you go back a step.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex min-h-11 items-center gap-2 border border-slate-300 bg-white px-3 py-2">
            <Flame className="w-4 h-4 text-green-700" />
            <span className="text-sm font-medium text-slate-700">
              Step {step} of {steps.length}
            </span>
          </div>
        </div>
      </div>
      {/* Progress Stepper */}
      <nav
        aria-label="Report progress"
        className="border border-slate-300 bg-white p-4 sm:p-6"
      >
        <div className="relative">
          <div
            className="absolute top-5 left-0 right-0 -translate-y-1/2 px-5"
            aria-hidden="true"
          >
            <div className="w-full border-t-2 border-slate-200"></div>
          </div>
          <ol className="relative flex justify-between">
            {steps.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => item.id <= step && setStep(item.id)}
                  disabled={item.id > step}
                  aria-current={item.id === step ? 'step' : undefined}
                  aria-label={`Step ${item.id}: ${item.label}${
                    item.id < step ? ' (completed)' : ''
                  }`}
                  className="flex min-h-11 min-w-11 flex-col items-center px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed"
                >
                  <span
                    aria-hidden="true"
                    className={`relative z-10 flex h-11 w-11 items-center justify-center border-2 transition-all ${
                      item.id === step
                        ? 'border-green-700 bg-green-700 text-white'
                        : item.id < step
                          ? 'border-green-700 bg-green-700 text-white hover:bg-green-800'
                          : 'border-slate-300 bg-white text-slate-500'
                    }`}
                  >
                    {item.id < step ? (
                      <CheckCircle className="h-5 w-5" />
                    ) : (
                      <span className="text-sm font-semibold">{item.id}</span>
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`mt-2 text-xs font-medium text-center ${
                      item.id <= step ? 'text-green-700' : 'text-slate-600'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </nav>
      {/* Error summary */}
      {errorMessages.length > 0 ? (
        <div
          ref={errorSummaryRef}
          tabIndex={-1}
          role="alert"
          className="border border-red-300 bg-red-50 p-4 flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-red-800">
            <p className="font-semibold mb-1">
              Please fix the following before continuing:
            </p>
            <ul className="list-disc list-inside space-y-1">
              {errorMessages.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      {/* Form Content Grid */}
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Main Form Section: takes available width */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {step === 1 ? (
            <div className="space-y-6 border border-slate-300 bg-white p-5 sm:p-6">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h2 className="flex items-center gap-2 font-[Georgia,serif] text-xl font-semibold text-slate-900">
                  <MapPin className="w-5 h-5 text-green-700" aria-hidden="true" />
                  Location Information
                </h2>
                <button
                  type="button"
                  onClick={handleGetLocation}
                  disabled={isLocating || geoStatus === 'loading'}
                  className="inline-flex min-h-11 items-center gap-1.5 border border-green-700 bg-green-50 px-3.5 py-2 text-sm font-semibold text-green-700 hover:bg-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700/30 disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
                >
                  {isLocating || geoStatus === 'loading' ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-green-700/30 border-t-green-700 rounded-full animate-spin"></div>
                      Detecting location...
                    </>
                  ) : (
                    <>
                      <Navigation className="w-3.5 h-3.5 text-green-700" aria-hidden="true" />
                      Use My Location
                    </>
                  )}
                </button>
              </div>

              {outsidePakistan && (
                <div className="border border-red-300 bg-red-50 p-3.5 text-sm text-red-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-red-900">
                      Coordinates are outside Pakistan
                    </p>
                    <p className="mt-0.5 text-red-800 leading-relaxed">
                      ThermaX covers all locations across Pakistan. Please provide coordinates within Pakistan.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <label
                    htmlFor="report-latitude"
                    className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                  >
                    <MapPin className="w-4 h-4 text-green-500" aria-hidden="true" />
                    Latitude <RequiredMark />
                  </label>
                  <input
                    id="report-latitude"
                    type="number"
                    step="any"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.latitude || errors.location)}
                    aria-describedby={
                      errors.latitude
                        ? 'report-latitude-error'
                        : errors.location
                          ? 'report-location-error'
                          : undefined
                    }
                    value={form.latitude ?? ''}
                    onChange={(event) => {
                      updateForm(
                        { latitude: event.target.value },
                        { userEdit: true }
                      );
                      setLocationSource('manual');
                    }}
                    onBlur={handleCoordsBlur}
                    className={inputClass(Boolean(errors.latitude || errors.location))}
                    placeholder="e.g. 24.8607"
                  />
                  {errors.latitude && (
                    <p id="report-latitude-error" className={errorTextClass}>
                      {errors.latitude}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <label
                    htmlFor="report-longitude"
                    className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                  >
                    <MapPin className="w-4 h-4 text-green-500" aria-hidden="true" />
                    Longitude <RequiredMark />
                  </label>
                  <input
                    id="report-longitude"
                    type="number"
                    step="any"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(errors.longitude || errors.location)}
                    aria-describedby={
                      errors.longitude
                        ? 'report-longitude-error'
                        : errors.location
                          ? 'report-location-error'
                          : undefined
                    }
                    value={form.longitude ?? ''}
                    onChange={(event) => {
                      updateForm(
                        { longitude: event.target.value },
                        { userEdit: true }
                      );
                      setLocationSource('manual');
                    }}
                    onBlur={handleCoordsBlur}
                    className={inputClass(Boolean(errors.longitude || errors.location))}
                    placeholder="e.g. 67.0011"
                  />
                  {errors.longitude && (
                    <p id="report-longitude-error" className={errorTextClass}>
                      {errors.longitude}
                    </p>
                  )}
                </div>
              </div>
              {errors.location && (
                <p id="report-location-error" className={errorTextClass}>
                  {errors.location}
                </p>
              )}

              {/* Map inside step 1 on mobile, above Continue */}
              {!isDesktop && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">
                    Location Preview
                  </h3>
                  {mapBlock}
                </div>
              )}

              {geoStatus === 'loading' && !form.latitude && (
                <p className="text-sm text-slate-600 flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-green-500/30 border-t-green-600 rounded-full animate-spin" />
                  Detecting your location for this report…
                </p>
              )}

              {hasCoords && isInPakistan && weatherLoading && (
                <p className="text-sm text-slate-600 flex items-center gap-2" role="status">
                  <span className="w-4 h-4 border-2 border-green-500/30 border-t-green-700 rounded-full animate-spin" />
                  Loading current weather for these coordinates…
                </p>
              )}
              {hasCoords && isInPakistan && weatherError && !weatherLoading && (
                <p className="text-sm text-slate-600" role="status">
                  Current weather could not be loaded. You can still submit
                  the report.
                </p>
              )}
              {ambientWeather && hasCoords && isInPakistan && (
                <div className="border border-green-200 bg-green-50 px-4 py-3 text-sm text-slate-900">
                  <p className="font-semibold">
                    {locationSource === 'device'
                      ? 'Current weather at your location'
                      : 'Current weather at the entered coordinates'}
                  </p>
                  <p className="mt-1">
                    {ambientWeather.temperature}°C
                    {ambientWeather.heatIndex != null && (
                      <> · heat index {ambientWeather.heatIndex}°C</>
                    )}
                    {ambientWeather.humidity != null && (
                      <> · {ambientWeather.humidity}% humidity</>
                    )}
                    {ambientWeather.condition && <> · {ambientWeather.condition}</>}
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="report-area-name"
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                >
                  <MapPin className="w-4 h-4 text-green-500" aria-hidden="true" />
                  Area Name
                  <span className="font-medium text-slate-600">(optional)</span>
                </label>
                <input
                  id="report-area-name"
                  type="text"
                  value={form.areaName ?? ''}
                  onChange={(event) =>
                    updateForm({ areaName: event.target.value }, { userEdit: true })
                  }
                  aria-describedby="report-area-name-help"
                  className={inputClass(false)}
                  placeholder="e.g. Saddar, Latifabad, Gulshan-e-Iqbal"
                />
                <p id="report-area-name-help" className={helperClass}>
                  {areaWasAutoFilled
                    ? 'Filled in from your coordinates. You can edit it.'
                    : areaDiffersFromDetected
                      ? `Detected nearby name: ${detectedArea}. Your entered name will be submitted.`
                      : 'Leave blank if you are not sure of the area name.'}
                </p>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="report-observed-at"
                  className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                >
                  <Clock className="w-4 h-4 text-green-500" aria-hidden="true" />
                  Observation Time <RequiredMark />
                </label>
                <input
                  id="report-observed-at"
                  type="datetime-local"
                  required
                  aria-required="true"
                  max={getLocalDateTimeString()}
                  aria-invalid={Boolean(errors.observedAt)}
                  aria-describedby={
                    errors.observedAt
                      ? 'report-observed-at-error'
                      : 'report-observed-at-help'
                  }
                  value={form.observedAt ?? ''}
                  onChange={(event) =>
                    updateForm({ observedAt: event.target.value }, { userEdit: true })
                  }
                  className={inputClass(Boolean(errors.observedAt))}
                />
                {errors.observedAt ? (
                  <p id="report-observed-at-error" className={errorTextClass}>
                    {errors.observedAt}
                  </p>
                ) : (
                  <p id="report-observed-at-help" className={helperClass}>
                    Set to the current date and time. Change it if you are
                    reporting an earlier observation. It cannot be in the
                    future.
                  </p>
                )}
              </div>
            </div>
          ) : null}
          {step === 2 ? (
            <div className="space-y-6 border border-slate-300 bg-white p-5 sm:p-6">
              <div className="space-y-3">
                <h2
                  id="report-severity-heading"
                  className="flex items-center gap-2 font-[Georgia,serif] text-xl font-semibold text-slate-900"
                >
                  <Thermometer className="w-5 h-5 text-green-700" aria-hidden="true" />
                  Heat Severity Level <RequiredMark />
                </h2>
                <p className="text-sm text-slate-600">
                  Rate the heat intensity on a scale of 1 (mild) to 5 (extreme)
                </p>
              </div>

              <div
                role="radiogroup"
                aria-labelledby="report-severity-heading"
                aria-invalid={Boolean(errors.severity)}
                aria-describedby={errors.severity ? 'report-severity-error' : undefined}
                className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3"
              >
                {SEVERITY_LEVELS.map((item) => {
                  const SeverityIcon = item.icon;
                  const isSelected = form.severity === String(item.level);
                  return (
                    <button
                      key={item.level}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      aria-label={`Level ${item.level}, ${item.label}`}
                      onClick={() =>
                        updateForm({ severity: String(item.level) }, { userEdit: true })
                      }
                      className={`group relative flex min-h-11 flex-col items-center justify-between pt-3 pb-2 px-0.5 sm:pt-4 sm:pb-3 sm:px-2 border cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 ${
                        isSelected
                          ? `${item.activeBorder} ${item.activeBg} -translate-y-0.5`
                          : errors.severity
                            ? 'bg-white border-red-400 hover:border-red-500'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {/* Top colored accent line */}
                      <div
                        aria-hidden="true"
                        className={`absolute top-0 inset-x-0 h-1 transition-all ${
                          isSelected ? item.colorBar : 'bg-transparent group-hover:bg-slate-200'
                        }`}
                      />

                      {/* Check badge when selected */}
                      {isSelected && (
                        <div
                          aria-hidden="true"
                          className="absolute top-2 right-2 flex h-4 w-4 bg-slate-900 text-white flex items-center justify-center"
                        >
                          <Check className="w-2.5 h-2.5 stroke-3" />
                        </div>
                      )}

                      {/* Icon is decorative; the radio label carries the meaning */}
                      <div
                        aria-hidden="true"
                        className={`w-8 h-8 sm:w-11 sm:h-11 flex items-center justify-center mb-2 select-none ${
                          isSelected ? item.activeTile : 'bg-slate-50 text-slate-700'
                        }`}
                      >
                        <SeverityIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                      </div>

                      <span
                        aria-hidden="true"
                        className={`text-lg sm:text-2xl font-semibold leading-none ${
                          isSelected ? item.activeText : 'text-slate-900'
                        }`}
                      >
                        {item.level}
                      </span>

                      <span
                        aria-hidden="true"
                        className={`text-xs leading-tight sm:text-xs font-semibold mt-1 transition-colors ${
                          isSelected ? item.activeText : 'text-slate-600'
                        }`}
                      >
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              {errors.severity && (
                <p id="report-severity-error" className={errorTextClass}>
                  {errors.severity}
                </p>
              )}
              <fieldset className="space-y-3">
                <legend className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <AlertTriangle className="w-4 h-4 text-green-500" aria-hidden="true" />
                  Likely causes
                  <span className="font-medium text-slate-600">(optional)</span>
                </legend>
                <div className="grid gap-3 md:grid-cols-2">
                  {causes.map((cause) => {
                    const checked = form.causes.includes(cause);
                    return (
                      <label
                        key={cause}
                        className={`flex min-h-11 items-center gap-3 border p-4 cursor-pointer ${
                          checked
                            ? 'border-green-500 bg-green-50'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <span className="relative inline-flex">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              updateForm(
                                {
                                  causes: checked
                                    ? form.causes.filter((item) => item !== cause)
                                    : [...form.causes, cause],
                                },
                                { userEdit: true }
                              )
                            }
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 border-2 items-center justify-center transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-green-700 peer-focus-visible:ring-offset-2 ${
                              checked
                                ? 'border-green-700 bg-green-700'
                                : 'border-slate-400 bg-white'
                            }`}
                          >
                            {checked && (
                              <CheckCircle className="w-3 h-3 text-white" />
                            )}
                          </span>
                        </span>
                        <span className="text-sm font-medium text-slate-700">
                          {cause}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          ) : null}
          {step === 3 ? (
            <div className="space-y-6 border border-slate-300 bg-white p-5 sm:p-6">
              <div className="space-y-3">
                <h2 className="flex items-center gap-2 font-[Georgia,serif] text-xl font-semibold text-slate-900">
                  <FileText className="w-5 h-5 text-green-700" aria-hidden="true" />
                  Field Evidence
                </h2>
                <p className="text-sm text-slate-600">
                  Describe what you observed on site. This step is optional.
                </p>
              </div>
              <div className="border border-dashed border-slate-400 bg-slate-50 p-4 flex items-start gap-3">
                <Camera className="w-5 h-5 text-slate-600 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm">
                  <p className="font-semibold text-slate-800">Photo</p>
                  <p className="text-slate-600 mt-0.5">
                    Photo upload is not available yet, so no photo will be
                    attached to this report. Use the field notes below to
                    describe the conditions instead.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="report-description"
                    className="flex items-center gap-2 text-sm font-semibold text-slate-700"
                  >
                    <FileText className="w-4 h-4 text-green-500" aria-hidden="true" />
                    Field notes
                  </label>
                  <span className="text-sm text-slate-600 font-medium">Optional</span>
                </div>
                <textarea
                  id="report-description"
                  rows={5}
                  maxLength={DESCRIPTION_MAX_LENGTH}
                  aria-invalid={Boolean(errors.description)}
                  aria-describedby={
                    errors.description
                      ? 'report-description-error'
                      : 'report-description-help'
                  }
                  value={form.description}
                  onChange={(event) =>
                    updateForm({ description: event.target.value }, { userEdit: true })
                  }
                  className={`${inputClass(Boolean(errors.description))} resize-none`}
                  placeholder="Describe radiant heat, pedestrian exposure, shade availability, or visible conditions (optional)..."
                />
                {errors.description && (
                  <p id="report-description-error" className={errorTextClass}>
                    {errors.description}
                  </p>
                )}
                <div
                  id="report-description-help"
                  className="flex items-center justify-between gap-3 text-sm text-slate-600"
                >
                  <span>
                    Be specific about temperature, time of day, and
                    environmental conditions if available
                  </span>
                  <span aria-label={`${form.description.length} of ${DESCRIPTION_MAX_LENGTH} characters used`}>
                    {form.description.length}/{DESCRIPTION_MAX_LENGTH}
                  </span>
                </div>
              </div>
            </div>
          ) : null}
          {step === 4 ? (
            <div className="space-y-6 border border-slate-300 bg-white p-5 sm:p-6">
              <div className="space-y-3">
                <h2 className="flex items-center gap-2 font-[Georgia,serif] text-xl font-semibold text-slate-900">
                  <CheckCircle className="w-5 h-5 text-green-700" aria-hidden="true" />
                  Review & Submit
                </h2>
                <p className="text-sm text-slate-600">
                  Review your heat report before submitting to the moderation
                  queue
                </p>
              </div>
              <div className="grid border border-slate-300 md:grid-cols-2">
                <div className="border-b border-slate-200 p-5 md:border-r">
                  <div className="flex items-center gap-2 mb-3">
                    <MapPin className="w-4 h-4 text-green-700" aria-hidden="true" />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-green-900">
                      Location
                    </h3>
                    {editButton(1, 'location')}
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-900">
                      {form.areaName || 'Not specified'}
                    </p>
                    {areaDiffersFromDetected && (
                      <p className="text-sm text-slate-600">
                        You entered this name. The name detected from the
                        coordinates was {detectedArea}. Your entered name
                        will be submitted.
                      </p>
                    )}
                    {areaWasAutoFilled && (
                      <p className="text-sm text-slate-600">
                        Detected from the report coordinates.
                      </p>
                    )}
                    <p className="text-sm text-slate-600 font-mono">
                      {form.latitude || 'Not set'}, {form.longitude || 'Not set'}
                    </p>
                    <p className="text-sm text-slate-600">
                      Observed: {observedLabel}
                    </p>
                    {outsidePakistan && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 bg-red-50 px-2 py-0.5 border border-red-200">
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Outside Pakistan
                      </span>
                    )}
                  </div>
                </div>
                <div className="border-b border-slate-200 p-5 md:border-r">
                  <div className="flex items-center gap-2 mb-3">
                    <Thermometer className="w-4 h-4 text-green-700" aria-hidden="true" />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-green-900">
                      Severity
                    </h3>
                    {editButton(2, 'severity')}
                  </div>
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-900">
                      {severityLabel(form.severity) || 'Not set'}
                    </p>
                    <p className="text-sm text-slate-600">
                      Category: {humaniseCategory('urban_heat_island')} (the
                      default category for heat reports)
                    </p>
                  </div>
                </div>
                <div className="border-b border-slate-200 p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <Thermometer className="w-4 h-4 text-slate-600" aria-hidden="true" />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                      Ambient Weather
                    </h3>
                  </div>
                  <div className="space-y-1 text-sm text-slate-700">
                    {weatherLoading ? (
                      <p>Loading current weather…</p>
                    ) : ambientWeather && isInPakistan ? (
                      <>
                        <p>
                          <span className="font-semibold">
                            {ambientWeather.temperature}°C
                          </span>
                          {ambientWeather.heatIndex != null && (
                            <> · Heat index {ambientWeather.heatIndex}°C</>
                          )}
                        </p>
                        {(ambientWeather.humidity != null ||
                          ambientWeather.uv != null) && (
                          <p>
                            {ambientWeather.humidity != null && (
                              <>{ambientWeather.humidity}% humidity</>
                            )}
                            {ambientWeather.humidity != null &&
                              ambientWeather.uv != null &&
                              ' · '}
                            {ambientWeather.uv != null && (
                              <>UV {ambientWeather.uv}</>
                            )}
                          </p>
                        )}
                        {ambientWeather.condition && (
                          <p className="text-slate-600">{ambientWeather.condition}</p>
                        )}
                      </>
                    ) : (
                      <p className="text-slate-600">Weather unavailable</p>
                    )}
                  </div>
                </div>
                <div className="p-5 md:border-r">
                  <div className="flex items-center gap-2 mb-3">
                    <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                      Likely Causes
                    </h3>
                    {editButton(2, 'likely causes')}
                  </div>
                  <div className="space-y-2">
                    {form.causes.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {form.causes.map((cause) => (
                          <span
                            key={cause}
                            className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 px-2 py-1 text-xs font-medium"
                          >
                            <CheckCircle className="w-3 h-3" aria-hidden="true" />
                            {cause}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600 italic">
                        No causes selected
                      </p>
                    )}
                  </div>
                </div>
              </div>
              <div className="border-b border-slate-200 p-5">
                <div className="flex items-center gap-2 mb-3">
                  <FileText className="w-4 h-4 text-slate-600" aria-hidden="true" />
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-800">
                    Field Notes
                  </h3>
                  {editButton(3, 'field notes')}
                </div>
                <p className="text-sm leading-relaxed text-slate-700">
                  {form.description || 'No description provided (optional).'}
                </p>
                <p className="text-sm text-slate-600 mt-2">
                  No photo attached. Photo upload is not available yet.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <span className="inline-flex items-center gap-1 bg-green-100 text-green-800 px-3 py-1 text-sm">
                  <CheckCircle className="w-3 h-3" aria-hidden="true" />
                  Ready for moderation queue
                </span>
              </div>
            </div>
          ) : null}
          {/* Action Buttons */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between pt-6 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep((current) => Math.max(current - 1, 1))}
              disabled={step === 1}
              className="inline-flex min-h-11 items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 transition-all hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700/30 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 disabled:border-slate-300 disabled:shadow-none w-full sm:w-auto"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Previous
            </button>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-green-800 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 w-full sm:w-auto"
                >
                  Continue
                  <svg
                    className="w-4 h-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5l7 7-7 7"
                    />
                  </svg>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting || outsidePakistan}
                  aria-describedby={outsidePakistan ? 'report-submit-blocked' : undefined}
                  className="inline-flex min-h-11 items-center justify-center gap-2 bg-green-800 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none w-full sm:w-auto"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      Submitting...
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-4 h-4" aria-hidden="true" />
                      Submit Report
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
          {step === 4 && outsidePakistan && (
            <p id="report-submit-blocked" className={errorTextClass}>
              This report cannot be submitted because the location is
              outside Pakistan. Use Edit on the Location card to fix the
              coordinates.
            </p>
          )}
          {/* Upload progress and submission errors, below the action row */}
          <UploadProgress progress={uploadProgress} error={uploadError} />
        </div>
        {/* Sidebar Map Section: sticky on desktop */}
        {isDesktop && (
          <div className="space-y-6 lg:w-72 lg:shrink-0 lg:sticky lg:top-6">
            <div className="border border-slate-300 bg-white p-5">
              <h2 className="mb-4 flex items-center gap-2 font-[Georgia,serif] text-xl font-semibold text-slate-900">
                <MapPin className="w-5 h-5 text-green-700" aria-hidden="true" />
                Location Preview
              </h2>
              {mapBlock}
            </div>
          </div>
        )}
      </div>

      {/* Success Modal: no forced redirect, the user chooses. Escape or
          the close button behaves like Stay Here. */}
      {showSuccessModal && (
        <Modal
          title="Report Submitted!"
          onClose={() => {
            setShowSuccessModal(false);
            resetForm();
          }}
          footer={
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                data-autofocus
                onClick={() => {
                  setShowSuccessModal(false);
                  resetForm();
                }}
                className="inline-flex min-h-11 items-center justify-center px-5 py-3 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => navigate('/my-reports')}
                className="inline-flex min-h-11 items-center justify-center bg-green-800 px-5 py-3 text-sm font-semibold text-white hover:bg-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
              >
                Go to My Reports
              </button>
            </div>
          }
        >
          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mb-4">
              <CheckCircle className="w-8 h-8 text-green-700" aria-hidden="true" />
            </div>
            <p className="text-slate-600">
              Your heat report has been submitted successfully and is now
              in the moderation queue.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}
export default HeatReport;
