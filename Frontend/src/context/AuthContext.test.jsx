import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({
  authenticateUser: vi.fn(),
  registerUser: vi.fn(),
  logoutUser: vi.fn(),
  fetchCurrentUser: vi.fn(),
  onTokenRefresh: vi.fn(() => () => {}),
  verifyEmail: vi.fn(),
  resendOtp: vi.fn(),
}));

vi.mock('../services/api', () => api);
vi.mock('../stores/userLocationStore', () => ({
  default: { getState: () => ({ openPrompt() {}, requestLocation() {}, clearLocation() {} }) },
}));

async function renderWithStoredAdminSession() {
  localStorage.setItem('thermax_token', 'stored-token');
  localStorage.setItem(
    'thermax_user',
    JSON.stringify({ name: 'Stored Admin', email: 'a@example.com', role: 'admin' })
  );
  vi.resetModules();
  const { AuthProvider, useAuth } = await import('./AuthContext.jsx');
  function Probe() {
    const auth = useAuth();
    return (
      <div>
        <span data-testid="state">
          {JSON.stringify({
            isAuthenticated: auth.isAuthenticated,
            isLoading: auth.isLoading,
            isSessionRestoring: auth.isSessionRestoring,
            role: auth.role,
            user: auth.user?.name ?? null,
          })}
        </span>
        <button type="button" onClick={() => auth.logout()}>
          Log out
        </button>
      </div>
    );
  }
  render(
    <MemoryRouter>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </MemoryRouter>
  );
  return () => JSON.parse(screen.getByTestId('state').textContent);
}

describe('AuthContext stored-session handling', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    api.onTokenRefresh.mockReturnValue(() => {});
    api.logoutUser.mockResolvedValue({});
  });
  afterEach(() => cleanup());

  it('does not grant role from storage before /me confirms the session', async () => {
    let resolveMe;
    api.fetchCurrentUser.mockReturnValue(new Promise((resolve) => { resolveMe = resolve; }));
    const state = await renderWithStoredAdminSession();
    expect(state()).toEqual({ isAuthenticated: false, isLoading: true, isSessionRestoring: true, role: null, user: null });
    await act(async () => {
      resolveMe({ name: 'Real Admin', email: 'a@example.com', role: 'admin' });
    });
    await waitFor(() => expect(state().isAuthenticated).toBe(true));
    expect(state().isSessionRestoring).toBe(false);
    expect(state().role).toBe('ADMIN');
    expect(state().user).toBe('Real Admin');
  });

  it('logout returns a hard unauthenticated state, not the stored initial session', async () => {
    api.fetchCurrentUser.mockResolvedValue({ name: 'Real Admin', email: 'a@example.com', role: 'admin' });
    const state = await renderWithStoredAdminSession();
    await waitFor(() => expect(state().isAuthenticated).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }));
    await waitFor(() => expect(state().isAuthenticated).toBe(false));
    expect(state()).toEqual({ isAuthenticated: false, isLoading: false, isSessionRestoring: false, role: null, user: null });
  });
});
