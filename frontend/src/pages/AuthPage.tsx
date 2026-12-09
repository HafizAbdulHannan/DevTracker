import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogIn,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { UserAccount, UserRole } from '../types';
import { DevTrackerLogo } from '../components/brand/DevTrackerLogo';

type AuthTab = 'login' | 'signup' | 'switch';

export function AuthPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialMode = (searchParams.get('mode') as AuthTab | null) ?? 'login';
  const prefillEmail = searchParams.get('email') ?? '';

  const [tab, setTab] = useState<AuthTab>(
    initialMode === 'signup' || initialMode === 'switch' ? initialMode : 'login'
  );
  const [identifier, setIdentifier] = useState(prefillEmail || 'hannan@devtracker.pk');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');
  const [reactivateTarget, setReactivateTarget] = useState<UserAccount | null>(null);

  // Signup form
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [role, setRole] = useState<UserRole>('developer');
  const [title, setTitle] = useState('');
  const [githubHandle, setGithubHandle] = useState('');

  const { accounts, currentUser, login, signup, switchAccount, reactivateAccount } = useAuth();
  const { pushToast } = useTracker();
  const navigate = useNavigate();

  const changeTab = (next: AuthTab) => {
    setTab(next);
    setError('');
    setReactivateTarget(null);
    setSearchParams({ mode: next });
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setReactivateTarget(null);
    const res = login(identifier, password);
    if (res.ok) {
      pushToast({ title: 'Welcome back', description: 'Workspace synced and ready.', tone: 'success' });
      navigate('/dashboard');
    } else if (res.needsReactivation) {
      setReactivateTarget(res.needsReactivation);
      setError(res.error ?? 'Account is deactivated.');
    } else {
      setError(res.error ?? 'Could not sign in.');
    }
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = signup({
      name,
      username,
      email,
      password: signupPassword,
      role,
      title,
      githubHandle,
    });
    if (res.ok) {
      pushToast({
        title: 'Account created',
        description: `Welcome to DevTracker, ${name}!`,
        tone: 'success',
      });
      navigate('/dashboard');
    } else {
      setError(res.error ?? 'Could not create account.');
    }
  };

  const handleReactivate = (acc: UserAccount) => {
    const res = reactivateAccount(acc.id);
    if (res.ok) {
      pushToast({
        title: 'Account reactivated',
        description: `Welcome back, ${acc.name}. All your saved stats are intact.`,
        tone: 'success',
      });
      navigate('/dashboard');
    }
  };

  const handleSwitchClick = (acc: UserAccount) => {
    const res = switchAccount(acc.id);
    if (res.ok) {
      pushToast({
        title: `Switched to ${acc.name}`,
        description: `Signed in as @${acc.username}`,
        tone: 'success',
      });
      navigate('/dashboard');
    } else if (res.needsReactivation) {
      setReactivateTarget(res.needsReactivation);
      setError(res.error ?? 'Account is currently deactivated.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-12 sm:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Context Panel */}
        <div className="lg:col-span-5 space-y-6">
          <DevTrackerLogo size="lg" />
          <h1 className="font-display text-3xl font-bold text-ink leading-tight">
            One account vault for every role you build in.
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Sign in, create a fresh account, switch between multiple saved profiles without losing
            data, reactivate paused accounts, or manage permanent account deletion cleanly inside
            Account Settings.
          </p>

          {/* Ready-to-test Demo Credentials */}
          <div className="rounded-2xl card-clean p-5 space-y-3">
            <p className="text-xs font-semibold text-brand flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" /> Demo accounts (Password: demo1234)
            </p>
            <div className="space-y-2 text-xs">
              {accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-surface-raised border border-subtle px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink truncate">{acc.name}</p>
                    <p className="font-mono-code text-[11px] text-ink-muted truncate">{acc.email}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                      acc.status === 'deactivated'
                        ? 'bg-amber-500/15 text-amber-400'
                        : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {acc.status === 'deactivated' ? 'Deactivated' : acc.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Auth Interactive Card */}
        <div className="lg:col-span-7 rounded-3xl card-clean p-6 sm:p-8">
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-surface-raised p-1 border border-subtle mb-6">
            <button
              type="button"
              onClick={() => changeTab('login')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'login' ? 'bg-blue-600 text-white' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <LogIn className="h-3.5 w-3.5" /> Sign in
            </button>
            <button
              type="button"
              onClick={() => changeTab('signup')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'signup' ? 'bg-blue-600 text-white' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" /> Create account
            </button>
            <button
              type="button"
              onClick={() => changeTab('switch')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'switch' ? 'bg-blue-600 text-white' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Users className="h-3.5 w-3.5" /> Other account
            </button>
          </div>

          {error ? (
            <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {reactivateTarget ? (
                <button
                  type="button"
                  onClick={() => handleReactivate(reactivateTarget)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Reactivate {reactivateTarget.name} &amp; sign in
                </button>
              ) : null}
            </div>
          ) : null}

          {tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Email or Username
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="hannan@devtracker.pk or hannan_dev"
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-sky-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Sign in to DevTracker
              </button>
            </form>
          ) : null}

          {tab === 'signup' ? (
            <form onSubmit={handleSignupSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ali Hamza"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. ali_codes"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@domain.com"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Password (min 6 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Primary Mode
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  >
                    <option value="developer">Developer (Full Dev Lab)</option>
                    <option value="student">Student / Learner</option>
                    <option value="creator">Creator / Designer</option>
                    <option value="founder">Founder / Indie Maker</option>
                    <option value="general">General Productivity</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                    Role Title / GitHub (Optional)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Full-Stack Dev"
                    className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                  GitHub Handle (Optional — for Trophy Card)
                </label>
                <input
                  type="text"
                  value={githubHandle}
                  onChange={(e) => setGithubHandle(e.target.value)}
                  placeholder="e.g. octocat"
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink focus:border-sky-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Create account &amp; launch workspace
              </button>
            </form>
          ) : null}

          {tab === 'switch' ? (
            <div className="space-y-4">
              <p className="text-xs text-ink-secondary">
                Select any saved account below to log in immediately, reactivate a paused account,
                or create a brand-new profile.
              </p>

              <div className="space-y-2.5">
                {accounts.map((acc) => {
                  const isCurrent = currentUser?.id === acc.id;
                  return (
                    <div
                      key={acc.id}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                        isCurrent
                          ? 'border-sky-500/45 bg-sky-500/10'
                          : 'border-subtle bg-surface-raised'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-bold text-slate-950 shrink-0"
                          style={{ backgroundColor: acc.avatarColor }}
                        >
                          {acc.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .slice(0, 2)
                            .toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-ink truncate">{acc.name}</p>
                            {isCurrent ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-400">
                                <CheckCircle2 className="h-3 w-3" /> Active
                              </span>
                            ) : null}
                          </div>
                          <p className="text-xs text-ink-muted truncate">
                            @{acc.username} • {acc.title}
                          </p>
                        </div>
                      </div>

                      {isCurrent ? (
                        <button
                          type="button"
                          onClick={() => navigate('/dashboard')}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Open
                        </button>
                      ) : acc.status === 'deactivated' ? (
                        <button
                          type="button"
                          onClick={() => handleReactivate(acc)}
                          className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                        >
                          Reactivate
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSwitchClick(acc)}
                          className="rounded-lg border border-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-surface-hover cursor-pointer"
                        >
                          Log on this account
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => changeTab('login')}
                  className="rounded-xl border border-subtle bg-surface-raised px-4 py-2 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
                >
                  Sign in with credentials
                </button>
                <button
                  type="button"
                  onClick={() => changeTab('signup')}
                  className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-2 text-xs font-semibold text-emerald-400 hover:bg-emerald-500/25 cursor-pointer"
                >
                  + Add another account
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
