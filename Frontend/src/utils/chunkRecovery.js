// Recovery from stale lazy-route chunks after a deploy.
//
// Every route is React.lazy, so each page is a hashed chunk file. When a
// new deploy replaces those files, a tab still holding the previous
// index.html asks for a chunk hash that no longer exists and the dynamic
// import rejects. Two failure shapes were seen live:
//   1. The SPA rewrite answered the missing chunk with index.html, so the
//      browser reported a MIME type error for the module script, a
//      message the first version of this file did not recognise, and the
//      error boundary card showed instead of auto-reloading.
//   2. Reloading during the deploy itself could land on a blank page
//      when the entry chunk failed, so no app code ran at all. The
//      inline watchdog in index.html covers that case; the blank-root
//      check here is the same logic for when this module does load.
//
// Recovery: navigate to the same URL with a cache-busting _fresh
// parameter (a plain reload can serve the cached index.html again),
// up to three attempts per path with growing delays, because a deploy
// still propagating needs a few seconds before the new hashes resolve.
// The attempt record expires, and clears after a settled load, so a
// later deploy in the same session can recover again. main.jsx strips
// the _fresh parameter from the address bar after a successful load.

const GUARD_PREFIX = 'thermax:chunk-reload:';
const GUARD_WINDOW_MS = 30_000;
const MAX_ATTEMPTS = 3;
const ATTEMPT_DELAYS_MS = [0, 2_000, 5_000];

const CHUNK_ERROR_PATTERNS = [
  /dynamically imported module/i,
  /importing a module script failed/i,
  /failed to load module script/i,
  /expected a javascript/i,
  /mime type/i,
  /chunkloaderror/i,
  /loading (css )?chunk [\w-]+ failed/i,
  /unable to preload css/i,
  /failed to import/i,
  /error loading dynamically/i,
];

// Errors arrive wrapped: Vite preload rejections, React lazy, and
// browsers nest the real failure under cause/payload. Walk the chain.
function errorText(error, depth = 0) {
  if (!error || depth > 4) return '';
  if (typeof error === 'string') return error;
  const parts = [error.name || '', error.message || ''];
  if (error.cause) parts.push(errorText(error.cause, depth + 1));
  if (error.payload) parts.push(errorText(error.payload, depth + 1));
  if (!parts.join('').trim()) parts.push(String(error));
  return parts.join(' ');
}

export function isChunkLoadError(error) {
  if (!error) return false;
  const text = errorText(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

export function buildFreshUrl(href, now = Date.now()) {
  try {
    const url = new URL(href);
    url.searchParams.set('_fresh', String(now));
    return url.toString();
  } catch {
    return href;
  }
}

// Remove the cache-busting parameter once the app has loaded, without
// a navigation. Returns true when the URL changed.
export function stripFreshParam(
  location = window.location,
  history = window.history
) {
  try {
    const url = new URL(location.href);
    if (!url.searchParams.has('_fresh')) return false;
    url.searchParams.delete('_fresh');
    history.replaceState(null, '', url.toString());
    return true;
  } catch {
    return false;
  }
}

function guardKey(pathname) {
  return `${GUARD_PREFIX}${pathname}`;
}

function readAttempts(storage, pathname, now) {
  try {
    const raw = storage.getItem(guardKey(pathname));
    if (!raw) return { count: 0, firstAt: now };
    const parsed = JSON.parse(raw);
    if (typeof parsed === 'number') {
      // Legacy format from the first version: a bare timestamp.
      return now - parsed < GUARD_WINDOW_MS
        ? { count: 1, firstAt: parsed }
        : { count: 0, firstAt: now };
    }
    if (!parsed || now - parsed.firstAt >= GUARD_WINDOW_MS) {
      return { count: 0, firstAt: now };
    }
    return { count: parsed.count || 0, firstAt: parsed.firstAt };
  } catch {
    return { count: 0, firstAt: now };
  }
}

let chunkErrorThisLoad = false;

export function resetChunkRecoveryForTests() {
  chunkErrorThisLoad = false;
}

// Returns true when a recovery navigation was triggered or scheduled.
// Dependencies are injectable for tests; defaults use the real window.
export function recoverFromChunkError(
  error,
  {
    reload,
    storage = window.sessionStorage,
    pathname = window.location.pathname,
    href = window.location.href,
    now = Date.now(),
    setTimeoutFn = setTimeout,
  } = {}
) {
  if (!isChunkLoadError(error)) return false;
  chunkErrorThisLoad = true;
  const attempts = readAttempts(storage, pathname, now);
  if (attempts.count >= MAX_ATTEMPTS) return false;
  const next = { count: attempts.count + 1, firstAt: attempts.firstAt };
  try {
    storage.setItem(guardKey(pathname), JSON.stringify(next));
  } catch {
    // Storage unavailable: still navigate. The _fresh parameter makes
    // each attempt fetch a new index, so this cannot serve stale HTML
    // in a loop, and the delay below slows any repeat.
  }
  const navigate =
    reload ||
    ((url) => {
      if (window.location.replace) window.location.replace(url);
      else window.location.reload();
    });
  const target = buildFreshUrl(href, now);
  const delay = ATTEMPT_DELAYS_MS[attempts.count] || 0;
  if (delay > 0) setTimeoutFn(() => navigate(target), delay);
  else navigate(target);
  return true;
}

// Clear attempt records once the app has loaded and settled, but only
// when no chunk error happened during this load. Clearing after a
// failed load would re-arm attempts while the same stale chunk is
// still resolving and could loop.
export function scheduleChunkGuardClear(
  delayMs = 10_000,
  storage = window.sessionStorage
) {
  return setTimeout(() => {
    if (chunkErrorThisLoad) return;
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

// Blank-root watchdog: if the app never rendered (entry chunk failed
// during a deploy), navigate fresh once the timeout passes. The inline
// copy in index.html runs even when this module never loads; this
// version exists for tests and as a second net.
export function installBlankRootWatchdog({
  documentRef = document,
  storage = window.sessionStorage,
  pathname = window.location.pathname,
  href = window.location.href,
  navigate,
  timeoutMs = 8_000,
  setTimeoutFn = setTimeout,
  now = Date.now(),
} = {}) {
  return setTimeoutFn(() => {
    const root = documentRef.getElementById('root');
    if (root && (root.childElementCount > 0 || root.textContent.trim())) {
      return false;
    }
    return recoverFromChunkError(
      new Error('Failed to fetch dynamically imported module: blank root'),
      { reload: navigate, storage, pathname, href, now, setTimeoutFn }
    );
  }, timeoutMs);
}

// Catch chunk failures that never reach React: Vite preload errors and
// unhandled dynamic-import rejections outside a lazy route.
export function installChunkRecoveryListeners(target = window) {
  const onPreloadError = (event) => {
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
