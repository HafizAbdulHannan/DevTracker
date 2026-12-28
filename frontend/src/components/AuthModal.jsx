import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import {
  buildOAuthStartUrl,
  fetchOAuthProviders,
  loginUser,
  requestPasswordResetEmail,
  resetPasswordWithCode,
  signupUser,
} from '../services/api.js';
import { AVAILABLE_ROLES } from '../data/roleConfig.js';

function getPasswordStrength(pw = '') {
  const hasLen = pw.length >= 8;
  const hasLettersAndDigits = /[A-Za-z]/.test(pw) && /\d/.test(pw);
  const hasMixedOrSymbol = (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) || /[^A-Za-z0-9]/.test(pw);
  const score = (hasLen ? 1 : 0) + (hasLettersAndDigits ? 1 : 0) + (hasLen && hasMixedOrSymbol ? 1 : 0);

  if (!pw) return { score: 0, label: '', hasLen, hasLettersAndDigits };
  if (score <= 1) return { score: 1, label: 'Weak', hasLen, hasLettersAndDigits };
  if (score === 2) return { score: 2, label: 'Good', hasLen, hasLettersAndDigits };
  return { score: 3, label: 'Strong', hasLen, hasLettersAndDigits };
}

export function AuthModal({
  isOpen,
  initialMode = 'login',
  required = false,
  notice = '',
  theme = 'light',
  onToggleTheme,
  onClose,
  onAuthSuccess,
}) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup' | 'forgot'
  const [resetStep, setResetStep] = useState('request'); // 'request' | 'verify'
  const [otp, setOtp] = useState('');
  const [resetInfo, setResetInfo] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('Developer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [needsReactivate, setNeedsReactivate] = useState(false);
  const [oauthProviders, setOauthProviders] = useState({ github: false, google: false });

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setResetStep('request');
    setOtp('');
    setResetInfo('');
    setError('');
    setNeedsReactivate(false);
    fetchOAuthProviders()
      .then((res) => {
        if (res) setOauthProviders({ github: Boolean(res.github), google: Boolean(res.google) });
      })
      .catch(() => {});
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen || required) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, required, onClose]);

  if (!isOpen) return null;

  const isSignup = mode === 'signup';
  const isForgot = mode === 'forgot';
  const pwStrength = getPasswordStrength(password);
  const confirmEntered = confirmPassword.length > 0;
  const passwordsMatch = Boolean(password) && confirmPassword === password;
  const passwordsMismatch = confirmEntered && confirmPassword !== password;

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResetInfo('');

    if (resetStep === 'request') {
      try {
        setSubmitting(true);
        const res = await requestPasswordResetEmail(email.trim());
        setResetInfo(res.message || 'Verification code sent to your email.');
        setResetStep('verify');
      } catch (err) {
        setError(err.message || 'Could not send reset code.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (!pwStrength.hasLen || !pwStrength.hasLettersAndDigits) {
      setError('New password must be at least 8 characters and include letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    try {
      setSubmitting(true);
      const data = await resetPasswordWithCode({
        email: email.trim(),
        otp: otp.trim(),
        newPassword: password,
        confirmPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setOtp('');
      await onAuthSuccess(data);
      if (onClose) onClose();
    } catch (err) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e, reactivate = false) => {
    if (e) e.preventDefault();
    setError('');
    setNeedsReactivate(false);

    if (isSignup) {
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (!pwStrength.hasLen || !pwStrength.hasLettersAndDigits) {
        setError('Password must be at least 8 characters and include letters and numbers.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    try {
      setSubmitting(true);
      const browserTimezone =
        Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || 'Asia/Karachi';
      const data = isSignup
        ? await signupUser({
            name: name.trim(),
            email: email.trim(),
            password,
            role: role.trim() || 'Developer',
            timezone: browserTimezone,
          })
        : await loginUser({
            email: email.trim(),
            password,
            reactivate,
            timezone: browserTimezone,
          });

      setPassword('');
      setConfirmPassword('');
      await onAuthSuccess(data);
      if (onClose) onClose();
    } catch (err) {
      if (err.code === 'ACCOUNT_DEACTIVATED') {
        setNeedsReactivate(true);
      }
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto ${
        required
          ? 'bg-slate-900/35 dark:bg-slate-950/65 backdrop-blur-md'
          : 'bg-slate-900/45 backdrop-blur-xs'
      }`}
      onClick={(e) => {
        if (!required && e.target === e.currentTarget && onClose) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      {/* Allow switching Dark/Light Mode right from the locked Login Gate */}
      {required && onToggleTheme ? (
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] sm:top-4 sm:right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-slate-700 shadow-lg hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-400" />
              <span>Light</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-blue-600" />
              <span>Dark</span>
            </>
          )}
        </button>
      ) : null}

      <div className="dt-modal-in w-full max-w-md max-h-[92dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-4 sm:pt-6 pb-3 sm:pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
              <svg viewBox="0 0 64 64" fill="none" className="h-full w-full p-1.5" aria-hidden="true">
                <path
                  d="M20 21L11 32L20 43"
                  stroke="#FFFFFF"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M44 21L53 32L44 43"
                  stroke="#BFDBFE"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M23 37L29 30L34 35L42 23"
                  stroke="#FFFFFF"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-900">
                {required
                  ? 'Please Login to Continue'
                  : isSignup
                  ? 'Create DevTracker Account'
                  : 'Switch Account'}
              </h2>
              <p className="text-xs text-slate-500">
                {required
                  ? isSignup
                    ? 'Create your private account to start tracking real tasks & habits.'
                    : 'Sign in to unlock your personal DevTracker workspace.'
                  : isSignup
                  ? 'Register a new private workspace.'
                  : 'Sign in with another DevTracker account.'}
              </p>
            </div>
          </div>

          {!required && onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Mode Switch Tabs (hidden during Forgot Password flow) */}
        {!isForgot ? (
          <div className="px-4 sm:px-6 pt-3 sm:pt-4 shrink-0">
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
              {[
                { id: 'login', label: 'Login' },
                { id: 'signup', label: 'Sign Up' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setMode(tab.id);
                    setError('');
                    setResetInfo('');
                    setNeedsReactivate(false);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    mode === tab.id
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="px-4 sm:px-6 pt-3 sm:pt-4 shrink-0">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setResetStep('request');
                setOtp('');
                setPassword('');
                setConfirmPassword('');
                setError('');
                setResetInfo('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Login</span>
            </button>
          </div>
        )}

        {/* Form Body */}
        {isForgot ? (
          <form onSubmit={handleForgotSubmit} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3.5">
            {resetInfo ? (
              <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800">
                {resetInfo}
              </div>
            ) : null}

            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            ) : null}

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Account Email</span>
              <div className="relative">
                <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  disabled={resetStep === 'verify'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs disabled:opacity-70"
                />
              </div>
            </label>

            {resetStep === 'verify' ? (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">6-Digit Email Code</span>
                  <div className="relative">
                    <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit code"
                      className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs font-mono-code tracking-widest"
                    />
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">New Password</span>
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars (letters & numbers)"
                      className="w-full rounded-xl input-clean pl-9 pr-9 py-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Confirm New Password</span>
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className={`w-full rounded-xl input-clean pl-9 pr-9 py-2.5 text-xs ${
                        passwordsMatch ? '!border-emerald-500' : passwordsMismatch ? '!border-rose-500' : ''
                      }`}
                    />
                  </div>
                </label>
              </>
            ) : null}

            <button
              type="submit"
              disabled={submitting || (resetStep === 'verify' && passwordsMismatch)}
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? resetStep === 'request'
                  ? 'Sending code...'
                  : 'Resetting password...'
                : resetStep === 'request'
                ? 'Send 6-Digit Reset Code'
                : 'Reset Password & Sign In'}
            </button>

            {resetStep === 'verify' ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setResetStep('request');
                  setOtp('');
                  setError('');
                }}
                className="w-full text-center text-xs font-medium text-slate-500 hover:text-blue-600 cursor-pointer"
              >
                Didn&apos;t receive the code? Send again
              </button>
            ) : null}
          </form>
        ) : (
        <form onSubmit={(e) => handleSubmit(e, false)} className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-3.5">
          {notice && !error ? (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800">
              {notice}
            </div>
          ) : null}

          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 space-y-2">
              <p>{error}</p>
              {needsReactivate ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit(null, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reactivate &amp; Sign In
                </button>
              ) : null}
            </div>
          ) : null}

          {isSignup ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Full Name</span>
                <div className="relative">
                  <User className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl input-clean px-3 py-2.5 text-xs font-medium text-slate-800"
                >
                  {AVAILABLE_ROLES.map((r) => (
                    <option key={r.id} value={r.label}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <span className="block text-[10px] text-slate-400">More roles coming soon</span>
              </label>
            </div>
          ) : null}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Email Address</span>
            <div className="relative">
              <Mail className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs"
              />
            </div>
          </label>

          <label className="block space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Password</span>
              {!isSignup ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setResetStep('request');
                    setPassword('');
                    setConfirmPassword('');
                    setError('');
                    setResetInfo('');
                  }}
                  className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              ) : null}
            </div>
            <div className="relative">
              <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={isSignup ? 8 : 1}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? 'Min 8 chars (letters & numbers)' : 'Enter your password'}
                className="w-full rounded-xl input-clean pl-9 pr-9 py-2.5 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </label>

          {isSignup && password ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((step) => (
                  <div
                    key={step}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      pwStrength.score >= step
                        ? pwStrength.score === 1
                          ? 'bg-rose-500'
                          : pwStrength.score === 2
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                        : 'bg-slate-200'
                    }`}
                  />
                ))}
                <span className="text-[10px] font-semibold text-slate-500 ml-1">
                  {pwStrength.label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-500">
                <span className={`inline-flex items-center gap-1 ${pwStrength.hasLen ? 'text-emerald-600 font-semibold' : ''}`}>
                  <Check className="h-3 w-3" /> 8+ characters
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    pwStrength.hasLettersAndDigits ? 'text-emerald-600 font-semibold' : ''
                  }`}
                >
                  <Check className="h-3 w-3" /> Letters &amp; numbers
                </span>
              </div>
            </div>
          ) : null}

          {isSignup ? (
            <div className="space-y-1.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Confirm Password</span>
                <div className="relative">
                  <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password to verify match"
                    className={`w-full rounded-xl input-clean pl-9 pr-9 py-2.5 text-xs ${
                      passwordsMatch
                        ? '!border-emerald-500'
                        : passwordsMismatch
                        ? '!border-rose-500'
                        : ''
                    }`}
                  />
                  {confirmEntered ? (
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2">
                      {passwordsMatch ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <X className="h-3.5 w-3.5 text-rose-600" />
                      )}
                    </span>
                  ) : null}
                </div>
              </label>

              {confirmEntered ? (
                <p
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                    passwordsMatch ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {passwordsMatch ? (
                    <>
                      <Check className="h-3 w-3" /> Passwords match
                    </>
                  ) : (
                    <>
                      <X className="h-3 w-3" /> Passwords do not match
                    </>
                  )}
                </p>
              ) : null}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting || (isSignup && passwordsMismatch)}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20"
          >
            {submitting
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
              ? 'Create Account'
              : 'Login'}
          </button>

          {/* OAuth 2.0 Quick Sign-In (Continue with GitHub / Google) */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              <span>Or continue with</span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!oauthProviders.github) {
                    setError('GitHub OAuth requires GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET in backend/.env.');
                    return;
                  }
                  window.location.href = buildOAuthStartUrl('github');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current shrink-0" aria-hidden="true">
                  <path d="M12 .5A11.5 11.5 0 0 0 .5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.37-3.87-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.67 0-1.25.45-2.27 1.18-3.07-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.17 1.17a10.9 10.9 0 0 1 5.77 0c2.2-1.48 3.16-1.17 3.16-1.17.63 1.59.24 2.76.12 3.05.74.8 1.18 1.82 1.18 3.07 0 4.4-2.69 5.38-5.25 5.66.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12 11.5 11.5 0 0 0 12 .5Z" />
                </svg>
                <span>GitHub</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!oauthProviders.google) {
                    setError('Google OAuth requires GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET in backend/.env.');
                    return;
                  }
                  window.location.href = buildOAuthStartUrl('google');
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-300 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                  <path fill="#4285F4" d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83Z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.08.72-2.46 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
                  <path fill="#FBBC05" d="M5.28 14.3a7.17 7.17 0 0 1 0-4.6V6.59H1.28a12 12 0 0 0 0 10.82l4-3.11Z" />
                  <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.6 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.59l4 3.11c.95-2.84 3.6-4.95 6.72-4.95Z" />
                </svg>
                <span>Google</span>
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            <span>Passwords encrypted with salted scrypt hashing</span>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
