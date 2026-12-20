// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  buildFreshUrl,
  installBlankRootWatchdog,
  isChunkLoadError,
  recoverFromChunkError,
  resetChunkRecoveryForTests,
  scheduleChunkGuardClear,
  stripFreshParam,
} from './chunkRecovery.js';

const chunkError = new TypeError(
  'Failed to fetch dynamically imported module: https://therma-x.vercel.app/assets/ReportsPage-abc123.js'
);
const href = 'https://therma-x.vercel.app/admin/reports';

beforeEach(() => {
  resetChunkRecoveryForTests();
  window.sessionStorage.clear();
  vi.useRealTimers();
  document.body.innerHTML = '<div id="root"></div>';
});

describe('isChunkLoadError', () => {
  it('matches browser chunk failure messages including MIME errors', () => {
    expect(isChunkLoadError(chunkError)).toBe(true);
    expect(
      isChunkLoadError(new Error('Importing a module script failed.'))
    ).toBe(true);
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of 'text/html'."
        )
      )
    ).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(
      true
    );
    expect(
      isChunkLoadError(new Error('Unable to preload CSS for /assets/x.css'))
    ).toBe(true);
    const named = new Error('x');
    named.name = 'ChunkLoadError';
    expect(isChunkLoadError(named)).toBe(true);
  });

  it('matches wrapped errors through cause and payload', () => {
    const wrapped = new Error('route failed', { cause: chunkError });
    expect(isChunkLoadError(wrapped)).toBe(true);
    const payload = new Error('preload');
    payload.payload = new TypeError(
      'Failed to load module script: MIME type text/html'
    );
    expect(isChunkLoadError(payload)).toBe(true);
  });

  it('does not match ordinary errors', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of null'))).toBe(
      false
    );
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('recoverFromChunkError', () => {
  it('navigates to a cache-busting URL for a chunk error', () => {
    const reload = vi.fn();
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/admin/reports',
        href,
      })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload.mock.calls[0][0]).toContain('/admin/reports?_fresh=');
  });

  it('allows up to three attempts with delays, then stops', () => {
    const reload = vi.fn();
    const timers = [];
    const setTimeoutFn = (fn, ms) => timers.push({ fn, ms });
    const now = Date.now();
    const opts = {
      reload,
      pathname: '/admin/reports',
      href,
      now,
      setTimeoutFn,
    };
    expect(recoverFromChunkError(chunkError, opts)).toBe(true);
    expect(recoverFromChunkError(chunkError, opts)).toBe(true);
    expect(recoverFromChunkError(chunkError, opts)).toBe(true);
    expect(recoverFromChunkError(chunkError, opts)).toBe(false);
    // First attempt immediate, later attempts delayed for propagation.
    expect(reload).toHaveBeenCalledTimes(1);
    expect(timers.map((t) => t.ms)).toEqual([2_000, 5_000]);
    timers.forEach((t) => t.fn());
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it('guards per path and resets after the window', () => {
    const reload = vi.fn();
    const now = Date.now();
    recoverFromChunkError(chunkError, { reload, pathname: '/a', href, now });
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/b',
        href,
        now: now + 1_000,
      })
    ).toBe(true);
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/a',
        href,
        now: now + 31_000,
      })
    ).toBe(true);
  });

  it('never navigates for a non-chunk error', () => {
    const reload = vi.fn();
    expect(
      recoverFromChunkError(new Error('boom'), { reload, pathname: '/', href })
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('fresh URL helpers', () => {
  it('builds and strips the cache-busting parameter', () => {
    expect(buildFreshUrl(`${href}?x=1`, 123)).toContain('_fresh=123');
    const replaceState = vi.fn();
    expect(
      stripFreshParam({ href: `${href}?_fresh=123&x=1` }, { replaceState })
    ).toBe(true);
    expect(replaceState.mock.calls[0][2]).toContain('x=1');
    expect(replaceState.mock.calls[0][2]).not.toContain('_fresh');
    expect(stripFreshParam({ href }, { replaceState })).toBe(false);
  });
});

describe('installBlankRootWatchdog', () => {
  it('navigates fresh when the root stays empty', () => {
    const navigate = vi.fn();
    const timers = [];
    installBlankRootWatchdog({
      navigate,
      pathname: '/admin/reports',
      href,
      setTimeoutFn: (fn, ms) => timers.push({ fn, ms }),
    });
    expect(timers[0].ms).toBe(8_000);
    timers[0].fn();
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toContain('_fresh=');
  });

  it('does nothing when the app rendered', () => {
    document.getElementById('root').innerHTML = '<p>Loaded</p>';
    const navigate = vi.fn();
    const timers = [];
    installBlankRootWatchdog({
      navigate,
      pathname: '/admin/reports',
      href,
      setTimeoutFn: (fn, ms) => timers.push({ fn, ms }),
    });
    timers[0].fn();
    expect(navigate).not.toHaveBeenCalled();
  });
});

describe('scheduleChunkGuardClear', () => {
  it('clears attempt records after a settled load with no chunk error', () => {
    vi.useFakeTimers();
    window.sessionStorage.setItem(
      'thermax:chunk-reload:/settled',
      JSON.stringify({ count: 3, firstAt: Date.now() })
    );
    scheduleChunkGuardClear(10_000);
    vi.advanceTimersByTime(10_000);
    expect(
      window.sessionStorage.getItem('thermax:chunk-reload:/settled')
    ).toBeNull();
  });
});
