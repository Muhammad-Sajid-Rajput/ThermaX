import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Home, MapPin, RefreshCw } from 'lucide-react';
const PermissionDeniedPage = () => {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4">
      <div className="w-full max-w-md border border-slate-300 border-t-4 border-t-green-800 bg-white p-6 text-center sm:p-8">
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center bg-red-100 text-red-700" aria-hidden="true">
          <AlertTriangle className="w-8 h-8" />
        </div>
        <h1 className="mb-4 font-serif text-3xl font-bold text-slate-900">
          Location Access Denied
        </h1>
        <p className="mb-6 text-sm leading-relaxed text-slate-600 sm:text-base">
          Location access is off, so ThermaX cannot fill in your position
          for you. You can still submit a report by entering coordinates
          manually.
        </p>
        <p className="mb-8 border border-slate-200 bg-slate-50 p-4 text-left text-sm leading-relaxed text-slate-700">
          If you previously denied access, you may need to check your browser's
          site settings to re-enable location permissions for ThermaX.
        </p>
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate('/report')}
            className="flex min-h-11 w-full items-center justify-center gap-2 bg-green-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <MapPin className="w-4 h-4" aria-hidden="true" /> Enter coordinates manually
          </button>
          <button
            type="button"
            onClick={() => navigate('/permission')}
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> Try Again
          </button>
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
export default PermissionDeniedPage;
