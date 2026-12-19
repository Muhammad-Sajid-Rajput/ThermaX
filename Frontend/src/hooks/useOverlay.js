import { useEffect, useRef, useState } from 'react';

/**
 * Shared overlay behaviour for the one modal and drawer pattern (Chunk 6):
 * focus trap, Escape, focus return, scroll lock, and inert closed drawers.
 *
 * React 18 does not support the boolean `inert` JSX prop (that arrived in
 * React 19), so closed drawers get `inert` set through a ref callback, with
 * `visibility` classes as the fallback where `inert` is unsupported.
 */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), ' +
  'input:not([disabled]), select:not([disabled]), ' +
  '[tabindex]:not([tabindex="-1"])';

export function getFocusable(container) {
  if (!container) return [];
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (el) =>
      !el.hasAttribute('disabled') &&
      el.getAttribute('aria-hidden') !== 'true' &&
      !el.closest('[hidden]')
  );
}

// Stack of open overlays, topmost last. Only the topmost overlay answers
// Escape and Tab, so a confirmation opened over a detail modal closes
// alone instead of taking the detail modal with it.
const overlayStack = [];

let scrollLockCount = 0;
let overflowBeforeLock = '';

/** Lock body scroll while any overlay is open; nested overlays share it. */
export function useScrollLock(active) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    if (scrollLockCount === 0) {
      overflowBeforeLock = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollLockCount += 1;
    return () => {
      scrollLockCount = Math.max(0, scrollLockCount - 1);
      if (scrollLockCount === 0) {
        document.body.style.overflow = overflowBeforeLock;
      }
    };
  }, [active]);
}

/**
 * Trap Tab inside `containerRef` while active, close on Escape, move focus
 * in on open (the `[data-autofocus]` element if present, otherwise the
 * container itself, which needs tabIndex={-1}), and return focus to the
 * element that opened the overlay when it closes.
 */
export function useFocusTrap(containerRef, active, { onEscape } = {}) {
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  useEffect(() => {
    if (!active || typeof document === 'undefined') return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const entry = { id: Symbol('overlay'), container };
    overlayStack.push(entry);
    const previouslyFocused = document.activeElement;

    const initial =
      container.querySelector('[data-autofocus]') || container;
    if (typeof initial.focus === 'function') initial.focus();

    const handleKeyDown = (event) => {
      if (overlayStack[overlayStack.length - 1] !== entry) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onEscapeRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = getFocusable(container);
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !container.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !container.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      const index = overlayStack.indexOf(entry);
      if (index !== -1) overlayStack.splice(index, 1);
      // Return focus to the opener, unless focus has already been moved
      // somewhere deliberate outside the overlay (for example a navigation
      // triggered from inside it).
      const current = document.activeElement;
      const focusInsideOrLost =
        !current || current === document.body || container.contains(current);
      if (!focusInsideOrLost) return;
      if (
        previouslyFocused &&
        previouslyFocused !== document.body &&
        previouslyFocused.isConnected &&
        typeof previouslyFocused.focus === 'function'
      ) {
        previouslyFocused.focus();
        return;
      }
      // The opener is gone (the action removed its row or button) but an
      // overlay underneath is still open: land back inside it instead of
      // dropping focus on the page body behind a modal.
      const underneath = overlayStack[overlayStack.length - 1];
      if (underneath?.container?.isConnected) {
        const target =
          underneath.container.querySelector('[data-autofocus]') ||
          underneath.container;
        target.focus();
      }
    };
  }, [containerRef, active]);
}

/** True while the media query matches; used to trap only mobile drawers. */
export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(query).matches;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(query);
    const handleChange = () => setMatches(media.matches);
    handleChange();
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [query]);

  return matches;
}

