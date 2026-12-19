import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import ContextPanel from './ContextPanel';
import ContextModal from './ContextModal';
import useSelectedLocation from '../../hooks/useSelectedLocation';
import UserLocationInit from './UserLocationInit';
import LocationPromptModal from './LocationPromptModal';
import SkipLink from './SkipLink';
import {
  useFocusTrap,
  useMediaQuery,
  useScrollLock,
} from '../../hooks/useOverlay';
/**
 * Main application layout with shared Navbar.
 *
 * Structure:
 * ┌─────────────────────────────────────────┐
 * │ Navbar (h-16, sticky top-0) │
 * ├──────────────────────────┬──────────────┤
 * │ Main content area │ ContextPanel │
 * │ (scrollable) │ (slide-in) │
 * └──────────────────────────┴──────────────┘
 *
 * Container width: max-w-7xl, consistent across all pages.
 * Spacing scale : p-4 → sm:p-6 → lg:p-8 for progressive enhancement.
 */
const DashboardLayout = ({ children }) => {
  const { isPanelOpen, isModalOpen, selectedLocation, clearLocation } =
    useSelectedLocation();
  const location = useLocation();
  const mainRef = useRef(null);
  const contextPanelRef = useRef(null);
  // Below lg the context panel is a modal drawer; at lg and up it is a
  // static column. Trap, scroll lock, and inert follow that split.
  const isMobile = useMediaQuery('(max-width: 1023px)');
  const contextDrawerActive = isPanelOpen && isMobile;
  useScrollLock(contextDrawerActive);
  useFocusTrap(contextPanelRef, contextDrawerActive, {
    onEscape: clearLocation,
  });
  const isProfileRoute = location.pathname === '/profile';

  // The main element is the scroll container, so reset it on route change
  // instead of keeping the previous page's scroll position.
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);

  const mainClassName = isProfileRoute
    ? 'flex-1 w-full min-h-0 overflow-y-auto lg:overflow-hidden relative bg-slate-50'
    : 'flex-1 overflow-y-auto w-full relative scroll-smooth bg-slate-50';

  const contentClassName = isProfileRoute
    ? 'min-h-full lg:h-full max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-3 lg:py-4'
    : 'px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-7xl mx-auto w-full flex flex-col gap-6 lg:gap-8 pb-20 lg:pb-8';

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-50 font-sans">
      <SkipLink />
      <UserLocationInit />
      <LocationPromptModal />
      {/* ── Top Navigation ───────────────────────────────────────── */}
      <Navbar />
      {/* ── Main App Area ─────────────────────────────────────────── */}
      <div
        className={`flex-1 flex overflow-hidden transition-all duration-300 ${
          isPanelOpen ? 'lg:grid lg:grid-cols-[1fr_320px]' : ''
        }`}
      >
        {/* ── Main Content ───────────────────────────────────────── */}
        <main id="main-content" tabIndex={-1} ref={mainRef} className={mainClassName}>
          {/*
px: 4 → sm:6 → lg:8 (matches Navbar px-4 md:px-6 lg:px-8)
py: 6 → lg:8
max-w: 7xl (consistent page-width cap)
pb-20 on mobile (safe zone above mobile browser chrome)
*/}
          <div className={contentClassName}>
            {children}
          </div>
        </main>
        {/* ── Context Panel (right slide-in) ─────────────────────── */}
        <aside
          ref={(element) => {
            contextPanelRef.current = element;
            // Closed, the panel must not stay keyboard-focusable just
            // because it is translated off-screen (React 18: set the
            // inert property directly; visibility is the fallback).
            if (element) element.inert = !isPanelOpen;
          }}
          aria-label="Location context"
          role={contextDrawerActive ? 'dialog' : undefined}
          aria-modal={contextDrawerActive || undefined}
          tabIndex={-1}
          style={{
            transitionProperty: 'transform, visibility',
            transitionDelay: isPanelOpen ? '0ms' : '0ms, 300ms',
          }}
          className={`
fixed inset-y-0 right-0 z-40 w-80 max-w-[85vw]
bg-white
border-l border-slate-200
overflow-y-auto shadow-xl
duration-300 ease-in-out outline-none
lg:static lg:shadow-none
${isPanelOpen ? 'translate-x-0 visible' : 'translate-x-full invisible lg:hidden'}`}
        >
          <ContextPanel />
        </aside>
      </div>
      {/* ── Context Modal (overlay) ─────────────────────────────── */}
      {isModalOpen && selectedLocation && <ContextModal />}
    </div>
  );
};
export default DashboardLayout;
