import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { loginUser, signupUser } from '../services/api.js';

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
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup'
  const [name, setName] = useState('');
  const [role, setRole] = useState('Developer');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [needsReactivate, setNeedsReactivate] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setError('');
      setNeedsReactivate(false);
    }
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
  const pwStrength = getPasswordStrength(password);
  const confirmEntered = confirmPassword.length > 0;
  const passwordsMatch = Boolean(password) && confirmPassword === password;
  const passwordsMismatch = confirmEntered && confirmPassword !== password;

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
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto ${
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
          className="fixed top-4 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-lg hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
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

      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-slate-100">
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

        {/* Mode Switch Tabs */}
        <div className="px-6 pt-4">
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

        {/* Form Body */}
        <form onSubmit={(e) => handleSubmit(e, false)} className="px-6 py-5 space-y-3.5">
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
                <input
                  type="text"
                  maxLength={60}
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Developer / Student"
                  className="w-full rounded-xl input-clean px-3 py-2.5 text-xs"
                />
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
            <span className="text-xs font-medium text-slate-700">Password</span>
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

          <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            <span>Passwords encrypted with salted scrypt hashing</span>
          </div>
        </form>
      </div>
    </div>
  );
}
