import { useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  useFocusTrap,
  useMediaQuery,
  useScrollLock,
} from '../../hooks/useOverlay';
import { useAuth } from '../../context/AuthContext';
import { ADMIN_DESTINATIONS, isNavItemActive } from '../../utils/routeTitles';
import {
  LayoutDashboard,
  FileText,
  Users,
  Map,
  BarChart3,
  TrendingUp,
  LogOut,
  Flame,
  ChevronRight,
  ArrowLeft,
  Globe,
  X,
} from 'lucide-react';

/**
 * Admin sidebar.
 *
 * Desktop (lg+): a static 256px column next to the content.
 * Mobile/tablet: a slide-in drawer over a backdrop, opened from the
 * hamburger button in AdminHeader. Navigation always stays reachable.
 * It is never just hidden. Closing the drawer on navigation keeps the
 * content visible after the tap.
 */
const AdminSidebar = ({ open = false, onClose }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const asideRef = useRef(null);
  // Below lg this is a modal drawer; at lg and up it is the static column
  // and must stay reachable, so trap, scroll lock, and inert apply only
  // to the mobile drawer state.
  const isMobile = useMediaQuery('(max-width: 1023px)');
  const drawerActive = open && isMobile;
  useScrollLock(drawerActive);
  useFocusTrap(asideRef, drawerActive, { onEscape: onClose });

  const navIcons = {
    '/admin': LayoutDashboard,
    '/admin/reports': FileText,
    '/admin/users': Users,
    '/admin/heatmap': Map,
    '/admin/analytics': BarChart3,
    '/admin/insights': TrendingUp,
  };
  // Names come from the shared destination list, the same names the page
  // headings and document titles use.
  const navItems = ADMIN_DESTINATIONS.map((item) => ({
    ...item,
    icon: navIcons[item.path],
  }));

  const isActivePath = (path) => isNavItemActive(location.pathname, path);

  return (
    <>
      {/* Mobile backdrop: tap to close the drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        ref={(element) => {
          asideRef.current = element;
          // React 18 has no boolean inert prop; set the property so the
          // closed mobile drawer leaves the tab order entirely instead of
          // only sliding off-screen. Visibility below is the fallback.
          if (element) element.inert = !open && isMobile;
        }}
        role={drawerActive ? 'dialog' : undefined}
        aria-modal={drawerActive || undefined}
        aria-label={drawerActive ? 'Admin navigation' : undefined}
        tabIndex={-1}
        style={{
          transitionProperty: 'transform, visibility',
          transitionDelay: open || !isMobile ? '0ms' : '0ms, 300ms',
        }}
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col h-full shadow-lg select-none duration-300 ease-in-out outline-none lg:static lg:z-auto lg:w-64 lg:max-w-none lg:shadow-sm lg:shrink-0 ${
          open
            ? 'translate-x-0 visible'
            : '-translate-x-full invisible lg:visible lg:translate-x-0'
        }`}
      >
      {/* Logo Section */}
      <div className="p-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-linear-to-br from-green-500 to-green-700 flex items-center justify-center shadow-md shadow-green-600/20 shrink-0">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-slate-900 tracking-tight leading-tight">
              ThermaX
            </p>
            <p className="text-xs font-semibold text-emerald-600">Admin</p>
          </div>
          {/* Close button: drawer only, hidden on desktop */}
          <button
            type="button"
            data-autofocus
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden min-h-11 min-w-11 flex items-center justify-center -mr-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav aria-label="Admin" className="flex-1 overflow-y-auto py-4 px-3 space-y-4">
        <div>
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
            Operations
          </p>
          <div className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isActivePath(item.path);
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end
                  onClick={onClose}
                  title={item.name}
                  className={`flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
                    isActive
                      ? 'bg-emerald-50/80 text-emerald-950 font-semibold border-l-3 border-emerald-600'
                      : 'hover:bg-slate-50 text-slate-600 hover:text-slate-900 border-l-3 border-transparent'
                  }`}
                >
                  <div
                    className={`p-2 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-500 group-hover:text-slate-700 group-hover:bg-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-snug">{item.name}</p>
                  </div>
                  {isActive && <ChevronRight className="w-4 h-4 text-emerald-600 shrink-0" />}
                </NavLink>
              );
            })}
          </div>
        </div>

        {/* Public App Navigation */}
        <div className="pt-2 border-t border-slate-100">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-2">
            Public Application
          </p>
          <NavLink
            to="/dashboard"
            end
            onClick={onClose}
            className="flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/60 transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
          >
            <div className="p-2 rounded-lg bg-slate-100 text-slate-500 group-hover:bg-emerald-100 group-hover:text-emerald-700 transition-colors">
              <Globe className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium leading-snug">Public Dashboard</p>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 rotate-180 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </NavLink>
        </div>
      </nav>

      {/* User & Logout Section */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/60">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-linear-to-br from-emerald-600 to-green-700 flex items-center justify-center text-white shadow-xs font-bold text-sm">
            {(user?.name || 'A').trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || 'A'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 break-words" title={user?.name || 'Administrator'}>
              {user?.name || 'Administrator'}
            </p>
            <p className="text-xs text-emerald-600 font-semibold uppercase tracking-wider">
              {String(user?.role || 'ADMIN').toUpperCase() === 'ADMIN' ? 'Administrator' : 'Citizen User'}
            </p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full min-h-11 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors text-xs font-semibold shadow-2xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </aside>
    </>
  );
};

export default AdminSidebar;
