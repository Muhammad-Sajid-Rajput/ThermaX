// Recovery from stale lazy-route chunks after a deploy.
//
// Every route is React.lazy, so each page is a hashed chunk file. When a
// new deploy replaces those files, a tab still holding the previous
// index.html asks for a chunk hash that no longer exists, the dynamic
// import rejects, and the error boundary shows "Something went wrong".
// A plain reload fixes it because the fresh index.html points at the new
// hashes. So: detect that specific failure and reload once, guarded by a
// sessionStorage timestamp per path so a genuinely broken chunk cannot
// loop. The guard clears after the app loads and settles, and also
// expires, so a later deploy in the same session can recover again.

const GUARD_PREFIX = 'thermax:chunk-reload:';
const GUARD_TTL_MS = 60_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /chunkloaderror/i,
  /loading chunk [\w-]+ failed/i,
  /unable to preload css/i,
];

export function isChunkLoadError(error) {
  if (!error) return false;
  const text = `${error.name || ''} ${error.message || error}`;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

function guardKey(pathname) {
  return `${GUARD_PREFIX}${pathname}`;
}

// Returns true when a reload was triggered. Dependencies are injectable
// for tests; defaults use the real window/sessionStorage.
export function recoverFromChunkError(
  error,
  {
    reload = () => window.location.reload(),
    storage = window.sessionStorage,
    pathname = window.location.pathname,
    now = Date.now(),
  } = {}
) {
  if (!isChunkLoadError(error)) return false;
  try {
    const last = Number(storage.getItem(guardKey(pathname)));
    if (last && now - last < GUARD_TTL_MS) return false;
    storage.setItem(guardKey(pathname), String(now));
  } catch {
    // Storage unavailable (private mode): still reload once. Without a
    // guard a broken chunk could loop, but storage being blocked while
    // the chunk is also permanently broken is the rarer failure.
  }
  reload();
  return true;
}

// Clear reload guards once the app has loaded and settled. The delay
// matters: the root renders before the lazy route chunk resolves, so
// clearing immediately would re-arm the reload while the same stale
// chunk is still failing and loop. If no chunk error arrives within
// the settle window, the load succeeded.
export function scheduleChunkGuardClear(
  delayMs = 5_000,
  storage = window.sessionStorage
) {
  return setTimeout(() => {
    try {
      const keys = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (key && key.startsWith(GUARD_PREFIX)) keys.push(key);
      }
      keys.forEach((key) => storage.removeItem(key));
    } catch {
      // Nothing to clear if storage is unavailable.
    }
  }, delayMs);
}

// Catch chunk failures that never reach React: Vite preload errors and
// unhandled dynamic-import rejections outside a lazy route.
export function installChunkRecoveryListeners(target = window) {
  const onPreloadError = (event) => {
    // Vite throws the preload error unless prevented; we handle it by
    // reloading for fresh chunk hashes instead.
    event.preventDefault();
    recoverFromChunkError(
      event.payload || new Error('Failed to fetch dynamically imported module')
    );
  };
  const onUnhandledRejection = (event) => {
    recoverFromChunkError(event.reason);
  };
  target.addEventListener('vite:preloadError', onPreloadError);
  target.addEventListener('unhandledrejection', onUnhandledRejection);
  return () => {
    target.removeEventListener('vite:preloadError', onPreloadError);
    target.removeEventListener('unhandledrejection', onUnhandledRejection);
  };
}
