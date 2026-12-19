import { useState, useEffect } from 'react';
import { Clock, Shield, Menu } from 'lucide-react';
import { checkHealth } from '../../services/api';

const AdminHeader = ({ onMenuClick }) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isOnline, setIsOnline] = useState(null);

  useEffect(() => {
    let mounted = true;
    const runCheck = async () => {
      const ok = await checkHealth();
      if (mounted) setIsOnline(ok);
    };
    runCheck();
    const timer = setInterval(() => setCurrentTime(new Date()), 30000);
    const healthInterval = setInterval(runCheck, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
      clearInterval(healthInterval);
    };
  }, []);


  return (
    <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between gap-2 px-4 sm:px-6 lg:px-8 shrink-0 shadow-2xs select-none">
      {/* Hamburger: opens the sidebar drawer on mobile/tablet */}
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation menu"
        className="lg:hidden min-h-11 min-w-11 flex items-center justify-center -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
      >
        <Menu className="w-5 h-5" />
      </button>
      {/* Section label only: the page heading below names the destination,
          so the top bar does not repeat it. */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div className="w-8 h-8 rounded-lg bg-green-50 text-green-700 flex items-center justify-center shrink-0" aria-hidden="true">
          <Shield className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 leading-tight truncate">
            Admin
          </p>
          <p className="text-xs text-slate-500 font-medium truncate">
            ThermaX Operations
          </p>
        </div>
      </div>

      {/* Right - Live Status & Clock */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* Connection status: unknown until the first health check returns */}
        <div
          role="status"
          aria-live="polite"
          aria-label={
            isOnline === null
              ? 'Connection status: checking'
              : isOnline
                ? 'Connection status: API connected'
                : 'Connection status: API offline'
          }
          className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${
            isOnline === null
              ? 'bg-slate-50 border border-slate-200 text-slate-700'
              : isOnline
                ? 'bg-green-50 border border-green-200/60 text-green-800'
                : 'bg-red-50 border border-red-200/60 text-red-800'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              isOnline === null ? 'bg-slate-400' : isOnline ? 'bg-green-500' : 'bg-red-500'
            }`}
          />
          <span>{isOnline === null ? 'Checking connection' : isOnline ? 'API Connected' : 'API Offline'}</span>
        </div>

        {/* Clock with date and timezone, updated per minute */}
        <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-xs font-mono font-medium whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <time dateTime={currentTime.toISOString()}>
            {currentTime.toLocaleString('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false,
              timeZoneName: 'short',
            })}
          </time>
        </div>
      </div>
    </header>
  );
};

export default AdminHeader;
