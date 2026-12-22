import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { safeRedirectPath } from '../../utils/safeRedirect';
import { forgotPassword, resetPassword } from '../../services/api';
import {
  PASSWORD_POLICY_TEXT,
  getMissingPasswordRequirements,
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
  X,
} from 'lucide-react';


const labelClass = 'block text-sm font-semibold text-slate-900 mb-0.5';
const eyeButtonClass =
  'absolute right-1 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-slate-600 transition-colors hover:bg-green-50 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer';
const disabledButtonClass =
  'disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed';
const fieldErrorClass = 'mt-1.5 text-sm text-red-700 font-semibold flex items-center gap-1.5';

const inputClass = (hasError) =>
  `w-full min-h-11 pl-10 pr-12 py-2 border text-base text-slate-900 placeholder:text-slate-500 transition-colors outline-none ${
    hasError
      ? 'border-red-700 bg-red-50/30 focus:border-red-700 focus-visible:ring-2 focus-visible:ring-red-700'
      : 'border-slate-400 bg-white focus:border-green-800 focus-visible:ring-2 focus-visible:ring-green-700'
  }`;

// Stated policy and strength meter, shared by signup
// and password reset so both show the same rules before submission.
const PasswordGuidance = ({ password, idPrefix }) => {
  const missing = getMissingPasswordRequirements(password);
  const strength = getPasswordStrength(password);
  const strengthLabel = getPasswordStrengthLabel(strength);
  const barColor = strength <= 1 ? 'bg-red-500' : strength === 2 ? 'bg-amber-500' : 'bg-green-700';
  const textColor = strength <= 1 ? 'text-red-700' : strength === 2 ? 'text-amber-700' : 'text-green-700';
  return (
    <div className="mt-1">
      <p id={`${idPrefix}-hint`} className="text-[13px] leading-snug text-slate-600">
        {PASSWORD_POLICY_TEXT}
      </p>
      {password && (
        <div className="mt-1.5">
          <div className="flex items-center justify-between mb-0.5">
            <span className="text-[13px] font-semibold text-slate-600">Password strength</span>
            <span className={`text-[13px] font-bold ${textColor}`}>{strengthLabel}</span>
          </div>
          <div
            role="meter"
            aria-label="Password strength"
            aria-valuemin={0}
            aria-valuemax={5}
            aria-valuenow={strength}
            aria-valuetext={`${strengthLabel}, ${strength} of 5`}
            className="w-full bg-slate-200 h-2 overflow-hidden"
          >
            <div
              className={`h-2 transition-all duration-300 motion-reduce:transition-none ${barColor}`}
              style={{ width: `${(strength / 5) * 100}%` }}
            />
          </div>
          <p className="mt-0.5 text-xs leading-snug text-slate-600">
            {missing.length > 0
              ? `To make it stronger, add: ${missing.map((c) => c.label.toLowerCase()).join(', ')}.`
              : 'This meets every requirement. A longer, less predictable password is stronger still.'}
          </p>
        </div>
      )}
    </div>
  );
};

// Notification popups, fixed at the top right corner. Every form-level
// message (error, success, waking server) is shown here instead of a
// banner inside the form, so the card height never jumps.
const TOAST_STYLES = {
  error: { rule: 'border-l-red-700', iconClass: 'text-red-700', Icon: AlertCircle },
  success: { rule: 'border-l-green-700', iconClass: 'text-green-700', Icon: CheckCircle2 },
  info: { rule: 'border-l-amber-600', iconClass: 'text-amber-700', Icon: AlertCircle },
  waking: { rule: 'border-l-amber-600', iconClass: 'text-amber-700', Icon: RefreshCw },
};

