import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldX, Home, ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
const UnauthorizedPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const attemptedUrl = location.state?.from || '/admin';
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] py-8 px-4">
      <div className="w-full max-w-md border border-slate-300 border-t-4 border-t-green-800 bg-white p-6 text-center sm:p-8">
        {/* Icon */}
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center bg-red-100 text-red-700" aria-hidden="true">
          <ShieldX className="w-10 h-10" />
        </div>
        {/* Heading */}
        <h1 className="mb-2 font-serif text-3xl font-bold text-slate-900">
          Access Denied: Admin Only
        </h1>
        <div className="mb-4 flex items-center justify-center gap-2 text-sm font-medium text-slate-600">
          <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>This area requires administrator privileges</span>
        </div>
        <p className="mb-6 text-sm leading-relaxed text-slate-600 sm:text-base">
          You don&apos;t have permission to view this page. If you believe this
          is an error, please contact your system administrator.
        </p>
        {/* User info */}
        {user && (
          <div className="mb-6 space-y-2 border border-slate-200 bg-slate-50 p-4 text-left">
            <p className="break-words text-sm text-slate-700">
              <span className="font-semibold text-slate-900">
                Logged in as:
              </span>{' '}
              {user.name}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span className="font-semibold text-slate-900">Role:</span>{' '}
              <span
                className={`inline-flex border px-2 py-0.5 text-xs font-semibold ${
                  user.role === 'ADMIN'
                    ? 'border-slate-300 bg-white text-slate-800'
                    : 'border-green-700 bg-green-100 text-green-900'
                }`}
              >
                {user.role === 'ADMIN' ? 'Administrator' : 'Citizen User'}
              </span>
            </p>
          </div>
        )}
        {/* Actions */}
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex min-h-11 w-full items-center justify-center gap-2 bg-green-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
            Go to Dashboard
          </button>
          <button
            type="button"
            onClick={() =>
              window.history.state?.idx > 0
                ? navigate(-1)
                : navigate('/dashboard')
            }
            className="flex min-h-11 w-full items-center justify-center gap-2 border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Go Back
          </button>
        </div>
        {/* Login prompt for unauthenticated visitors who land here */}
        {!user && (
          <div className="mt-6 border-t border-slate-200 pt-6">
            <p className="mb-3 text-sm text-slate-600">
              You may need to log in with an admin account
            </p>
            <button
              type="button"
              onClick={() =>
                navigate('/login', { state: { from: attemptedUrl } })
              }
              className="min-h-11 w-full border border-slate-300 px-4 py-3 font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            >
              Log In
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
export default UnauthorizedPage;
