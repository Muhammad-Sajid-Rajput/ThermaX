// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  isChunkLoadError,
  recoverFromChunkError,
  scheduleChunkGuardClear,
} from './chunkRecovery.js';

const chunkError = new TypeError(
  'Failed to fetch dynamically imported module: https://therma-x.vercel.app/assets/ReportsPage-abc123.js'
);

beforeEach(() => {
  window.sessionStorage.clear();
  vi.useRealTimers();
});

describe('isChunkLoadError', () => {
  it('matches browser chunk failure messages', () => {
    expect(isChunkLoadError(chunkError)).toBe(true);
    expect(
      isChunkLoadError(new Error('Importing a module script failed.'))
    ).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(
      true
    );
    const named = new Error('x');
    named.name = 'ChunkLoadError';
    expect(isChunkLoadError(named)).toBe(true);
  });

  it('does not match ordinary errors', () => {
    expect(isChunkLoadError(new Error('Cannot read properties of null'))).toBe(
      false
    );
    expect(isChunkLoadError(null)).toBe(false);
  });
});

describe('recoverFromChunkError', () => {
  it('reloads once for a chunk error', () => {
    const reload = vi.fn();
    expect(
      recoverFromChunkError(chunkError, { reload, pathname: '/reports' })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not loop when the chunk still fails after reload', () => {
    const reload = vi.fn();
    const now = Date.now();
    recoverFromChunkError(chunkError, { reload, pathname: '/reports', now });
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/reports',
        now: now + 2_000,
      })
    ).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('guards per path and allows recovery again after the guard expires', () => {
    const reload = vi.fn();
    const now = Date.now();
    recoverFromChunkError(chunkError, { reload, pathname: '/reports', now });
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/my-reports',
        now: now + 1_000,
      })
    ).toBe(true);
    expect(
      recoverFromChunkError(chunkError, {
        reload,
        pathname: '/reports',
        now: now + 61_000,
      })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it('never reloads for a non-chunk error', () => {
    const reload = vi.fn();
    expect(
      recoverFromChunkError(new Error('boom'), { reload, pathname: '/' })
    ).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('scheduleChunkGuardClear', () => {
  it('clears guards after the settle delay', () => {
    vi.useFakeTimers();
    const reload = vi.fn();
    recoverFromChunkError(chunkError, { reload, pathname: '/reports' });
    scheduleChunkGuardClear(5_000);
    vi.advanceTimersByTime(5_000);
    expect(
      recoverFromChunkError(chunkError, { reload, pathname: '/reports' })
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });
});
