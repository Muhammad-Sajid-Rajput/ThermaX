import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import AdminSidebar from './AdminSidebar';
import AdminHeader from './AdminHeader';
import SkipLink from '../layout/SkipLink';
/**
 * Admin layout
 * * Structure:
 * ┌──────────┬─────────────────────────────────────────┐
 * │ │ Admin Header (System Status) │
 * │ Sidebar ├─────────────────────────────────────────┤
 * │(fixed) │ │
 * │ │ Main Content Area (scrollable) │
 * │ │ │
 * └──────────┴─────────────────────────────────────────┘
 *
 * Responsive behaviour: on mobile/tablet the sidebar is a slide-in
 * drawer (opened from the hamburger button in AdminHeader); from lg
 * up it is the static column it has always been.
 */
const AdminLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const mainRef = useRef(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 print:h-auto print:min-h-0 print:overflow-visible print:block print:bg-white print:p-0 print:m-0">
      <SkipLink />
      {/* Left Sidebar - Fixed */}
      <div className="no-print print:hidden">
        <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </div>
      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden print:h-auto print:min-h-0 print:overflow-visible print:block print:p-0 print:m-0">
        {/* Admin Header */}
        <div className="no-print print:hidden">
          <AdminHeader onMenuClick={() => setSidebarOpen(true)} />
        </div>
        {/* Scrollable Main Content */}
        <main id="main-content" tabIndex={-1} ref={mainRef} className="flex-1 overflow-y-auto overflow-x-hidden scroll-smooth print:h-auto print:min-h-0 print:overflow-visible print:block print:p-0 print:m-0">
          <div className="p-4 sm:p-6 lg:p-8 print:p-0 print:m-0">{children}</div>
        </main>
      </div>
    </div>
  );
};
export default AdminLayout;
