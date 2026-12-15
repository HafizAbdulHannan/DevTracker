import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, RotateCcw, Sparkles, User, X } from 'lucide-react';
import { loginUser, signupUser } from '../services/api.js';

export function AuthModal({ isOpen, initialMode = 'login', onClose, onAuthSuccess }) {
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
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isSignup = mode === 'signup';

  const handleSubmit = async (e, reactivate = false) => {
    if (e) e.preventDefault();
    setError('');
    setNeedsReactivate(false);

    if (isSignup) {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    try {
      setSubmitting(true);
      const data = isSignup
        ? await signupUser({
            name: name.trim(),
            email: email.trim(),
            password,
            role: role.trim() || 'Developer',
          })
        : await loginUser({
            email: email.trim(),
            password,
            reactivate,
          });

      setPassword('');
      setConfirmPassword('');
      onAuthSuccess(data);
      onClose();
    } catch (err) {
      if (err.code === 'ACCOUNT_DEACTIVATED') {
        setNeedsReactivate(true);
      }
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setMode('login');
    setEmail('demo@devtracker.dev');
    setPassword('DevTracker123');
    setError('');
    setNeedsReactivate(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-600/20">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 id="auth-modal-title" className="font-display text-lg font-bold text-slate-900">
                {isSignup ? 'Create DevTracker Account' : 'Sign In to DevTracker'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSignup
                  ? 'Save your personal tasks, calendar history & habits.'
                  : 'Sync your daily tasks, reminders, and habit streaks.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'login', label: 'Sign In' },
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
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Hafiz Abdul Hannan"
                    className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs"
                  />
                </div>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Role</span>
                <input
                  type="text"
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
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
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

          {isSignup ? (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-700">Confirm Password</span>
              <div className="relative">
                <Lock className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl input-clean pl-9 pr-3 py-2.5 text-xs"
                />
              </div>
            </label>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20"
          >
            {submitting
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
              ? 'Create Account'
              : 'Sign In'}
          </button>

          {!isSignup ? (
            <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100">
              <span>Want to preview quickly?</span>
              <button
                type="button"
                onClick={fillDemo}
                className="font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Fill demo account
              </button>
            </div>
          ) : null}
        </form>
      </div>
    </div>
  );
}
