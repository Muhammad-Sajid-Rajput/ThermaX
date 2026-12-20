// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary.jsx';

const realLocation = window.location;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'location', {
    value: realLocation,
    configurable: true,
  });
});

function mockReload(pathname = '/reports') {
  const reload = vi.fn();
  Object.defineProperty(window, 'location', {
    value: {
      pathname,
      href: `https://therma-x.vercel.app${pathname}`,
      replace: reload,
      reload,
    },
    configurable: true,
  });
  return reload;
}

function ChunkBoom() {
  throw new TypeError('Failed to fetch dynamically imported module: x.js');
}

function Boom() {
  throw new Error('secret stack detail');
}

describe('ErrorBoundary', () => {
  it('renders children when nothing throws', () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>
    );
    expect(screen.getByText('All good')).toBeInTheDocument();
  });

  it('shows a calm fallback with reload and no error detail', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong'
    );
    expect(
      screen.getByRole('button', { name: 'Reload page' })
    ).toBeInTheDocument();
    expect(screen.queryByText(/secret stack detail/)).not.toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
  });

  it('reloads once on a stale chunk error instead of showing the card', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = mockReload();
    render(
      <ErrorBoundary>
        <ChunkBoom />
      </ErrorBoundary>
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload.mock.calls[0][0]).toContain('_fresh=');
    expect(screen.getByRole('status')).toHaveTextContent(/updated/i);
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });

  it('shows the card when the chunk still fails after all attempts', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const reload = mockReload();
    window.sessionStorage.setItem(
      'thermax:chunk-reload:/reports',
      JSON.stringify({ count: 3, firstAt: Date.now() })
    );
    render(
      <ErrorBoundary>
        <ChunkBoom />
      </ErrorBoundary>
    );
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Something went wrong'
    );
  });
});
