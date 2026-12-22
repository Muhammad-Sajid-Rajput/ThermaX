import { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Flame,
  Menu,
  X,
  LogOut,
  User as UserIcon,
  Shield,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isNavItemActive } from '../../utils/routeTitles';
import { useFocusTrap, useScrollLock } from '../../hooks/useOverlay';

// Navigation items: visible only to authenticated users. Submit Report is
// the one primary report action in the signed-in chrome; pages do not add
// a second report call to action beside it.
const getNavItems = (isAuthenticated) => {
  if (!isAuthenticated) return [];
  return [
    { name: 'Dashboard', href: '/dashboard' },
    { name: 'Reports', href: '/reports' },
    { name: 'My Reports', href: '/my-reports' },
  ];
};
const SUBMIT_REPORT_ITEM = { name: 'Submit Report', href: '/report' };
// One name for the admin destination in the dropdown, desktop bar, and
// mobile drawer.
const ADMIN_ITEM = { name: 'Admin', href: '/admin' };

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2';

const Navbar = () => {
  const { user, logout, isAuthenticated, isSessionRestoring } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isProfileDropdownOpen, setIsProfileDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const profileButtonRef = useRef(null);
  const mobileDrawerRef = useRef(null);
  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsProfileDropdownOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key !== 'Escape') return;
      if (isProfileDropdownOpen) {
        setIsProfileDropdownOpen(false);
        profileButtonRef.current?.focus();
      }
      setIsMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isProfileDropdownOpen]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
    setIsProfileDropdownOpen(false);
  }, [location.pathname]);

  // The mobile drawer is a modal overlay while open: trap focus inside,
  // close on Escape, lock scroll, and return focus to the menu button.
  // Closed, it is unmounted, so nothing in it stays focusable.
  useScrollLock(isMobileMenuOpen);
  useFocusTrap(mobileDrawerRef, isMobileMenuOpen, {
    onEscape: () => setIsMobileMenuOpen(false),
  });

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const desktopLinkClass = (href) =>
    `inline-flex min-h-11 items-center px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${FOCUS_RING} ${
      isNavItemActive(location.pathname, href)
        ? 'text-slate-900 bg-slate-100'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
    }`;

  const mobileLinkClass = (href) =>
    `flex min-h-11 items-center px-4 py-3 rounded-lg text-sm font-semibold transition-colors ${FOCUS_RING} ${
      isNavItemActive(location.pathname, href)
        ? 'text-slate-900 bg-slate-100'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50/50'
    }`;

  const renderAuthSection = () => {
    if (isSessionRestoring) {
      // Neutral placeholder while a stored session is confirmed, so
      // Login and Sign up never flash for a signed-in user.
      return (
        <span
          aria-hidden="true"
          className="inline-flex min-h-11 w-24 items-center"
        />
      );
    }
    if (!user) {
      return (
        <div className="flex items-center gap-2">
          <NavLink
            to="/login"
            className={`hidden sm:inline-flex min-h-11 items-center text-sm font-semibold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg transition-colors ${FOCUS_RING}`}
          >
            Login
          </NavLink>
          <NavLink
            to="/signup"
            className={`inline-flex min-h-11 items-center text-sm font-semibold text-white bg-green-700 px-4 py-2 rounded-lg hover:bg-green-800 transition-colors ${FOCUS_RING}`}
          >
            Sign up
          </NavLink>
        </div>
      );
    }
    return (
      <div className="flex items-center gap-2">
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            ref={profileButtonRef}
            onClick={() => setIsProfileDropdownOpen(!isProfileDropdownOpen)}
            aria-haspopup="menu"
            aria-expanded={isProfileDropdownOpen}
            aria-label={`Account menu for ${user?.name || 'your account'}`}
            className={`flex min-h-11 items-center gap-2 p-1 pl-1.5 pr-2 sm:pr-3 rounded-full hover:bg-slate-100 transition-colors border border-transparent ${FOCUS_RING}`}
          >
            <span className="w-8 h-8 rounded-full bg-green-700 text-white flex items-center justify-center font-bold text-sm" aria-hidden="true">
              {user?.name?.charAt(0)?.toUpperCase() ?? 'U'}
            </span>
            <span className="hidden sm:block text-left">
              <span className="block text-sm font-bold text-slate-900 leading-none">
                {user?.name?.split(' ')[0] ?? 'User'}
              </span>
            </span>
          </button>
          {isProfileDropdownOpen && (
            <div
              role="menu"
              aria-label="Account"
              className="absolute right-0 mt-2 w-56 bg-white rounded-md shadow-sm border border-slate-200 py-2 z-50 animate-fade-in origin-top-right duration-200"
            >
              <div className="px-4 py-2 mb-2 border-b border-slate-100/50">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {user?.name}
                </p>
                <p className="text-xs text-slate-500 truncate">{user?.email}</p>
              </div>
              <div className="px-2 space-y-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsProfileDropdownOpen(false);
                    navigate('/profile');
                  }}
                  className={`w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-lg transition-colors ${FOCUS_RING}`}
                >
                  <UserIcon className="w-4 h-4" aria-hidden="true" />
                  Profile
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      navigate(ADMIN_ITEM.href);
                    }}
                    className={`w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm font-semibold text-green-700 hover:text-green-800 hover:bg-green-50 rounded-lg transition-colors ${FOCUS_RING}`}
                  >
                    <Shield className="w-4 h-4" aria-hidden="true" />
                    {ADMIN_ITEM.name}
                  </button>
                )}
                <div className="border-t border-slate-100 my-1 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileDropdownOpen(false);
                      handleLogout();
                    }}
                    className={`w-full min-h-11 flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors ${FOCUS_RING}`}
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Logout
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <nav
        aria-label="Primary"
        className="sticky top-0 z-50 w-full bg-white border-b border-slate-200 transition-colors h-16"
      >
        {/* Same max width and padding as the page content below, so the
            navbar and content edges align on wide screens. */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
          <div className="flex items-center h-full gap-4">
            <NavLink
              to={isAuthenticated ? '/dashboard' : '/'}
              aria-label="ThermaX home"
              className={`flex min-h-11 items-center gap-2.5 shrink-0 rounded-lg ${FOCUS_RING}`}
            >
              <span className="w-8 h-8 rounded-md bg-green-700 flex items-center justify-center" aria-hidden="true">
                <Flame className="w-5 h-5 text-white" />
              </span>
              <span className="text-xl font-bold text-slate-900">
                ThermaX
              </span>
            </NavLink>
            <div className="flex-1"></div>
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <div className="hidden lg:flex items-center gap-1">
                {getNavItems(isAuthenticated).map((item) => (
                  <NavLink
                    key={item.name}
                    to={item.href}
                    end
                    aria-current={
                      isNavItemActive(location.pathname, item.href)
                        ? 'page'
                        : undefined
                    }
                    className={desktopLinkClass(item.href)}
                  >
                    {item.name}
                  </NavLink>
                ))}
                {isAuthenticated && (
                  <NavLink
                    to={SUBMIT_REPORT_ITEM.href}
                    end
                    aria-current={
                      isNavItemActive(location.pathname, SUBMIT_REPORT_ITEM.href)
                        ? 'page'
                        : undefined
                    }
                    className={`inline-flex min-h-11 items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${FOCUS_RING} ${
                      isNavItemActive(location.pathname, SUBMIT_REPORT_ITEM.href)
                        ? 'text-white bg-green-700'
                        : 'text-green-700 hover:text-white hover:bg-green-700 bg-green-50'
                    }`}
                  >
                    <Flame className="w-4 h-4" aria-hidden="true" />
                    {SUBMIT_REPORT_ITEM.name}
                  </NavLink>
                )}
                {isAdmin && (
                  <NavLink
                    to={ADMIN_ITEM.href}
                    end
                    aria-current={
                      isNavItemActive(location.pathname, ADMIN_ITEM.href)
                        ? 'page'
                        : undefined
                    }
                    className={`${desktopLinkClass(ADMIN_ITEM.href)} gap-1.5`}
                  >
                    <Shield className="w-4 h-4" aria-hidden="true" />
                    {ADMIN_ITEM.name}
                  </NavLink>
                )}
              </div>

              {renderAuthSection()}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-navigation"
                className={`lg:hidden min-h-11 min-w-11 flex items-center justify-center ml-1 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors ${FOCUS_RING}`}
              >
                <Menu className="w-6 h-6" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </nav>
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-100 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            id="mobile-navigation"
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            tabIndex={-1}
            className="fixed inset-y-0 right-0 w-70 max-w-[85vw] bg-white shadow-sm flex flex-col border-l border-slate-200 outline-none"
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <span className="font-bold text-lg text-slate-900">Menu</span>
              <button
                type="button"
                data-autofocus
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className={`min-h-11 min-w-11 flex items-center justify-center text-slate-500 hover:bg-slate-100 rounded-lg transition-colors ${FOCUS_RING}`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile" className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
              {getNavItems(isAuthenticated).map((item) => (
                <NavLink
                  key={item.name}
                  to={item.href}
                  end
                  aria-current={
                    isNavItemActive(location.pathname, item.href)
                      ? 'page'
                      : undefined
                  }
                  className={mobileLinkClass(item.href)}
                >
                  {item.name}
                </NavLink>
              ))}
              {isAuthenticated && (
                <NavLink
                  to={SUBMIT_REPORT_ITEM.href}
                  end
                  aria-current={
                    isNavItemActive(location.pathname, SUBMIT_REPORT_ITEM.href)
                      ? 'page'
                      : undefined
                  }
                  className={`flex min-h-11 items-center gap-2 px-4 py-3 rounded-lg text-sm font-semibold transition-colors ${FOCUS_RING} ${
                    isNavItemActive(location.pathname, SUBMIT_REPORT_ITEM.href)
                      ? 'text-white bg-green-700'
                      : 'text-green-700 hover:text-white hover:bg-green-700 bg-green-50'
                  }`}
                >
                  <Flame className="w-4 h-4" aria-hidden="true" />
                  {SUBMIT_REPORT_ITEM.name}
                </NavLink>
              )}
              {isAdmin && (
                <NavLink
                  to={ADMIN_ITEM.href}
                  end
                  aria-current={
                    isNavItemActive(location.pathname, ADMIN_ITEM.href)
                      ? 'page'
                      : undefined
                  }
                  className={`${mobileLinkClass(ADMIN_ITEM.href)} gap-2 mt-2`}
                >
                  <Shield className="w-4 h-4" aria-hidden="true" />
                  {ADMIN_ITEM.name}
                </NavLink>
              )}
            </nav>
            {isSessionRestoring ? (
              <div className="min-h-11 border-t border-slate-100 p-4" aria-hidden="true" />
            ) : !user ? (
              <div className="p-4 border-t border-slate-100 space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className={`w-full min-h-11 py-2.5 text-sm font-bold text-slate-900 bg-slate-100 rounded-lg ${FOCUS_RING}`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/signup')}
                  className={`w-full min-h-11 py-2.5 text-sm font-bold text-white bg-green-700 rounded-lg ${FOCUS_RING}`}
                >
                  Sign up
                </button>
              </div>
            ) : (
              <div className="p-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`w-full min-h-11 flex items-center justify-center gap-2 py-2.5 text-sm font-bold text-red-600 bg-red-50 rounded-lg ${FOCUS_RING}`}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
export default Navbar;
