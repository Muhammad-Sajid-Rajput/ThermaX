import { useState, useEffect, useCallback, useRef } from 'react';

/**
 * Fullscreen that always visibly engages on click.
 *
 * Earlier versions waited on the native requestFullscreen promise
 * (rejection, or an 800ms race) before showing the CSS overlay.
 * In automated and some embedded browsers that promise never
 * settles and timers are throttled, so the click appeared dead:
 * no fullscreen, no legend, no error. Now the pseudo-fullscreen
 * overlay engages synchronously on click, and native fullscreen,
 * if the browser grants it, upgrades the overlay in place. If
 * native never engages, the overlay simply stays. Exit and Esc
 * work in both modes, and a generation guard stops a late native
 * grant from reopening fullscreen after the user already exited.
 */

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
  // Incremented on every enter/exit so a native grant that arrives
  // after the user exited cannot reopen fullscreen.
  const generationRef = useRef(0);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const active = !!nativeElement();
      setIsNativeFullscreen(active);
      if (active) {
        // Native took over from the overlay.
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
      if (event.key === 'Escape') {
        generationRef.current += 1;
        setIsPseudoFullscreen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isPseudoFullscreen]);

  const requestFullscreen = useCallback(() => {
    const element = targetRef?.current || document.documentElement;
    if (!element) return false;
    const generation = ++generationRef.current;
    // Visible immediately, whatever the native API does next.
    setIsPseudoFullscreen(true);
    const request =
      element.requestFullscreen || element.webkitRequestFullscreen;
    if (request) {
      try {
        Promise.resolve(request.call(element)).then(
          () => {
            if (generationRef.current !== generation) return;
            if (nativeElement()) {
              setIsNativeFullscreen(true);
              setIsPseudoFullscreen(false);
            }
            // Resolved without entering: overlay stays, still fullscreen.
          },
          () => {
            // Rejected (blocked policy, untrusted gesture): overlay stays.
          }
        );
      } catch {
        // Synchronous throw: overlay stays.
      }
    }
    return true;
  }, [targetRef]);

  const exitFullscreen = useCallback(async () => {
    generationRef.current += 1;
    setIsPseudoFullscreen(false);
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
    setIsNativeFullscreen(false);
    return true;
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (isPseudoFullscreen || isNativeFullscreen || nativeElement()) {
      return exitFullscreen();
    }
    return requestFullscreen();
  }, [isPseudoFullscreen, isNativeFullscreen, exitFullscreen, requestFullscreen]);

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
