import { useNavigate, NavLink } from 'react-router-dom';
import {
  Map as MapIcon,
  ShieldAlert,
  Activity,
  Flame,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import SkipLink from '../../components/layout/SkipLink';

// Civic report style header for the landing page. Same links and states as
// before, plain layout: white bar, deep green rule, square logo mark.
const headerLinkClass =
  'inline-flex min-h-11 items-center px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-green-50 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';
const headerButtonClass =
  'inline-flex min-h-11 items-center bg-green-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

const LandingHeader = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isSessionRestoring, logout } = useAuth();
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };
  return (
    <header className="sticky top-0 z-50 border-b-4 border-green-900 bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <NavLink
          to="/"
          aria-label="ThermaX home"
          className="flex min-h-11 select-none items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
        >
          <span
            className="flex h-8 w-8 items-center justify-center bg-green-800"
            aria-hidden="true"
          >
            <Flame className="h-4 w-4 text-white" />
          </span>
          <span className="text-xl font-bold tracking-tight text-green-900">
            ThermaX
          </span>
        </NavLink>
        {/* Nav links + CTA */}
        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
          <a href="#how-it-works" className={`${headerLinkClass} hidden sm:inline-flex`}>
            How it works
          </a>
          {isSessionRestoring ? (
            <span aria-hidden="true" className="inline-flex min-h-11 w-24 items-center" />
          ) : isAuthenticated ? (
            <>
              <NavLink to="/dashboard" className={headerButtonClass}>
                Open app
              </NavLink>
              <button
                onClick={handleLogout}
                className={`${headerLinkClass} hover:bg-red-50 hover:text-red-700`}
              >
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" className={headerLinkClass}>
                Login
              </NavLink>
              <NavLink to="/signup" className={headerButtonClass}>
                Sign up
              </NavLink>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};

// Decorative map panel. No figures exist on this page, so the markers carry
// no numbers. They only show the idea: reports grouped into hotspots.
const HeroMap = () => (
  <figure className="border border-slate-300 bg-white">
    <div
      className="relative min-h-72 overflow-hidden bg-[#e9f0ea] sm:min-h-80"
      role="img"
      aria-label="Illustration of a city map with heat reports grouped into hotspots"
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 800 500"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect width="800" height="500" fill="#e9f0ea" />
        <path d="M0 120 C200 90 420 150 800 90" stroke="#ffffff" strokeWidth="26" fill="none" />
        <path d="M0 330 C260 300 520 370 800 310" stroke="#ffffff" strokeWidth="20" fill="none" />
        <path d="M180 0 C210 180 160 340 230 500" stroke="#ffffff" strokeWidth="18" fill="none" />
        <path d="M520 0 C490 160 560 330 510 500" stroke="#ffffff" strokeWidth="22" fill="none" />
        <rect x="250" y="160" width="120" height="80" fill="#d7e6d9" />
        <rect x="590" y="360" width="140" height="90" fill="#d7e6d9" />
        <rect x="40" y="380" width="110" height="70" fill="#e2ebdf" />
      </svg>
      <span aria-hidden="true" className="absolute left-[68%] top-[18%] h-14 w-14 rounded-full border-2 border-white bg-red-600 opacity-90" />
      <span aria-hidden="true" className="absolute left-[52%] top-[52%] h-11 w-11 rounded-full border-2 border-white bg-orange-600 opacity-90" />
      <span aria-hidden="true" className="absolute left-[26%] top-[30%] h-9 w-9 rounded-full border-2 border-white bg-amber-500 opacity-90" />
      <span aria-hidden="true" className="absolute left-[14%] top-[64%] h-8 w-8 rounded-full border-2 border-white bg-green-700 opacity-90" />
      <div className="absolute bottom-3 left-3 border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700">
        <p className="font-semibold text-slate-900">Heat severity</p>
        <div className="mt-1 flex" aria-hidden="true">
          <span className="h-2 w-8 bg-green-700" />
          <span className="h-2 w-8 bg-amber-300" />
          <span className="h-2 w-8 bg-amber-500" />
          <span className="h-2 w-8 bg-orange-600" />
          <span className="h-2 w-8 bg-red-600" />
        </div>
        <div className="mt-1 flex justify-between">
          <span>Lower</span>
          <span>Higher</span>
        </div>
      </div>
    </div>
    <figcaption className="border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
      Illustration: citizen reports grouped into hotspots on one map.
    </figcaption>
  </figure>
);

const steps = [
  {
    icon: ShieldAlert,
    title: 'Collect reports',
    text: 'People with an account can send a heat report, with a location and a severity from 1 to 5.',
  },
  {
    icon: Activity,
    title: 'Group nearby reports',
    text: 'Reports within 1 km of each other are grouped into a hotspot when there are at least 3 of them, then each hotspot is ranked by its Thermal Vulnerability Index.',
  },
  {
    icon: MapIcon,
    title: 'Plan the response',
    text: 'The area report turns hotspots into a summary officials can print, showing where to put cooling shelters and water stations.',
  },
];

// ─── Landing Page ─────────────────────────────────────────────────────────────
const LandingPage = () => {
  const navigate = useNavigate();
  const { isAuthenticated, isSessionRestoring, logout } = useAuth();
  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };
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
    <div className="flex min-h-screen flex-col bg-white font-sans text-slate-900">
      <SkipLink />
      <LandingHeader />
      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col">
        {/* Hero: text left, map right, stacks on small screens */}
        <section className="border-b border-slate-200">
          <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-2 lg:px-8">
            <div>
              <p className="mb-4 text-sm font-semibold text-green-800">
                Heat reports from across Pakistan
              </p>
              <h1 className="mb-5 font-serif text-4xl font-semibold leading-[1.12] text-slate-900 sm:text-5xl">
                Crowdsourced{' '}
                <span className="text-green-800">Urban Heat Mapping</span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-700 md:text-lg">
                Citizens report the heat where they live. ThermaX checks each
                report, adds satellite temperature and local weather, then maps
                the hotspots officials should act on first.
              </p>
              <div className="mt-8">
                <button
                  onClick={handleReportClick}
                  className="inline-flex min-h-11 items-center justify-center bg-green-700 px-7 py-3.5 text-base font-bold text-white transition-colors hover:bg-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
                >
                  <ShieldAlert className="mr-2 h-5 w-5" aria-hidden="true" />
                  Report Heat
                </button>
                {!isAuthenticated && !isSessionRestoring && (
                  <p className="mt-3 text-sm text-slate-600">
                    An account is needed to submit a report. You will be asked
                    to sign in first.
                  </p>
                )}
              </div>
            </div>
            <HeroMap />
          </div>
        </section>

        {/* How it works: numbered steps in one bordered row */}
        <section id="how-it-works" className="scroll-mt-20 bg-[#f7f9f7]">
          <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <h2 className="font-serif text-2xl font-semibold text-slate-900 sm:text-3xl">
              What ThermaX does
            </h2>
            <p className="mt-2 max-w-2xl font-medium text-slate-600">
              Citizen reports in. Hotspots out. A briefing for the people
              who have to act on them.
            </p>
            <ol className="mt-8 grid border border-slate-300 bg-white md:grid-cols-3">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <li
                    key={step.title}
                    className="border-b border-slate-200 p-6 last:border-b-0 md:border-b-0 md:border-r md:last:border-r-0"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center bg-green-800 font-serif text-base font-semibold text-white" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span className="text-green-700" aria-hidden="true">
                        <Icon className="h-6 w-6" />
                      </span>
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {step.text}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t-4 border-green-900 bg-white py-8">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center bg-green-800" aria-hidden="true">
              <Flame className="h-3.5 w-3.5 text-white" />
            </span>
            <span className="text-sm font-bold text-green-900">ThermaX</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-1">
            <a href="#how-it-works" className={headerLinkClass}>
              How it works
            </a>
            {isSessionRestoring ? (
              <span aria-hidden="true" className="inline-flex min-h-11 w-24 items-center" />
            ) : isAuthenticated ? (
              <>
                <NavLink to="/dashboard" className={headerLinkClass}>
                  Open app
                </NavLink>
                <button
                  onClick={handleLogout}
                  className={`${headerLinkClass} hover:bg-red-50 hover:text-red-700`}
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={headerLinkClass}>
                  Login
                </NavLink>
                <NavLink to="/signup" className={headerLinkClass}>
                  Sign up
                </NavLink>
              </>
            )}
          </nav>
          <p className="text-xs font-medium text-slate-600">
            Heat mapping for Pakistani cities · {new Date().getFullYear()}
          </p>
        </div>
      </footer>
    </div>
  );
};
export default LandingPage;
