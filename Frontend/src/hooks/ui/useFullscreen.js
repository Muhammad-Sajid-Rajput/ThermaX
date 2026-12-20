import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Fullscreen with a CSS fallback.
 *
 * Native fullscreen is preferred. Some browsers and embedded or
 * automated contexts reject requestFullscreen (permissions policy,
 * no trusted gesture) or never settle the promise. The old hook
 * swallowed that rejection in a console.error, so the button looked
 * dead and nothing on screen changed. Now any rejection, missing
 * API, or a request that has not entered fullscreen within a short
 * wait falls back to pseudo-fullscreen: the same fixed overlay the
 * component already styles for fullscreen, driven by local state.
 * isFullscreen is true in both modes, so legend and resize logic
 * treat them the same.
 */

const NATIVE_WAIT_MS = 800;

const nativeElement = () =>
  document.fullscreenElement || document.webkitFullscreenElement || null;

function useFullscreen(options = {}) {
  const { targetRef, onFullscreenChange } = options;
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;
  const isSupported =
    typeof document !== 'undefined' && !!document.fullscreenEnabled;

  const changeRef = useRef(onFullscreenChange);
  changeRef.current = onFullscreenChange;

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = !!nativeElement();
      setIsNativeFullscreen(active);
      if (active) {
        // Native took over, possibly after the fallback engaged.
        setIsPseudoFullscreen(false);
      }
      changeRef.current?.(active);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener(
        'webkitfullscreenchange',
        handleFullscreenChange
      );
    };
  }, []);

  // Pseudo-fullscreen: Esc closes it (native fullscreen gets Esc
  // from the browser) and page scroll behind the overlay is locked.
  useEffect(() => {
    if (!isPseudoFullscreen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setIsPseudoFullscreen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isPseudoFullscreen]);

  const requestFullscreen = useCallback(async () => {
    const element = targetRef?.current || document.documentElement;
    const request =
      element?.requestFullscreen || element?.webkitRequestFullscreen;
    if (request) {
      try {
        const entered = Promise.resolve(request.call(element)).then(
          () => !!nativeElement(),
          () => false
        );
        const timedOut = new Promise((resolve) => {
          setTimeout(() => resolve(false), NATIVE_WAIT_MS);
        });
        if (await Promise.race([entered, timedOut])) {
          setIsNativeFullscreen(true);
          return true;
        }
      } catch {
        // Fall through to pseudo-fullscreen below.
      }
    }
    if (!element) return false;
    setIsPseudoFullscreen(true);
    return true;
  }, [targetRef]);

  const exitFullscreen = useCallback(async () => {
    if (isPseudoFullscreen) {
      setIsPseudoFullscreen(false);
      return true;
    }
    if (nativeElement()) {
      try {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(
          document
        );
        setIsNativeFullscreen(false);
        return true;
      } catch {
        // Browser refused the exit; fullscreenchange will resync.
        return false;
      }
    }
    return false;
  }, [isPseudoFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    if (isPseudoFullscreen || nativeElement()) {
      return exitFullscreen();
    }
    return requestFullscreen();
  }, [isPseudoFullscreen, exitFullscreen, requestFullscreen]);

  return {
    isFullscreen,
    isNativeFullscreen,
    isPseudoFullscreen,
    isSupported,
    error: null,
    requestFullscreen,
    exitFullscreen,
    toggleFullscreen,
    isCurrentlyFullscreen: () => !!nativeElement() || isPseudoFullscreen,
  };
}

export default useFullscreen;