const AuthToast = ({ toast, onDismiss }) => {
  const [paused, setPaused] = useState(false);
  const { rule, iconClass, Icon } = TOAST_STYLES[toast.type] || TOAST_STYLES.info;

  useEffect(() => {
    if (toast.persistent || paused) return undefined;
    const timer = setTimeout(() => onDismiss(toast.id), 6000);
    return () => clearTimeout(timer);
  }, [toast.id, toast.persistent, paused, onDismiss]);

  return (
    <div
      role={toast.type === 'error' || toast.type === 'waking' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`auth-toast pointer-events-auto flex items-start gap-2.5 border border-slate-200 border-l-4 ${rule} bg-white p-3 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.35)]`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-slate-800">{toast.text}</p>
        {toast.actionLabel && toast.onAction && (
          <button
            type="button"
            onClick={() => {
              onDismiss(toast.id);
              toast.onAction();
            }}
            className="mt-1.5 inline-flex min-h-11 items-center px-2 text-sm font-semibold text-green-800 underline underline-offset-2 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer"
          >
            {toast.actionLabel}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
};

const AuthToasts = ({ toasts, onDismiss }) => (
  <div
    aria-live="polite"
    aria-label="Notifications"
    className="pointer-events-none fixed right-4 top-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2"
  >
    {toasts.map((toast) => (
      <AuthToast key={toast.id} toast={toast} onDismiss={onDismiss} />
    ))}
  </div>
);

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

  // Signup runs in three steps: 1 details, 2 password, 3 OTP verify.
  const [signupStep, setSignupStep] = useState(1);
  const signupStepHeadingRef = useRef(null);

  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  // Email verification (OTP) state
  const [showOtpView, setShowOtpView] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState(() => {
    return (typeof window !== 'undefined' && sessionStorage.getItem('thermax_verify_email')) || '';
  });
  const [otpCode, setOtpCode] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Resend countdown mirrors the server 60 second cooldown.
  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);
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
  const [forgotErrors, setForgotErrors] = useState({});

  // Toast notifications (top right). Messages that used to be banner
  // divs inside the form all go through notify now.
  const [toasts, setToasts] = useState([]);
  const toastsRef = useRef([]);
  const toastIdRef = useRef(0);

  const dismissToast = useCallback((id) => {
    toastsRef.current = toastsRef.current.filter((toast) => toast.id !== id);
    setToasts(toastsRef.current);
  }, []);

  const notify = useCallback((type, text, options = {}) => {
    if (!text) return null;
    const existing = toastsRef.current.find((toast) => toast.text === text);
    if (existing) return existing.id;
    const id = ++toastIdRef.current;
    toastsRef.current = [...toastsRef.current.slice(-3), { id, type, text, ...options }];
    setToasts(toastsRef.current);
    return id;
  }, []);

  // A sleeping server (cold start) surfaces as a timeout or network
  // error. Name that honestly instead of a raw axios message.
  const describeRequestError = useCallback((message, fallback) => {
    const text = String(message || '');
    if (/network|timeout|timed out|failed to fetch|econnaborted|502|503|504/i.test(text)) {
      return 'We could not reach the server. It may be waking up after a period of inactivity. Please wait a moment and try again.';
    }
    return text || fallback;
  }, []);

  // Errors are popups too. A waking-server error stays until closed or
  // retried, with the Retry button inside the toast.
  const notifyError = useCallback((text, retry, retryLabel) => {
    const waking = /waking up/i.test(text || '');
    const options = {};
    if (retry && (waking || retryLabel)) {
      options.actionLabel = waking ? 'Retry' : retryLabel;
      options.onAction = retry;
    }
    if (waking) options.persistent = true;
    return notify(waking ? 'waking' : 'error', text, options);
  }, [notify]);

  // Field errors stay under their inputs; a blocked submit also shows
  // the first one as a popup so every error is displayed like this.
  const notifyFieldErrors = useCallback((errors) => {
    const first = Object.values(errors).find(Boolean);
    if (first) notify('error', first);
  }, [notify]);

  const {
    login,
    signup,
    verifyEmailOtp,
    resendVerificationOtp,
    error,
    clearError,
    isAuthenticated,
    isSessionRestoring,
    user,
  } = useAuth();

  const from = safeRedirectPath(
    typeof location.state?.from === 'string'
      ? location.state.from
      : location.state?.from?.pathname
  );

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
    setForgotErrors({});
    setFormErrors({});
    clearError?.();
  }, [location.pathname, isSignupRoute, clearError]);

  // Message handed over from another page (for example, sign in to
  // submit a report) shows as a popup, once.
  const shownLocationMessageRef = useRef(null);
  useEffect(() => {
    const message = location.state?.message;
    if (typeof message !== 'string' || !message || activeTab !== 'login') return;
    if (shownLocationMessageRef.current === message) return;
    shownLocationMessageRef.current = message;
    notify('info', message);
  }, [location.state?.message, activeTab, notify]);

  // Errors raised through the auth context show as popups as well.
  // The same text from a submit handler is de-duplicated by notify.
  const shownContextErrorRef = useRef(null);
  useEffect(() => {
    if (!error) {
      shownContextErrorRef.current = null;
      return;
    }
    if (shownContextErrorRef.current === error) return;
    shownContextErrorRef.current = error;
    const text = describeRequestError(error, error);
    if (/verify/i.test(error)) {
      notify('error', text, {
        actionLabel: 'Enter verification code',
        onAction: () => {
          const emailToVerify = loginData.email || signupData.email;
          setVerificationEmail(emailToVerify);
          if (typeof window !== 'undefined' && emailToVerify) {
            sessionStorage.setItem('thermax_verify_email', emailToVerify);
          }
          setShowOtpView(true);
        },
      });
    } else {
      notifyError(text);
    }
  }, [error, loginData.email, signupData.email, notify, notifyError, describeRequestError]);

  // Cold start notice: if sign in takes a while, say the server may be
  // waking up, as a popup that clears when the attempt finishes.
  useEffect(() => {
    if (!isSubmittingLogin) return undefined;
    let toastId = null;
    const timer = setTimeout(() => {
      toastId = notify('waking', 'Contacting the server. This can take a little longer if it is waking up.', {
        persistent: true,
      });
    }, 2500);
    return () => {
      clearTimeout(timer);
      if (toastId) dismissToast(toastId);
    };
  }, [isSubmittingLogin, notify, dismissToast]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setShowOtpView(false);
    setShowForgotView(false);
    setFormErrors({});
    setForgotErrors({});
    clearError?.();
    navigate(tab === 'login' ? '/login' : '/signup', { replace: true });
  };

  // Login handlers
  const handleLoginChange = (e) => {
    const { name, value } = e.target;
    setLoginData(prev => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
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
    return errors;
  };

  const submitLogin = async () => {
    const errors = validateLogin();
    if (Object.keys(errors).length > 0) {
      notifyFieldErrors(errors);
      return;
    }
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
        notify('info', 'Your email is not verified yet. Please enter the 6-digit verification code sent to your email.');
      } else {
        // Never return silently: every failure shows a visible error.
        notifyError(describeRequestError(result.error, 'Sign in failed. Please try again.'), submitLogin, 'Try signing in again');
      }
    } catch (err) {
      notifyError(describeRequestError(err?.message, 'Sign in failed. Please try again.'), submitLogin, 'Try signing in again');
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
    setSignupData(prev => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const signupDetailsErrors = () => {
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
    return errors;
  };

  const signupPasswordErrors = () => {
    const errors = {};
    const passwordError = validatePassword(signupData.password);
    if (passwordError) {
      errors.password = passwordError;
    }
    if (!signupData.confirmPassword) {
      errors.confirmPassword = 'Please confirm your password';
    } else if (signupData.password !== signupData.confirmPassword) {
      errors.confirmPassword = 'Passwords do not match';
    }
    return errors;
  };

  const focusSignupField = (field) => {
    const ids = {
      name: 'signup-name',
      email: 'signup-email',
      password: 'signup-password',
      confirmPassword: 'signup-confirm',
    };
    requestAnimationFrame(() => document.getElementById(ids[field])?.focus());
  };

  const focusSignupStepHeading = () => {
    requestAnimationFrame(() => signupStepHeadingRef.current?.focus());
  };

  // Step 1 Continue: same name and email rules as before, errors near
  // the fields, focus to the first error or to the step 2 heading.
  const handleSignupContinue = (e) => {
    e.preventDefault();
    const errors = signupDetailsErrors();
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) {
      notifyFieldErrors(errors);
      focusSignupField(Object.keys(errors)[0]);
      return;
    }
    setSignupStep(2);
    focusSignupStepHeading();
  };

  const handleSignupBack = () => {
    setFormErrors({});
    setSignupStep(1);
    focusSignupStepHeading();
  };

  const validateSignup = () => {
    const detailErrors = signupDetailsErrors();
    const errors = { ...detailErrors, ...signupPasswordErrors() };
    setFormErrors(errors);
    if (Object.keys(detailErrors).length > 0) {
      setSignupStep(1);
      focusSignupField(Object.keys(detailErrors)[0]);
    } else if (Object.keys(errors).length > 0) {
      focusSignupField(Object.keys(errors)[0]);
    }
    return errors;
  };

  const handleSignupSubmit = async (e) => {
    e?.preventDefault();
    const errors = validateSignup();
    if (Object.keys(errors).length > 0) {
      notifyFieldErrors(errors);
      return;
    }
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
          setResendCooldown(60);
          notify('success', result.message || 'Account created! Enter the 6-digit verification code sent to your email.');
        }
      } else {
        notifyError(describeRequestError(result.error, 'Sign up failed. Please try again.'), () => handleSignupSubmit());
      }
    } catch (err) {
      notifyError(describeRequestError(err?.message, 'Sign up failed. Please try again.'), () => handleSignupSubmit());
    } finally {
      setIsSubmittingSignup(false);
    }
  };

  const handleVerifyOtpSubmit = async (e) => {
    e?.preventDefault();
    const targetEmail = (
      verificationEmail ||
      loginData.email ||
      signupData.email ||
      (typeof window !== 'undefined' && sessionStorage.getItem('thermax_verify_email')) ||
      ''
    ).trim();

    if (!targetEmail) {
      notify('error', 'Please enter your email address to verify.');
      return;
    }
    if (!otpCode || otpCode.trim().length !== 6) {
      notify('error', 'Please enter a valid 6-digit code.');
      return;
    }
    setIsVerifyingOtp(true);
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
      notify('success', 'Email verified successfully! Please enter your password to sign in.');
      navigate('/login', { replace: true });
    } else {
      notifyError(describeRequestError(result.error, 'Invalid or expired OTP code.'), () => handleVerifyOtpSubmit());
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
      notify('error', 'Please enter your email to resend code.');
      return;
    }
    setIsResendingOtp(true);
    const resendingToastId = notify('info', 'Resending verification code...');
    let result;
    try {
      result = await resendVerificationOtp(targetEmail);
    } catch (err) {
      result = { success: false, error: describeRequestError(err?.message, 'Failed to resend code.') };
    }
    setIsResendingOtp(false);
    if (resendingToastId) dismissToast(resendingToastId);
    if (result.success) {
      setResendCooldown(60);
      notify('success', result.message || 'Verification code resent to your email.');
    } else {
      if (result.retryAfterSeconds) setResendCooldown(result.retryAfterSeconds);
      notifyError(describeRequestError(result.error, 'Failed to resend code.'), result.retryAfterSeconds ? undefined : handleResendOtp);
    }
  };

  const handleForgotSubmitEmail = async (e) => {
    e?.preventDefault();
    if (!forgotEmail || !/\S+@\S+\.\S+/.test(forgotEmail)) {
      notify('error', 'Please enter a valid email address.');
      return;
    }
    setIsForgotLoading(true);
    try {
      const res = await forgotPassword(forgotEmail);
      setIsForgotLoading(false);
      setForgotStep(2);
      notify('success', res.message || 'Reset code sent! Check your inbox.');
    } catch (err) {
      setIsForgotLoading(false);
      notifyError(describeRequestError(err?.response?.data?.message || err?.message, 'Failed to send reset code.'), () => handleForgotSubmitEmail());
    }
  };

  const handleForgotSubmitReset = async (e) => {
    e?.preventDefault();
    const errors = {};
    if (!forgotOtp || forgotOtp.trim().length !== 6) {
      errors.otp = 'Please enter the 6-digit code.';
    }
    const passwordError = validatePassword(forgotNewPassword);
    if (passwordError) {
      errors.password = passwordError;
    }
    setForgotErrors(errors);
    if (Object.keys(errors).length > 0) {
      notifyFieldErrors(errors);
      return;
    }
    setIsForgotLoading(true);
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
      notify('success', res.message || 'Password reset successfully. You can now log in with your new password.');
    } catch (err) {
      setIsForgotLoading(false);
      notifyError(describeRequestError(err?.response?.data?.message || err?.message, 'Failed to reset password.'), () => handleForgotSubmitReset());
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

  // While a stored session is being confirmed, or while the redirect
  // for an already signed-in user is pending, show a neutral loading
  // state instead of flashing the login or signup form.
  if (isSessionRestoring || isAuthenticated) {
    return (
      <div className="flex h-screen h-dvh w-full items-center justify-center bg-[#f7f8f2]">
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <Loader2 className="h-5 w-5 animate-spin text-green-700" aria-hidden="true" />
          Checking your session...
        </p>
      </div>
    );
  }

  const viewKey = showOtpView ? 'otp' : showForgotView ? `forgot-${forgotStep}` : activeTab === 'signup' ? `signup-${signupStep}` : activeTab;
  const currentSignupStep = showOtpView ? 3 : signupStep;

  return (
    <div className="relative flex h-screen h-dvh w-full flex-col overflow-hidden bg-[#f7f8f2]">
      {/* Soft pale-green shapes behind the floating card, CSS only,
          in the style of the Preparation Mate auth pages. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-24 h-72 w-72 rounded-full bg-green-100/80" />
        <div className="absolute -right-20 top-1/3 h-80 w-80 rounded-full bg-[#e6efe2]" />
        <div className="absolute bottom-10 left-1/4 h-48 w-48 rounded-full bg-green-50" />
      </div>
      <style>{`
        @keyframes authViewIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes authPanelIn {
          from { opacity: 0; transform: translateX(-14px); }
          to { opacity: 1; transform: translateX(0); }
        }
        @keyframes authToastIn {
          from { opacity: 0; transform: translateX(16px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .auth-toast { animation: authToastIn 0.25s ease both; }
        .auth-view-enter { animation: authViewIn 0.32s ease both; }
        .auth-panel-enter { animation: authPanelIn 0.4s ease both; }
        .auth-panel-enter .auth-feature { animation: authPanelIn 0.4s ease both; }
        .auth-panel-enter .auth-feature:nth-child(2) { animation-delay: 0.07s; }
        .auth-panel-enter .auth-feature:nth-child(3) { animation-delay: 0.14s; }
        @media (max-height: 900px) and (min-width: 1024px) {
          .auth-form-side, .auth-panel-enter { padding: 1.25rem 1.5rem; }
          .auth-nav, .auth-head, .auth-steps { margin-bottom: 0.625rem; }
        }
        @media (max-height: 760px) and (min-width: 1024px) {
          .auth-form-side, .auth-panel-enter { padding: 1rem 1.25rem; }
          .auth-panel-enter .auth-headline { font-size: 1.375rem; }
          .auth-panel-enter .auth-feature { padding-top: 0.25rem; padding-bottom: 0.25rem; }
          .auth-nav, .auth-head, .auth-steps { margin-bottom: 0.5rem; }
        }
        @media (prefers-reduced-motion: reduce) {
          .auth-toast, .auth-view-enter, .auth-panel-enter, .auth-panel-enter .auth-feature {
            animation: none;
          }
        }
      `}</style>
      <AuthToasts toasts={toasts} onDismiss={dismissToast} />
      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-5xl flex-1 items-center px-4 py-3 sm:px-6 lg:py-4">
        {/* Floating card, Preparation Mate style: left panel inside the
            card, form on the right. Form stays first in the document so
            keyboard order reaches it first; the panel has no controls. */}
        <div className="grid max-h-[calc(100dvh-1.5rem)] w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-[0_18px_50px_-20px_rgba(20,83,45,0.35)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:overflow-hidden">
        <main id="main-content" tabIndex={-1} className="auth-form-side order-2 flex min-h-0 w-full flex-col justify-center bg-white p-5 sm:p-6 lg:overflow-y-auto lg:p-6">
          <div className="mx-auto w-full max-w-md">
            {/* Login / Sign up links, close to the form they switch */}
            <nav aria-label="Account" className="auth-nav mb-3">
              <div className="flex border border-slate-400">
                <Link
                  to="/login"
                  aria-current={activeTab === 'login' && !showForgotView && !showOtpView ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); handleTabChange('login'); }}
                  className={`flex min-h-10 flex-1 items-center justify-center px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 ${
                    activeTab === 'login' ? 'bg-green-900 text-white' : 'bg-white text-slate-700 hover:bg-green-50 hover:text-green-900'
                  }`}
                >
                  Login
                </Link>
                <Link
                  to="/signup"
                  aria-current={activeTab === 'signup' && !showForgotView && !showOtpView ? 'page' : undefined}
                  onClick={(e) => { e.preventDefault(); handleTabChange('signup'); }}
                  className={`flex min-h-10 flex-1 items-center justify-center border-l border-slate-400 px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-green-700 ${
                    activeTab === 'signup' ? 'bg-green-900 text-white' : 'bg-white text-slate-700 hover:bg-green-50 hover:text-green-900'
                  }`}
                >
                  Sign up
                </Link>
              </div>
            </nav>

            <div key={viewKey} className="auth-view-enter">
            <div className="auth-head mb-3">
              <h1 className="font-serif text-[clamp(1.375rem,3.2vh,1.625rem)] font-semibold leading-tight text-slate-900">
                {heading}
              </h1>
              <p className="mt-0.5 text-[13px] leading-snug text-slate-700">{subheading}</p>
            </div>

            {activeTab === 'signup' && !showForgotView && (
              <div className="auth-steps mb-3">
                <p className="mb-1 text-[13px] font-semibold text-slate-700">
                  Step {currentSignupStep} of 3
                </p>
                <ol className="flex border border-slate-400" aria-label="Sign up progress">
                  {['Details', 'Password', 'Verify'].map((label, index) => {
                    const step = index + 1;
                    const isCurrent = step === currentSignupStep;
                    const isDone = step < currentSignupStep;
                    return (
                      <li
                        key={label}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`flex min-h-9 flex-1 items-center justify-center gap-1.5 px-2 text-[13px] font-semibold ${
                          index > 0 ? 'border-l border-slate-400' : ''
                        } ${
                          isCurrent
                            ? 'bg-green-900 text-white'
                            : isDone
                              ? 'bg-green-50 text-green-900'
                              : 'bg-white text-slate-600'
                        }`}
                      >
                        {isDone && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                        {label}
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

          {/* OTP Verification Form */}
          {showOtpView ? (
            <div className="space-y-2.5">
              <div>
                <div className="mb-1.5 flex h-8 w-8 items-center justify-center border border-green-800 text-green-800">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600">
                  Code sent to <span className="font-semibold text-slate-800">{verificationEmail || 'your email'}</span>
                </p>
              </div>


              <form onSubmit={handleVerifyOtpSubmit} className="space-y-2.5">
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
                    className="w-full min-h-11 border border-slate-400 bg-white py-2 text-center font-mono text-xl font-bold tracking-[0.4em] text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-green-800 focus-visible:ring-2 focus-visible:ring-green-700"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpCode.length !== 6}
                  aria-busy={isVerifyingOtp}
                  className="w-full min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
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

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-sm">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={isResendingOtp || resendCooldown > 0}
                  className="inline-flex min-h-11 items-center px-2 font-semibold text-green-800 underline-offset-2 transition-colors hover:bg-green-50 hover:text-green-900 gap-1.5 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isResendingOtp ? 'animate-spin' : ''}`} />
                  {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
                </button>

                <button
                  type="button"
                  onClick={() => { setShowOtpView(false); if (activeTab === 'signup') setSignupStep(2); }}
                  className="inline-flex min-h-11 items-center px-2 font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to {activeTab === 'signup' ? 'Sign up' : 'Login'}
                </button>
              </div>
            </div>
          ) : showForgotView ? (
            <div className="space-y-2.5">
              <div>
                <div className="mb-1.5 flex h-8 w-8 items-center justify-center border border-green-800 text-green-800">
                  <KeyRound className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm text-slate-600">
                  {forgotStep === 2 ? `Code sent to ${forgotEmail}.` : 'We will email you a 6-digit recovery code.'}
                </p>
              </div>


              {forgotStep === 1 ? (
                <form onSubmit={handleForgotSubmitEmail} className="space-y-2.5">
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
                    className="w-full min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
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
                <form onSubmit={handleForgotSubmitReset} className="space-y-2.5">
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
                      className="w-full min-h-11 border border-slate-400 bg-white py-2 text-center font-mono text-xl font-bold tracking-[0.4em] text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-green-800 focus-visible:ring-2 focus-visible:ring-green-700"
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
                    className="w-full min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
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

              <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 text-sm">
                {forgotStep === 2 && (
                  <button
                    type="button"
                    onClick={() => { setForgotStep(1); }}
                    className="inline-flex min-h-11 items-center px-2 font-semibold text-green-800 underline-offset-2 transition-colors hover:bg-green-50 hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
                  >
                    Change email
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => { setShowForgotView(false); setForgotStep(1); }}
                  className="inline-flex min-h-11 items-center px-2 font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 gap-1 cursor-pointer ml-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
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
                <form onSubmit={handleLoginSubmit} className="space-y-2.5">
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
                          setShowForgotView(true);
                          setShowOtpView(false);
                        }}
                        className="inline-flex min-h-11 items-center px-2 -mr-2 text-sm font-semibold text-green-800 underline underline-offset-2 transition-colors hover:text-green-900 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700"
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
                    className="w-full min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 cursor-pointer"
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
                </form>
              )}

          {/* Signup Form */}
          {activeTab === 'signup' && (
            <form
              onSubmit={signupStep === 1 ? handleSignupContinue : handleSignupSubmit}
              className="space-y-2.5"
              noValidate
            >
              <h2
                ref={signupStepHeadingRef}
                tabIndex={-1}
                className="text-base font-semibold text-slate-900 outline-none"
              >
                {signupStep === 1 ? 'Your details' : 'Choose a password'}
              </h2>
              {signupStep === 1 ? (
              <div className="space-y-2.5">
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
                      aria-describedby={formErrors.email ? 'signup-email-error' : undefined}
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

              </div>
              ) : (
              <div className="space-y-2.5">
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
              )}

              {signupStep === 1 ? (
                <button
                  type="submit"
                  className="w-full min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 cursor-pointer"
                >
                  Continue
                </button>
              ) : (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={handleSignupBack}
                    disabled={isSubmittingSignup}
                    className={`inline-flex min-h-11 items-center justify-center gap-1 border border-slate-400 bg-white px-4 py-2 font-semibold text-slate-800 transition-colors hover:bg-green-50 hover:text-green-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 cursor-pointer ${disabledButtonClass}`}
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingSignup}
                    aria-busy={isSubmittingSignup}
                    className="flex-1 min-h-11 bg-green-700 px-4 py-2 font-semibold text-white transition-colors hover:bg-green-800 flex items-center justify-center disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2 cursor-pointer"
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
                </div>
              )}
            </form>
          )}
        </>
      )}


            </div>
          </div>
        </main>

        {/* Left side of the card, Preparation Mate style. Every item
            kept: headline, paragraph, and all three features. Compact
            section on top on mobile, full left panel on desktop. */}
        <aside className="auth-panel-enter order-1 flex min-h-0 flex-col justify-center bg-[#eef5ec] p-5 sm:p-6 lg:overflow-y-auto lg:p-6" aria-label="About ThermaX">
          <Link
            to="/"
            aria-label="ThermaX home"
            className="mb-3 flex min-h-10 select-none items-center gap-2.5 self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-700 focus-visible:ring-offset-2"
          >
            <span className="flex h-7 w-7 items-center justify-center bg-green-800" aria-hidden="true">
              <Flame className="h-4 w-4 text-white" />
            </span>
            <span className="text-lg font-bold tracking-tight text-green-900">ThermaX</span>
          </Link>
          <p className="auth-headline mb-2 font-serif text-[clamp(1.5rem,4vh,2rem)] font-semibold leading-[1.1] text-slate-900">
            Know where the heat{' '}
            <span className="text-green-800">hits hardest</span>
          </p>
          <p className="mb-3 max-w-md text-sm leading-snug text-slate-700">
            Citizen reports, satellite temperature and weather data, turned into a map and a briefing officials can act on.
          </p>
          <ul>
            {features.map((feature) => (
              <li
                key={feature.title}
                className="auth-feature flex items-start gap-2.5 py-1.5"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-green-800" aria-hidden="true">
                  <feature.icon className="h-4 w-4 text-white" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-slate-900">{feature.title}</span>
                  <span className="block text-sm leading-snug text-slate-700">{feature.description}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
        </div>
      </div>

    </div>
  );
};

export default AuthPage;
