import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Navbar from './Navbar.jsx';

const authState = {
  user: null,
  logout: vi.fn(),
  isAuthenticated: false,
  isSessionRestoring: false,
};

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

function renderNavbar() {
  return render(
    <MemoryRouter initialEntries={['/no-such-page']}>
      <Navbar />
    </MemoryRouter>
  );
}

describe('Navbar auth flash', () => {
  beforeEach(() => {
    authState.user = null;
    authState.isAuthenticated = false;
    authState.isSessionRestoring = false;
  });
  afterEach(() => cleanup());

  it('shows no Login or Sign up while a stored session is restored', () => {
    authState.isSessionRestoring = true;
    renderNavbar();
    expect(screen.queryByRole('link', { name: 'Login' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign up' })).not.toBeInTheDocument();
  });

  it('shows Login and Sign up once signed out is confirmed', () => {
    renderNavbar();
    expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
  });
});
