import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  LayoutDashboard,
  FileText,
  Users,
  Map,
  BarChart3,
  TrendingUp,
  Shield,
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
 * hamburger button in AdminHeader. Navigation always stays reachable —
 * it is never just hidden. Closing the drawer on navigation keeps the
 * content visible after the tap.
 */
const AdminSidebar = ({ open = false, onClose }) => {
  const { user, logout } = useAuth();
  const location = useLocation();

  const navItems = [
    {
      path: '/admin',
      icon: LayoutDashboard,
      label: 'Dashboard',
      description: 'Command Center',
    },
    {
      path: '/admin/reports',
      icon: FileText,
      label: 'Reports',
      description: 'Moderation Queue',
    },
    {
      path: '/admin/users',
      icon: Users,
      label: 'Users',
      description: 'User Directory',
    },
    {
      path: '/admin/heatmap',
      icon: Map,
      label: 'Heatmap & Hotspots',
      description: 'Spatial Heat Layers',
    },
    {
      path: '/admin/analytics',
      icon: BarChart3,
      label: 'Analytics',
      description: 'System Insights',
    },
    {
      path: '/admin/insights',
      icon: TrendingUp,
      label: 'Area Insights',
      description: 'Decision Briefing',
    },
  ];

  const isActivePath = (path) => {
    if (path === '/admin') {
      return location.pathname === '/admin';
    }
    return location.pathname.startsWith(path);
  };

  return (
    <>
      {/* Mobile backdrop — tap to close the drawer */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Admin navigation"
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col h-full shadow-lg select-none transition-transform duration-300 ease-in-out lg:static lg:z-auto lg:w-64 lg:max-w-none lg:shadow-sm lg:shrink-0 ${
          open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
      {/* Logo Section */}
      <div className="p-5 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-linear-to-br from-green-500 to-green-700 flex items-center justify-center shadow-md shadow-green-600/20 shrink-0">
            <Flame className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-slate-900 tracking-tight leading-tight">
              ThermaX
            </h1>
            <p className="text-xs font-semibold text-emerald-600">Admin Control</p>
          </div>
          {/* Close button — drawer only, hidden on desktop */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="lg:hidden p-2 -mr-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-700 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-4">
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
                  onClick={onClose}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group ${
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
                    <p className="text-sm truncate">{item.label}</p>
                    <p className="text-[11px] text-slate-400 font-normal truncate">
                      {item.description}
                    </p>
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
            onClick={onClose}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/60 transition-all duration-150 group"
          >
            <div className="p-2 rounded-lg bg-slate-100 text-slate-500 group-hover:bg-emerald-100 group-hover:text-emerald-700 transition-colors">
              <Globe className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">Public Dashboard</p>
              <p className="text-[11px] text-slate-400 truncate">Exit admin console</p>
            </div>
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 rotate-180 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </NavLink>
        </div>
      </nav>

      {/* User & Logout Section */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/60">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-9 h-9 rounded-full bg-linear-to-br from-emerald-600 to-green-700 flex items-center justify-center text-white shadow-xs font-bold text-sm">
            {user?.name?.charAt(0)?.toUpperCase() || 'A'}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">
              {user?.name || 'Administrator'}
            </p>
            <p className="text-xs text-emerald-600 font-semibold uppercase tracking-wider">
              {user?.role || 'ADMIN'}
            </p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors text-xs font-semibold shadow-2xs cursor-pointer"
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
