import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';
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
  isSessionRestoring: false,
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
  // Header and footer removed at user instruction; logo home link
  // lives inside the card panel so there is still a way home.
  expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
}

describe('AuthPage civic redesign, no element removed', () => {
  afterEach(() => cleanup());
  beforeEach(() => {
    authState.error = null;
    authState.isAuthenticated = false;
    authState.isSessionRestoring = false;
    authState.user = null;
    vi.clearAllMocks();
  });

  it('shows neutral loading, not the form, while a session is restored', () => {
    authState.isSessionRestoring = true;
    renderAuth('/login');
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session...');
    expect(screen.queryByRole('heading', { name: 'Welcome back' })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
  });

  it('shows neutral loading, not the form, when already signed in', () => {
    authState.isAuthenticated = true;
    authState.user = { role: 'ADMIN' };
    renderAuth('/signup');
    expect(screen.getByRole('status')).toHaveTextContent('Checking your session...');
    expect(screen.queryByLabelText('Email address')).not.toBeInTheDocument();
  });

  it('keeps every login element', () => {
    renderAuth('/login', { from: '/report', message: 'Please sign in to submit a heat report.' });
    expectFrameAndPanel();
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.getByText('Sign in to report heat and view hotspots')).toBeInTheDocument();
    const notifications = screen.getByLabelText('Notifications');
    expect(notifications).toHaveClass('fixed', 'right-4', 'top-4');
    expect(within(notifications).getByText('Please sign in to submit a heat report.')).toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveTextContent('Please sign in to submit a heat report.');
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
    // Inline under the fields, and the first error also as a popup.
    expect(screen.getAllByText('Email is required')).toHaveLength(2);
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Notifications')).getByRole('alert')).toHaveTextContent('Email is required');
    expect(authState.login).not.toHaveBeenCalled();
  });

  it('keeps every signup element across the 3 steps and switches modes', async () => {
    renderAuth('/login');
    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument();
    expect(screen.getByText('Create an account to report heat in your neighbourhood')).toBeInTheDocument();
    // Step 1: details only
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Details')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByRole('heading', { level: 2, name: 'Your details' })).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveAttribute('autocomplete', 'name');
    expect(screen.getByLabelText('Email address')).toHaveAttribute('autocomplete', 'email');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create Account' })).not.toBeInTheDocument();

    // Invalid details block advancing, errors near fields
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'A' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'not-an-email' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getAllByText('Name must be at least 2 characters')).toHaveLength(2);
    expect(screen.getByText('Please enter a valid email')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    // Step 2: password only
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('Password', { selector: 'li' })).toHaveAttribute('aria-current', 'step');
    const stepHeading = screen.getByRole('heading', { level: 2, name: 'Choose a password' });
    await waitFor(() => expect(stepHeading).toHaveFocus());
    expect(screen.queryByLabelText('Full name')).not.toBeInTheDocument();
    const password = screen.getByLabelText('Password');
    expect(password).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('Confirm password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByRole('button', { name: 'Show password' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show confirm password' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Password requirements')).not.toBeInTheDocument();
    expect(screen.getAllByText(/8\+ characters/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
    fireEvent.change(password, { target: { value: 'Str0ng!pass' } });
    expect(screen.getByRole('meter', { name: 'Password strength' })).toBeInTheDocument();

    // Back preserves entered values
    fireEvent.click(screen.getByRole('button', { name: /Back/ }));
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveValue('Test User');
    expect(screen.getByLabelText('Email address')).toHaveValue('user@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByLabelText('Password')).toHaveValue('Str0ng!pass');

    // Mode switch preserves values
    fireEvent.click(screen.getByRole('link', { name: 'Login' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome back' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Sign up' }));
    expect(screen.getByLabelText('Password')).toHaveValue('Str0ng!pass');
  });

  it('signup step 2 validates password and submit reaches OTP step 3', async () => {
    authState.signup.mockResolvedValue({
      success: true,
      isEmailVerified: false,
      message: 'Account created! Enter the 6-digit verification code sent to your email.',
    });
    renderAuth('/signup');
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Test User' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'weak' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'different' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    expect(screen.getAllByText('Passwords do not match').length).toBeGreaterThan(0);
    expect(authState.signup).not.toHaveBeenCalled();
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Str0ng!pass' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Str0ng!pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: 'Verify your email' })).toBeInTheDocument()
    );
    expect(authState.signup).toHaveBeenCalledWith({
      name: 'Test User',
      email: 'user@example.com',
      password: 'Str0ng!pass',
    });
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    expect(screen.getByText('Verify')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByLabelText('6-Digit Verification Code')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Notifications')).getByRole('status')).toHaveTextContent(
      'Account created! Enter the 6-digit verification code sent to your email.'
    );
    expect(screen.getByRole('main')).not.toHaveTextContent('Account created!');
    const resendButton = screen.getByRole('button', { name: /Resend code in 60s/ });
    expect(resendButton).toBeDisabled();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ThermaX home' })).toHaveAttribute('href', '/');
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

  it('login failure shows as a top-right toast, not an in-form banner, and close dismisses it', async () => {
    authState.login.mockResolvedValue({ success: false, error: 'Invalid credentials' });
    renderAuth('/login');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Str0ng!pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    const notifications = screen.getByLabelText('Notifications');
    await waitFor(() =>
      expect(within(notifications).getByRole('alert')).toHaveTextContent('Invalid credentials')
    );
    expect(notifications).toHaveClass('fixed', 'right-4', 'top-4');
    expect(screen.getByRole('main')).not.toHaveTextContent('Invalid credentials');
    fireEvent.click(within(notifications).getByRole('button', { name: 'Dismiss notification' }));
    expect(within(notifications).queryByText('Invalid credentials')).not.toBeInTheDocument();
  });

  it('waking-server error stays as a toast with a working Retry button', async () => {
    authState.login
      .mockResolvedValueOnce({ success: false, error: 'Network Error' })
      .mockResolvedValueOnce({ success: false, error: 'Invalid credentials' });
    renderAuth('/login');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'user@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Str0ng!pass' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    const notifications = screen.getByLabelText('Notifications');
    await waitFor(() =>
      expect(within(notifications).getByRole('alert')).toHaveTextContent(/waking up/)
    );
    fireEvent.click(within(notifications).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(authState.login).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(within(notifications).getByRole('alert')).toHaveTextContent('Invalid credentials')
    );
    expect(within(notifications).queryByText(/waking up/)).not.toBeInTheDocument();
  });

  it('error toast auto-dismisses after about 6 seconds', () => {
    vi.useFakeTimers();
    try {
      renderAuth('/login');
      fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
      const notifications = screen.getByLabelText('Notifications');
      expect(within(notifications).getByText('Email is required')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(6000);
      });
      expect(within(notifications).queryByText('Email is required')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
