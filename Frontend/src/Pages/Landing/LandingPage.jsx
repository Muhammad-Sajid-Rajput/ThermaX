import { useNavigate } from 'react-router-dom';
import {
  Map as MapIcon,
  ShieldAlert,
  Activity,
  Flame,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { NavLink } from 'react-router-dom';
import SkipLink from '../../components/layout/SkipLink';
// ─── Minimal standalone header for the landing page ──────────────────────────
// (The shared Navbar is not used here because the landing page is fullscreen
// and has a different visual hierarchy. This header is intentionally minimal.)
const LandingHeader = () => {
  const navigate = useNavigate();
  const { isAuthenticated, logout } = useAuth();
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <NavLink
          to="/"
          aria-label="ThermaX home"
          className="flex min-h-11 items-center gap-2.5 select-none rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
        >
          <span className="w-8 h-8 rounded-md bg-green-700 flex items-center justify-center" aria-hidden="true">
            <Flame className="w-4 h-4 text-white" />
          </span>
          <span className="text-xl font-bold text-slate-900">
            ThermaX
          </span>
        </NavLink>
        {/* Nav links + CTA */}
        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-4">
          <a
            href="#how-it-works"
            className="hidden min-h-11 items-center text-sm font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 sm:inline-flex"
          >
            How it works
          </a>
          {isAuthenticated ? (
            <>
              <NavLink
                to="/dashboard"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-white bg-green-700 px-3 sm:px-4 py-2 rounded-lg hover:bg-green-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
              >
                Open app
              </NavLink>
              <button
                onClick={handleLogout}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-slate-600 hover:text-red-600 px-2 sm:px-3 py-2 rounded-lg hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink
                to="/login"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
              >
                Login
              </NavLink>
              <NavLink
                to="/signup"
                className="inline-flex min-h-11 items-center text-sm font-semibold text-white bg-green-700 px-4 py-2 rounded-lg hover:bg-green-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
              >
                Sign up
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};
// ─── Landing Page ─────────────────────────────────────────────────────────────
const LandingPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const handleReportClick = () => {
    if (isAuthenticated) {
      navigate('/report');
    } else {
      navigate('/login', {
        state: {
          from: '/report',
          message: 'Please sign in to submit a heat report.',
        },
      });
    }
  };
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <SkipLink />
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col">
      {/* Hero Section */}
      <section className="relative bg-white py-12 md:py-16 flex-1 flex justify-center border-b border-slate-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center self-center">
          <div className="text-sm font-medium text-green-800 mb-5">
            Heat reports from across Pakistan
          </div>
          <h1 className="text-4xl sm:text-5xl font-semibold text-slate-900 mb-6 leading-[1.1]">
            Crowdsourced <br className="hidden md:block" />
            <span className="text-green-700">
              Urban Heat Mapping
            </span>
          </h1>
          <p className="max-w-2xl mx-auto text-base md:text-lg text-slate-600 leading-relaxed">
            Citizens report the heat where they live. ThermaX checks each
            report, adds satellite temperature and local weather, then maps
            the hotspots officials should act on first.
          </p>

          {/* Action Buttons - Right after description */}
          <div className="flex flex-col justify-center items-center gap-3 mt-8">
            <button
              onClick={handleReportClick}
              className="inline-flex min-h-11 items-center justify-center px-8 py-4 text-base font-bold rounded-lg text-white bg-orange-700 hover:bg-orange-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
            >
              <ShieldAlert className="w-5 h-5 mr-2" />
              Report Heat
            </button>
            {!isAuthenticated && (
              <p className="text-sm text-slate-500">
                An account is needed to submit a report. You will be asked
                to sign in first.
              </p>
            )}
          </div>
        </div>
      </section>
      {/* Features Section */}
      <section id="how-it-works" className="scroll-mt-16 py-12 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-2xl font-semibold text-slate-900 mb-4">
              What ThermaX does
            </h2>
            <p className="text-slate-500 font-medium">
              Citizen reports in. Hotspots out. A briefing for the people
              who have to act on them.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-4 max-w-5xl mx-auto">
            <div className="bg-white p-5 rounded-md border border-slate-200">
              <div className="text-green-700 mb-3">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Collect reports
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                People with an account can send a heat report, with a
                location and a severity from 1 to 5.
              </p>
            </div>
            <div className="bg-white p-5 rounded-md border border-slate-200">
              <div className="text-green-700 mb-3">
                <Activity className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Group nearby reports
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Reports within 1 km of each other are grouped into a
                hotspot when there are at least 3 of them, then each
                hotspot is ranked by its Thermal Vulnerability Index.
              </p>
            </div>
            <div className="bg-white p-5 rounded-md border border-slate-200">
              <div className="text-green-700 mb-3">
                <MapIcon className="w-6 h-6" />
              </div>
              <h3 className="text-base font-semibold text-slate-900 mb-1">
                Plan the response
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                The area report turns hotspots into a summary officials can
                print, showing where to put cooling shelters and water
                stations.
              </p>
            </div>
          </div>
        </div>
      </section>
      </main>
      {/* Footer */}
      <footer className="bg-white border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-green-700 flex items-center justify-center">
              <Flame className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-900">ThermaX</span>
          </div>
          <nav aria-label="Footer" className="flex items-center gap-1">
            <a href="#how-it-works" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
              How it works
            </a>
            <NavLink to="/login" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
              Login
            </NavLink>
            <NavLink to="/signup" className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700">
              Sign up
            </NavLink>
          </nav>
          <p className="text-xs text-slate-500 font-medium">
            Heat mapping for Pakistani cities ·{' '}{new Date().getFullYear()}
          </p>
        </div>
      </footer>
    </div>
  );
};
export default LandingPage;
