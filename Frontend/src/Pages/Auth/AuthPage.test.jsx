import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AuthPage from './AuthPage.jsx';

const authState = {
  login: vi.fn(),
  signup: vi.fn(),
  verifyEmailOtp: vi.fn(),
  resendVerificationOtp: vi.fn(),
  error: null,
  clearError: vi.fn(),
  isAuthenticated: false,
  user: null,
};

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => authState,
}));

vi.mock('../../services/api', () => ({
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
}));

function renderAuth(path = '/login', state) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: path, state }]}>
      <AuthPage />
    </MemoryRouter>
  );
}

function expectFrameAndPanel() {
  expect(screen.getByRole('link', { name: 'ThermaX home' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
  expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup');
  expect(screen.getByText(/Know where the heat/)).toBeInTheDocument();
  expect(screen.getByText(/Citizen reports, satellite temperature and weather data/)).toBeInTheDocument();
  for (const title of ['Heat Map', 'Checked Before It Counts', 'Cooler Neighbourhoods']) {
    expect(screen.getByText(title)).toBeInTheDocument();
  }
  expect(screen.getByText(/Reports and hotspots across Pakistan/)).toBeInTheDocument();
  expect(screen.getByText(/checked against weather, satellite temperature, location and photo presence/i)).toBeInTheDocument();
  expect(screen.getByText(/where shade and water are needed most/)).toBeInTheDocument();
  expect(
    screen.getByText(new RegExp(`Heat mapping for Pakistani cities · ${new Date().getFullYear()}`))
  ).toBeInTheDocument();
}

describe('AuthPage civic redesign, no element removed', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    authState.error = null;
    authState.isAuthenticated = false;
    authState.user = null;
    vi.clearAllMocks();
  });

  it('keeps every login element', () => {
    renderAuth('/login', { from: '/report', message: 'Please sign in to submit a heat report.' });
    expectFrameAndPanel();
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('Sign in to report heat and view hotspots')).toBeInTheDocument();
    expect(screen.getByText('Please sign in to submit a heat report.')).toBeInTheDocument();
    const email = screen.getByLabelText('Email address');
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toHaveAttribute('autocomplete', 'email');
    expect(email).toHaveAttribute('placeholder', 'you@example.com');
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.getByRole('button', { name: 'Forgot password?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign In' })).toBeInTheDocument();
  });

  it('password toggle and validation still work on login', () => {
    renderAuth('/login');
    const password = screen.getByLabelText('Password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Hide password' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authState.login).not.toHaveBeenCalled();
  });

  it('keeps every signup element and switches modes', () => {
    renderAuth('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByText('Create an account to report heat in your neighbourhood')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Email address')).toHaveAttribute('autocomplete', 'email');
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show confirm password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password requirements')).toBeInTheDocument();
    expect(screen.getAllByText(/at least 8 characters/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    fireEvent.change(password, { target: { value: 'Str0ng!pass' } });
    expect(screen.getByRole('meter', { name: 'Password strength' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Login' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
  });

  it('keeps forgot password step 1 and back behaviour', () => {
    renderAuth('/login');
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeInTheDocument();
    expect(screen.getByText('Enter your account email to receive a 6-digit recovery code')).toBeInTheDocument();
    expect(screen.getByText('We will email you a 6-digit recovery code.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email address')).toHaveValue('user@example.com');
    expect(screen.getByRole('button', { name: 'Send Recovery Code' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Back to Login/ }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
  });
});
