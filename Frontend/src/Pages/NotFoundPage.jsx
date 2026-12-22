import { Link, useLocation } from 'react-router-dom';
import { Home, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const linkClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

const NotFoundPage = () => {
  const { isAuthenticated, isSessionRestoring } = useAuth();
  const location = useLocation();

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4">
      <div className="max-w-md w-full bg-white rounded-md border border-slate-200 p-8 text-center">
        <p className="text-sm font-bold text-green-700 mb-2">
          404
        </p>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">
          Page not found
        </h1>
        <p className="text-slate-600 mb-8">
          There is no ThermaX page at{' '}
          <span className="font-mono text-sm break-all">{location.pathname}</span>.
          The link may be old or mistyped. Nothing was changed.
        </p>
        <div className="space-y-3">
          <Link
            to="/"
            className={`${linkClass} w-full bg-green-700 text-white hover:bg-green-800`}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Go to home
          </Link>
          {isSessionRestoring ? (
            <span aria-hidden="true" className="block min-h-11 w-full" />
          ) : isAuthenticated ? (
            <Link
              to="/dashboard"
              className={`${linkClass} w-full border border-slate-200 text-slate-700 hover:bg-slate-50`}
            >
              <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
              Go to dashboard
            </Link>
          ) : (
            <Link
              to="/login"
              className={`${linkClass} w-full border border-slate-200 text-slate-700 hover:bg-slate-50`}
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default NotFoundPage;
