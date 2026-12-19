import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { forgotPassword, resetPassword } from '../../services/api';
import {
  PASSWORD_POLICY_TEXT,
  getMissingPasswordRequirements,
  getPasswordChecks,
  getPasswordStrength,
  getPasswordStrengthLabel,
  validatePassword,
} from './passwordPolicy';
import {
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  Activity,
  Zap,
  Leaf,
  Mail,
  Lock,
  User,
  Flame,
  CheckCircle2,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  Check,
} from 'lucide-react';


const labelClass = 'block text-sm font-semibold text-slate-700 mb-1.5';
const eyeButtonClass =
  'absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer';
const disabledButtonClass =
  'disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed';
const fieldErrorClass = 'mt-1.5 text-sm text-red-700 font-semibold flex items-center gap-1.5';

const inputClass = (hasError) =>
  `w-full min-h-11 pl-10 pr-12 py-2.5 rounded-lg border text-base font-medium transition-colors outline-none ${
    hasError
      ? 'border-red-300 bg-red-50/30 focus:border-red-500 focus-visible:ring-4 focus-visible:ring-red-500/10'
      : 'border-slate-300 focus:border-green-700 focus-visible:ring-4 focus-visible:ring-green-700/10 bg-white focus:bg-white'
  }`;

// Stated policy, live checklist and strength meter, shared by signup
// and password reset so both show the same rules before submission.
const PasswordGuidance = ({ password, idPrefix }) => {
  const checks = getPasswordChecks(password);
  const missing = getMissingPasswordRequirements(password);
  const strength = getPasswordStrength(password);
  const strengthLabel = getPasswordStrengthLabel(strength);
  const barColor = strength <= 1 ? 'bg-red-500' : strength === 2 ? 'bg-amber-500' : 'bg-green-700';
  const textColor = strength <= 1 ? 'text-red-700' : strength === 2 ? 'text-amber-700' : 'text-green-700';
  return (
    <div className="mt-2">
      <p id={`${idPrefix}-hint`} className="text-sm text-slate-600">
        {PASSWORD_POLICY_TEXT}
      </p>
      <ul className="mt-2 space-y-1" aria-label="Password requirements">
        {checks.map((check) => (
          <li
            key={check.id}
            className={`flex items-center gap-2 text-sm ${check.met ? 'text-green-700' : 'text-slate-600'}`}
          >
            {check.met ? (
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <span className="h-4 w-4 shrink-0 rounded-full border border-slate-400" aria-hidden="true" />
            )}
            <span>
              {check.label}
              <span className="sr-only">{check.met ? ' (met)' : ' (not met yet)'}</span>
            </span>
          </li>
        ))}
      </ul>
      {password && (
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-semibold text-slate-600">Password strength</span>
            <span className={`text-sm font-bold ${textColor}`}>{strengthLabel}</span>
          </div>
          <div
            role="meter"
            aria-label="Password strength"
            aria-valuemin={0}
            aria-valuemax={5}
            aria-valuenow={strength}
            aria-valuetext={`${strengthLabel}, ${strength} of 5`}
            className="w-full bg-slate-200 rounded-full h-2 overflow-hidden"
          >
            <div
              className={`h-2 rounded-full transition-all duration-300 ${barColor}`}
              style={{ width: `${(strength / 5) * 100}%` }}
            />
          </div>
          <p className="mt-1.5 text-sm text-slate-600">
            {missing.length > 0
              ? `To make it stronger, add: ${missing.map((c) => c.label.toLowerCase()).join(', ')}.`
              : 'This meets every requirement. A longer, less predictable password is stronger still.'}
          </p>
        </div>
      )}
    </div>
  );
};

const AuthPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const isSignupRoute = location.pathname === '/signup';

  const [activeTab, setActiveTab] = useState(isSignupRoute ? 'signup' : 'login');

  // Form states
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [signupData, setSignupData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formErrors, setFormErrors] = useState({});
  const [loginError, setLoginError] = useState(null);

  // Email verification (OTP) state
  const [showOtpView, setShowOtpView] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState(() => {
    return (typeof window !== 'undefined' && sessionStorage.getItem('thermax_verify_email')) || '';
  });
  const [otpCode, setOtpCode] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [otpNotice, setOtpNotice] = useState(null);
  const [loginSuccessNotice, setLoginSuccessNotice] = useState(null);
  const [isSubmittingLogin, setIsSubmittingLogin] = useState(false);
  const [isSubmittingSignup, setIsSubmittingSignup] = useState(false);

  // Forgot password state
  const [showForgotView, setShowForgotView] = useState(false);
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [isForgotLoading, setIsForgotLoading] = useState(false);
  const [forgotNotice, setForgotNotice] = useState(null);
  const [forgotErrors, setForgotErrors] = useState({});

  const {
    login,
    signup,
    verifyEmailOtp,
    resendVerificationOtp,
    error,
    clearError,
    isAuthenticated,
    user,
  } = useAuth();

  const from = typeof location.state?.from === 'string'
    ? location.state.from
    : location.state?.from?.pathname || '/dashboard';

  // If already authenticated, redirect to destination or dashboard
  useEffect(() => {
    if (isAuthenticated) {
      const userRole = String(user?.role || '').toUpperCase();
      if (userRole === 'ADMIN') {
        navigate('/admin', { replace: true });
      } else {
        const dest = from && from !== '/login' && from !== '/signup' ? from : '/dashboard';
        navigate(dest, { replace: true });
      }
    }
  }, [isAuthenticated, user?.role, navigate, from]);

  // Sync tab with route. Only reset when the path actually changes:
  // depending on `error` here wiped a fresh sign-in failure banner as
  // soon as it appeared, returning silently to the login form.
  const lastPathRef = useRef(location.pathname);
  useEffect(() => {
    if (lastPathRef.current === location.pathname) return;
    lastPathRef.current = location.pathname;
    setActiveTab(isSignupRoute ? 'signup' : 'login');
    setShowOtpView(false);
    setShowForgotView(false);
    setOtpNotice(null);
    setForgotNotice(null);
    setForgotErrors({});
    setFormErrors({});
    setLoginError(null);
    clearError?.();
  }, [location.pathname, isSignupRoute, clearError]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setShowOtpView(false);
    setShowForgotView(false);
    setOtpNotice(null);
    setForgotNotice(null);
    setLoginSuccessNotice(null);
    setLoginError(null);
    setFormErrors({});
    setForgotErrors({});
    clearError?.();
    navigate(tab === 'login' ? '/login' : '/signup', { replace: true });
  };

  // A sleeping server (cold start) surfaces as a timeout or network
  // error. Name that honestly instead of a raw axios message.
  const describeRequestError = (message, fallback) => {
    const text = String(message || '');
    if (/network|timeout|timed out|failed to fetch|econnaborted|502|503|504/i.test(text)) {
      return 'We could not reach the server. It may be waking up after a period of inactivity. Please wait a moment and try again.';
    }
    return text || fallback;
  };

  // Login handlers
  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginData(prev => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
    }
    if (loginSuccessNotice) {
      setLoginSuccessNotice(null);
    }
    if (loginError) {
      setLoginError(null);
    }
  };

  const validateLogin = () => {
    const errors = {};
    if (!loginData.email) {
      errors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(loginData.email)) {
      errors.email = 'Please enter a valid email';
    }
    if (!loginData.password) {
      errors.password = 'Password is required';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitLogin = async () => {
    if (!validateLogin()) return;
    setLoginSuccessNotice(null);
    setLoginError(null);
    clearError?.();
    setIsSubmittingLogin(true);
    try {
      const result = await login(loginData);
      if (result.success) {
        if (location.state?.from) {
          navigate(from, { replace: true });
        } else {
          const userRole = String(result.user?.role || '').toUpperCase();
          if (userRole === 'ADMIN') {
            navigate('/admin');
          } else {
            navigate('/dashboard');
          }
        }
      } else if (result.code === 'EMAIL_NOT_VERIFIED' || /verify/i.test(result.error || '')) {
        const emailToVerify = loginData.email.trim();
        setVerificationEmail(emailToVerify);
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('thermax_verify_email', emailToVerify);
        }
        setShowOtpView(true);
        setOtpNotice({
          type: 'info',
          text: 'Your email is not verified yet. Please enter the 6-digit verification code sent to your email.',
        });
      } else {
        // Never return silently: every failure shows a visible error.
        setLoginError(describeRequestError(result.error, 'Sign in failed. Please try again.'));
      }
    } catch (err) {
      setLoginError(describeRequestError(err?.message, 'Sign in failed. Please try again.'));
    } finally {
      setIsSubmittingLogin(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    await submitLogin();
  };

  // Signup handlers
  const handleSignupChange = (e) => {
    const { name, value } = e.target;
    if (loginError) setLoginError(null);
    setSignupData(prev => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateSignup = () => {
    const errors = {};
    if (!signupData.name) {
      errors.name = 'Name is required';
    } else if (signupData.name.length < 2) {
      errors.name = 'Name must be at least 2 characters';
    }
    if (!signupData.email) {
      errors.email = 'Email is required';
    } else if (!/\S+@\S+\.\S+/.test(signupData.email)) {
      errors.email = 'Please enter a valid email';
    }
    const passwordError = validatePassword(signupData.password);
    if (passwordError) {
      errors.password = passwordError;
    }
    if (!signupData.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password';
    } else if (signupData.password !== signupData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSignupSubmit = async (e) => {
    e.preventDefault();
    if (!validateSignup()) return;
    const { confirmPassword: _confirmPassword, ...data } = signupData;
    setIsSubmittingSignup(true);
    try {
      const result = await signup(data);
      if (result.success) {
        if (result.isEmailVerified) {
          navigate('/dashboard');
        } else {
          const emailToVerify = data.email.trim();
          setVerificationEmail(emailToVerify);
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('thermax_verify_email', emailToVerify);
          }
          setShowOtpView(true);
          setOtpNotice({
            type: 'success',
            text: result.message || 'Account created! Enter the 6-digit verification code sent to your email.',
          });
        }
      } else {
        setLoginError(describeRequestError(result.error, 'Sign up failed. Please try again.'));
      }
    } catch (err) {
      setLoginError(describeRequestError(err?.message, 'Sign up failed. Please try again.'));
    } finally {
      setIsSubmittingSignup(false);
    }
  };

  const handleVerifyOtpSubmit = async (e) => {
    e.preventDefault();
    const targetEmail = (
      verificationEmail ||
      loginData.email ||
      signupData.email ||
      (typeof window !== 'undefined' && sessionStorage.getItem('thermax_verify_email')) ||
      ''
    ).trim();

    if (!targetEmail) {
      setOtpNotice({ type: 'error', text: 'Please enter your email address to verify.' });
      return;
    }
    if (!otpCode || otpCode.trim().length !== 6) {
      setOtpNotice({ type: 'error', text: 'Please enter a valid 6-digit code.' });
      return;
    }
    setIsVerifyingOtp(true);
    setOtpNotice(null);
    let result;
    try {
      result = await verifyEmailOtp(targetEmail, otpCode.trim());
    } catch (err) {
      result = { success: false, error: describeRequestError(err?.message, 'Verification failed. Please try again.') };
    }
    setIsVerifyingOtp(false);
    if (result.success) {
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('thermax_verify_email');
      }
      setOtpCode('');
      setShowOtpView(false);
      setActiveTab('login');
      setLoginData({ email: targetEmail, password: '' });
      setLoginSuccessNotice('Email verified successfully! Please enter your password to sign in.');
      navigate('/login', { replace: true });
    } else {
      setOtpNotice({ type: 'error', text: describeRequestError(result.error, 'Invalid or expired OTP code.') });
    }
  };

  const handleResendOtp = async () => {
    const targetEmail = (
      verificationEmail ||
      loginData.email ||
      signupData.email ||
      (typeof window !== 'undefined' && sessionStorage.getItem('thermax_verify_email')) ||
      ''
    ).trim();

    if (!targetEmail) {
      setOtpNotice({ type: 'error', text: 'Please enter your email to resend code.' });
      return;
    }
    setIsResendingOtp(true);
    setOtpNotice({ type: 'info', text: 'Resending verification code...' });
    let result;
    try {
      result = await resendVerificationOtp(targetEmail);
    } catch (err) {
      result = { success: false, error: describeRequestError(err?.message, 'Failed to resend code.') };
    }
    setIsResendingOtp(false);
    if (result.success) {
      setOtpNotice({ type: 'success', text: result.message || 'Verification code resent to your email.' });
    } else {
      setOtpNotice({ type: 'error', text: result.error || 'Failed to resend code.' });
    }
  };

  const handleForgotSubmitEmail = async (e) => {
    e.preventDefault();
    if (!forgotEmail || !/\S+@\S+\.\S+/.test(forgotEmail)) {
      setForgotNotice({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    setIsForgotLoading(true);
    setForgotNotice(null);
    try {
      const res = await forgotPassword(forgotEmail);
      setIsForgotLoading(false);
      setForgotStep(2);
      setForgotNotice({
        type: 'success',
        text: res.message || 'Reset code sent! Check your inbox.',
      });
    } catch (err) {
      setIsForgotLoading(false);
      setForgotNotice({
        type: 'error',
        text: describeRequestError(err?.response?.data?.message || err?.message, 'Failed to send reset code.'),
      });
    }
  };

  const handleForgotSubmitReset = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!forgotOtp || forgotOtp.trim().length !== 6) {
      errors.otp = 'Please enter the 6-digit code.';
    }
    const passwordError = validatePassword(forgotNewPassword);
    if (passwordError) {
      errors.password = passwordError;
    }
    setForgotErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setIsForgotLoading(true);
    setForgotNotice(null);
    try {
      const res = await resetPassword(forgotEmail, forgotOtp.trim(), forgotNewPassword);
      setIsForgotLoading(false);
      setShowForgotView(false);
      setForgotStep(1);
      setForgotOtp('');
      setForgotNewPassword('');
      setForgotErrors({});
      setActiveTab('login');
      setLoginData({ email: forgotEmail, password: '' });
      // Visible confirmation on the login view it returns to.
      setLoginSuccessNotice(res.message || 'Password reset successfully. You can now log in with your new password.');
    } catch (err) {
      setIsForgotLoading(false);
      setForgotNotice({
        type: 'error',
        text: describeRequestError(
          err?.response?.data?.message || err?.message,
          'Failed to reset password.'
        ),
      });
    }
  };


  // Feature cards data
  const features = [
    {
      icon: Activity,
      title: 'Heat Map',
      description: 'Reports and hotspots across Pakistan'
    },
    {
      icon: Zap,
      title: 'Checked Before It Counts',
      description: 'Checked against weather, satellite temperature, location and photo presence'
    },
    {
      icon: Leaf,
      title: 'Cooler Neighbourhoods',
      description: 'Hotspots show where shade and water are needed most'
    }
  ];

  const heading = showOtpView
    ? 'Verify your email'
    : showForgotView
      ? forgotStep === 1
        ? 'Reset your password'
        : 'Enter reset code'
      : activeTab === 'login'
        ? 'Welcome back'
        : 'Create your account';
  const subheading = showOtpView
    ? 'Enter the 6-digit code sent to your email'
    : showForgotView
      ? forgotStep === 1
        ? 'Enter your account email to receive a 6-digit recovery code'
        : 'Enter the code and choose a new password'
      : activeTab === 'login'
        ? 'Sign in to report heat and view hotspots'
        : 'Create an account to report heat in your neighbourhood';

  return (
    <div className="min-h-dvh w-full flex flex-col lg:flex-row bg-white">
      {/* Left side: flat, static brand panel */}
      <div className="hidden lg:flex lg:w-1/2 xl:w-[55%] bg-slate-900">
        <div className="flex flex-col justify-between gap-10 p-12 xl:p-16 w-full">
          <Link
            to="/"
            aria-label="ThermaX home"
            className="flex items-center gap-3 self-start rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <span className="w-12 h-12 bg-green-700 rounded-xl flex items-center justify-center">
              <Flame className="w-7 h-7 text-white" aria-hidden="true" />
            </span>
            <span className="text-2xl font-bold text-white tracking-tight">ThermaX</span>
          </Link>

          <div className="max-w-md">
            <p className="text-4xl xl:text-5xl font-bold text-white leading-tight mb-6">
              Know where the heat{' '}
              <span className="text-green-400">hits hardest</span>
            </p>
            <p className="text-slate-300 text-lg leading-relaxed">
              Citizen reports, satellite temperature and weather data, turned into a map and a briefing officials can act on.
            </p>
          </div>

          <ul className="grid grid-cols-1 gap-4 max-w-sm">
            {features.map((feature) => (
              <li
                key={feature.title}
                className="flex items-center gap-4 p-4 rounded-xl bg-slate-800 border border-slate-700"
              >
                <span className="w-12 h-12 shrink-0 rounded-lg bg-slate-700 flex items-center justify-center">
                  <feature.icon className="w-6 h-6 text-green-400" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-white font-semibold text-sm">{feature.title}</span>
                  <span className="block text-slate-300 text-sm">{feature.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Right side: authentication form */}
      <div className="w-full lg:w-1/2 xl:w-[45%] bg-white flex flex-col">
        <div className="lg:hidden flex items-center justify-center p-4 border-b border-slate-200">
          <Link
            to="/"
            aria-label="ThermaX home"
            className="flex min-h-11 items-center gap-3 rounded-lg px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <span className="w-10 h-10 bg-green-700 rounded-lg flex items-center justify-center">
              <Flame className="w-5 h-5 text-white" aria-hidden="true" />
            </span>
            <span className="text-xl font-bold text-slate-900 tracking-tight">ThermaX</span>
          </Link>
        </div>

        <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col justify-center px-6 py-8 sm:px-10">
          <div className="w-full max-w-md mx-auto">
            {/* Login / Sign Up links, close to the form they switch */}
            <nav aria-label="Account" className="flex justify-center mb-6">
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                <Link
                  to="/login"
                  aria-current={activeTab === 'login' && !showForgotView && !showOtpView ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); handleTabChange('login'); }}
                  className={`flex min-h-11 items-center px-8 rounded-lg text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${
                    activeTab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  aria-current={activeTab === 'signup' && !showForgotView && !showOtpView ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); handleTabChange('signup'); }}
                  className={`flex min-h-11 items-center px-8 rounded-lg text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 ${
                    activeTab === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-800'
                  }`}
                >
                  Sign Up
                </Link>
              </div>
            </nav>

            <div className="text-center mb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-1 tracking-tight">
                {heading}
              </h1>
              <p className="text-slate-600 text-sm font-medium">{subheading}</p>
            </div>

            {typeof location.state?.message === 'string' &&
              location.state.message &&
              !showOtpView &&
              !showForgotView &&
              activeTab === 'login' && (
                <div role="status" className="mb-4 bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-amber-700 shrink-0" aria-hidden="true" />
                  <p className="text-sm font-semibold text-amber-800">
                    {location.state.message}
                  </p>
                </div>
              )}

            {loginSuccessNotice && !showOtpView && !showForgotView && activeTab === 'login' && (
              <div role="status" className="mb-4 bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-700 shrink-0" aria-hidden="true" />
                <p className="text-sm font-semibold text-green-800">{loginSuccessNotice}</p>
              </div>
            )}

            {loginError && !showOtpView && !showForgotView && (
              <div role="alert" className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-red-700 shrink-0" aria-hidden="true" />
                  <p className="text-sm font-semibold text-red-800">{loginError}</p>
                </div>
                {activeTab === 'login' && (
                  <button
                    type="button"
                    onClick={submitLogin}
                    disabled={isSubmittingLogin}
                    className={`mt-2 ml-8 inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold text-green-700 underline hover:text-green-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer ${disabledButtonClass}`}
                  >
                    Try signing in again
                  </button>
                )}
              </div>
            )}

            {error && !loginError && !showOtpView && !showForgotView && (
              <div role="alert" className="mb-4 bg-red-50 border border-red-200 rounded-xl p-3 flex flex-col gap-2">
                <div className="flex items-center gap-3">
                  <AlertCircle className="h-5 w-5 text-red-700 shrink-0" aria-hidden="true" />
                  <p className="text-sm font-semibold text-red-800">{error}</p>
                </div>
                {/verify/i.test(error) && (
                  <button
                    type="button"
                    onClick={() => {
                      const emailToVerify = loginData.email || signupData.email;
                      setVerificationEmail(emailToVerify);
                      if (typeof window !== 'undefined' && emailToVerify) {
                        sessionStorage.setItem('thermax_verify_email', emailToVerify);
                      }
                      setShowOtpView(true);
                    }}
                    className="self-start ml-8 inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-bold text-green-700 hover:text-green-800 underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                  >
                    Enter verification code
                  </button>
                )}
              </div>
            )}

          {/* OTP Verification Form */}
          {showOtpView ? (
            <div className="space-y-4">
              <div className="text-center pb-1">
                <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-green-50 text-green-700 flex items-center justify-center border border-green-100 shadow-sm">
                  <KeyRound className="w-6 h-6" />
                </div>
                <p className="text-sm text-slate-600">
                  Code sent to <span className="font-semibold text-slate-800">{verificationEmail || 'your email'}</span>
                </p>
              </div>

              {otpNotice && (
                <div
                  role={otpNotice.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
                  otpNotice.type === 'error'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : otpNotice.type === 'success'
                    ? 'bg-green-50 text-green-800 border-green-200'
                    : 'bg-slate-50 text-slate-800 border-slate-300'
                }`}>
                  {otpNotice.type === 'error' ? (
                    <AlertCircle className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0" aria-hidden="true" />
                  )}
                  <span>{otpNotice.text}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtpSubmit} className="space-y-3">
                {!verificationEmail && (
                  <div>
                    <label htmlFor="otp-email-input" className={labelClass}>
                      Email Address
                    </label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                      <input
                        id="otp-email-input"
                        type="email"
                        value={loginData.email || signupData.email || ''}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          setVerificationEmail(val);
                          if (typeof window !== 'undefined') {
                            sessionStorage.setItem('thermax_verify_email', val);
                          }
                        }}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className={inputClass(false)}
                        required
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="otp-input" className={labelClass}>
                    6-Digit Verification Code
                  </label>
                  <input
                    id="otp-input"
                    type="text"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    autoFocus
                    className="w-full min-h-11 text-center tracking-[0.4em] text-2xl font-mono py-2.5 rounded-lg border border-slate-300 focus:border-green-700 focus-visible:ring-4 focus-visible:ring-green-700/10 bg-white outline-none font-bold"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpCode.length !== 6}
                  aria-busy={isVerifyingOtp}
                  className="w-full min-h-11 bg-green-700 hover:bg-green-800 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-700/30"
                >
                  {isVerifyingOtp ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying...
                    </span>
                  ) : (
                    'Verify and continue to Login'
                  )}
                </button>
              </form>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResendingOtp}
                  className="inline-flex min-h-11 items-center px-2 rounded-lg text-green-700 hover:text-green-800 font-semibold gap-1.5 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResendingOtp ? 'animate-spin' : ''}`} />
                  Resend code
                </button>

                <button
                  type="button"
                  onClick={() => setShowOtpView(false)}
                  className="inline-flex min-h-11 items-center px-2 rounded-lg text-slate-600 hover:text-slate-800 font-semibold gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to {activeTab === 'signup' ? 'Sign Up' : 'Login'}
                </button>
              </div>
            </div>
          ) : showForgotView ? (
            <div className="space-y-4">
              <div className="text-center pb-1">
                <div className="w-12 h-12 mx-auto mb-2 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100 shadow-sm">
                  <KeyRound className="w-6 h-6" />
                </div>
                <p className="text-sm text-slate-600">
                  {forgotStep === 2 ? `Code sent to ${forgotEmail}.` : 'We will email you a 6-digit recovery code.'}
                </p>
              </div>

              {forgotNotice && (
                <div
                  role={forgotNotice.type === 'error' ? 'alert' : 'status'}
                  className={`p-3 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
                    forgotNotice.type === 'error'
                      ? 'bg-red-50 text-red-800 border-red-200'
                      : forgotNotice.type === 'success'
                      ? 'bg-green-50 text-green-800 border-green-200'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  {forgotNotice.type === 'error' ? (
                    <AlertCircle className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-green-700 shrink-0" aria-hidden="true" />
                  )}
                  <span>{forgotNotice.text}</span>
                </div>
              )}

              {forgotStep === 1 ? (
                <form onSubmit={handleForgotSubmitEmail} className="space-y-3">
                  <div>
                    <label htmlFor="forgot-email" className={labelClass}>
                      Email address
                    </label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                      <input
                        id="forgot-email"
                        type="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        required
                        className={inputClass(false)}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isForgotLoading || !forgotEmail}
                    aria-busy={isForgotLoading}
                    className="w-full min-h-11 bg-green-700 hover:bg-green-800 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-700/30"
                  >
                    {isForgotLoading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending code...
                      </span>
                    ) : (
                      'Send Recovery Code'
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleForgotSubmitReset} className="space-y-3">
                  <div>
                    <label htmlFor="forgot-otp" className={labelClass}>
                      6-Digit Code
                    </label>
                    <input
                      id="forgot-otp"
                      type="text"
                      maxLength={6}
                      value={forgotOtp}
                      onChange={(e) => { setForgotOtp(e.target.value.replace(/\D/g, '')); if (forgotErrors.otp) setForgotErrors((prev) => ({ ...prev, otp: '' })); }}
                      placeholder="123456"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      aria-invalid={!!forgotErrors.otp}
                      aria-describedby={forgotErrors.otp ? 'forgot-otp-error' : undefined}
                      className="w-full min-h-11 text-center tracking-[0.4em] text-2xl font-mono py-2.5 rounded-lg border border-slate-300 focus:border-green-700 focus-visible:ring-4 focus-visible:ring-green-700/10 bg-white outline-none font-bold"
                    />
                    {forgotErrors.otp && (
                      <p id="forgot-otp-error" className={fieldErrorClass} role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {forgotErrors.otp}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="forgot-new-password" className={labelClass}>
                      New password
                    </label>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                      <input
                        id="forgot-new-password"
                        type={showForgotNewPassword ? 'text' : 'password'}
                        value={forgotNewPassword}
                        onChange={(e) => { setForgotNewPassword(e.target.value); if (forgotErrors.password) setForgotErrors((prev) => ({ ...prev, password: '' })); }}
                        placeholder="Enter a new password"
                        autoComplete="new-password"
                        aria-invalid={!!forgotErrors.password}
                        aria-describedby={forgotErrors.password ? 'forgot-new-password-hint forgot-new-password-error' : 'forgot-new-password-hint'}
                        required
                        className={inputClass(!!forgotErrors.password)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowForgotNewPassword(!showForgotNewPassword)}
                        aria-pressed={showForgotNewPassword}
                        aria-label={showForgotNewPassword ? 'Hide new password' : 'Show new password'}
                        className={eyeButtonClass}
                      >
                        {showForgotNewPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                      </button>
                    </div>
                    <PasswordGuidance password={forgotNewPassword} idPrefix="forgot-new-password" />
                    {forgotErrors.password && (
                      <p id="forgot-new-password-error" className={fieldErrorClass} role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {forgotErrors.password}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={isForgotLoading || forgotOtp.length !== 6 || validatePassword(forgotNewPassword) !== ''}
                    aria-busy={isForgotLoading}
                    className="w-full min-h-11 bg-green-700 hover:bg-green-800 text-white font-bold py-3 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-700/30"
                  >
                    {isForgotLoading ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Resetting password...
                      </span>
                    ) : (
                      'Save New Password'
                    )}
                  </button>
                </form>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-sm">
                {forgotStep === 2 && (
                  <button
                    type="button"
                    onClick={() => { setForgotStep(1); setForgotNotice(null); }}
                    className="inline-flex min-h-11 items-center px-2 rounded-lg text-green-700 hover:text-green-800 font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                  >
                    Change email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setShowForgotView(false); setForgotStep(1); setForgotNotice(null); }}
                  className="inline-flex min-h-11 items-center px-2 rounded-lg text-slate-600 hover:text-slate-800 font-semibold gap-1 cursor-pointer ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Login
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Login Form */}
              {activeTab === 'login' && (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {/* Email Field */}
                  <div>
                    <label htmlFor="login-email" className={labelClass}>
                      Email address
                    </label>
                    <div className="relative group">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                      <input
                        id="login-email"
                        type="email"
                        name="email"
                        value={loginData.email}
                        onChange={handleLoginChange}
                        placeholder="you@example.com"
                        autoComplete="email"
                        aria-invalid={!!formErrors.email}
                      aria-describedby={formErrors.email ? 'signup-email-error' : undefined}
                        aria-describedby={formErrors.email ? 'login-email-error' : undefined}
                        className={inputClass(!!formErrors.email)}
                      />
                    </div>
                    {formErrors.email && (
                      <p id="login-email-error" className={fieldErrorClass} role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {formErrors.email}
                      </p>
                    )}
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="login-password" className={labelClass}>
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(loginData.email || '');
                          setForgotStep(1);
                          setForgotNotice(null);
                          setShowForgotView(true);
                          setShowOtpView(false);
                        }}
                        className="inline-flex min-h-11 items-center px-2 -mr-2 rounded-lg text-sm font-bold text-green-700 hover:text-green-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative group">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        name="password"
                        value={loginData.password}
                        onChange={handleLoginChange}
                        placeholder="Enter your password"
                        autoComplete="current-password"
                        aria-invalid={!!formErrors.password}
                        aria-describedby={formErrors.password ? 'login-password-error' : undefined}
                        className={inputClass(!!formErrors.password)}
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword(!showLoginPassword)}
                        aria-pressed={showLoginPassword}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className={eyeButtonClass}
                      >
                        {showLoginPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                      </button>
                    </div>
                    {formErrors.password && (
                      <p id="login-password-error" className={fieldErrorClass} role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {formErrors.password}
                      </p>
                    )}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmittingLogin}
                    aria-busy={isSubmittingLogin}
                    className="w-full min-h-11 bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-700/30 cursor-pointer"
                  >
                    {isSubmittingLogin ? (
                      <span className="flex items-center gap-2">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Signing in...
                      </span>
                    ) : (
                      'Sign In'
                    )}
                  </button>
                  {isSubmittingLogin && (
                    <p role="status" className="text-sm text-slate-600 text-center">
                      Contacting the server. This can take a little longer if it is waking up.
                    </p>
                  )}
                </form>
              )}

          {/* Signup Form */}
          {activeTab === 'signup' && (
            <form onSubmit={handleSignupSubmit} className="space-y-4">
              <div className="space-y-4">
                {/* Name Field */}
                <div>
                  <label htmlFor="signup-name" className={labelClass}>
                    Full name
                  </label>
                  <div className="relative group">
                    <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                    <input
                      id="signup-name"
                      type="text"
                      name="name"
                      value={signupData.name}
                      onChange={handleSignupChange}
                      placeholder="John Doe"
                      autoComplete="name"
                      aria-invalid={!!formErrors.name}
                      aria-describedby={formErrors.name ? 'signup-name-error' : undefined}
                      className={inputClass(!!formErrors.name)}
                    />
                  </div>
                  {formErrors.name && (
                    <p id="signup-name-error" className={fieldErrorClass} role="alert">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {formErrors.name}
                    </p>
                  )}
                </div>

                {/* Email Field */}
                <div>
                  <label htmlFor="signup-email" className={labelClass}>
                    Email address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                    <input
                      id="signup-email"
                      type="email"
                      name="email"
                      value={signupData.email}
                      onChange={handleSignupChange}
                      placeholder="you@example.com"
                      autoComplete="email"
                      aria-invalid={!!formErrors.email}
                      className={inputClass(!!formErrors.email)}
                    />
                  </div>
                  {formErrors.email && (
                    <p id="signup-email-error" className={fieldErrorClass} role="alert">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {formErrors.email}
                    </p>
                  )}
                </div>

                {/* Password Field */}
                <div>
                  <label htmlFor="signup-password" className={labelClass}>
                    Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                    <input
                      id="signup-password"
                      type={showSignupPassword ? 'text' : 'password'}
                      name="password"
                      value={signupData.password}
                      onChange={handleSignupChange}
                      placeholder="Create a password"
                      autoComplete="new-password"
                      aria-invalid={!!formErrors.password}
                      aria-describedby={formErrors.password ? 'signup-password-hint signup-password-error' : 'signup-password-hint'}
                      className={inputClass(!!formErrors.password)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword(!showSignupPassword)}
                      aria-pressed={showSignupPassword}
                      aria-label={showSignupPassword ? 'Hide password' : 'Show password'}
                      className={eyeButtonClass}
                    >
                      {showSignupPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                    </button>
                  </div>
                  <PasswordGuidance password={signupData.password} idPrefix="signup-password" />
                  {formErrors.password && (
                    <p id="signup-password-error" className={fieldErrorClass} role="alert">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {formErrors.password}
                    </p>
                  )}
                </div>

                {/* Confirm Password Field */}
                <div>
                  <label htmlFor="signup-confirm" className={labelClass}>
                    Confirm password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-green-700 transition-colors" />
                    <input
                      id="signup-confirm"
                      type={showConfirmPassword ? 'text' : 'password'}
                      name="confirmPassword"
                      value={signupData.confirmPassword}
                      onChange={handleSignupChange}
                      placeholder="Confirm your password"
                      autoComplete="new-password"
                      aria-invalid={!!formErrors.confirmPassword}
                      aria-describedby={formErrors.confirmPassword ? 'signup-confirm-error' : undefined}
                      className={inputClass(!!formErrors.confirmPassword)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-pressed={showConfirmPassword}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className={eyeButtonClass}
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" aria-hidden="true" /> : <Eye className="w-5 h-5" aria-hidden="true" />}
                    </button>
                  </div>
                  {formErrors.confirmPassword && (
                    <p id="signup-confirm-error" className={fieldErrorClass} role="alert">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {formErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmittingSignup}
                aria-busy={isSubmittingSignup}
                className="w-full min-h-11 bg-green-700 hover:bg-green-800 text-white font-bold py-3.5 px-4 rounded-lg flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-green-700/30 cursor-pointer"
              >
                {isSubmittingSignup ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Creating account...
                  </span>
                ) : (
                  'Create Account'
                )}
              </button>
            </form>
          )}
        </>
      )}


          </div>
        </main>
      </div>
    </div>
  );
};

export default AuthPage;
