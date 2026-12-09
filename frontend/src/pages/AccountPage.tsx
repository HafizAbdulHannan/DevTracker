import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  Download,
  LogOut,
  PauseCircle,
  Save,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { UserRole } from '../types';

const AVATAR_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#F43F5E', '#8B5CF6', '#14B8A6'];

export function AccountPage() {
  const {
    currentUser,
    accounts,
    updateProfile,
    switchAccount,
    logout,
    deactivateCurrentAccount,
    deleteCurrentAccount,
  } = useAuth();
  const { exportWorkspaceJSON, pushToast } = useTracker();
  const navigate = useNavigate();

  const [name, setName] = useState(currentUser?.name ?? '');
  const [title, setTitle] = useState(currentUser?.title ?? '');
  const [role, setRole] = useState<UserRole>(currentUser?.role ?? 'developer');
  const [githubHandle, setGithubHandle] = useState(currentUser?.githubHandle ?? '');
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(currentUser?.dailyGoalMinutes ?? 180);
  const [avatarColor, setAvatarColor] = useState(currentUser?.avatarColor ?? '#38BDF8');

  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteError, setDeleteError] = useState('');

  if (!currentUser) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-ink">Sign in to manage your account</h1>
        <p className="text-sm text-ink-secondary">
          Manage profile settings, multi-account switching, deactivation, and permanent deletion
          once signed in.
        </p>
        <Link
          to="/auth?mode=login"
          className="inline-flex rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      name: name.trim() || currentUser.name,
      title: title.trim() || currentUser.title,
      role,
      githubHandle: githubHandle.trim() || undefined,
      dailyGoalMinutes: Math.max(30, Number(dailyGoalMinutes) || 180),
      avatarColor,
    });
    pushToast({ title: 'Profile updated', description: 'Changes saved locally.', tone: 'success' });
  };

  const handleExport = () => {
    const json = exportWorkspaceJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devtracker-${currentUser.username}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: 'Backup exported', description: 'Downloaded workspace JSON.', tone: 'success' });
  };

  const handleDeactivate = () => {
    deactivateCurrentAccount();
    pushToast({
      title: 'Account deactivated',
      description: 'Your account is paused. Sign back in anytime to reactivate.',
      tone: 'warning',
    });
    navigate('/auth?mode=switch');
  };

  const handleDelete = (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    const res = deleteCurrentAccount(deleteConfirmText);
    if (res.ok) {
      pushToast({
        title: 'Account permanently deleted',
        description: 'Account and workspace data were purged.',
        tone: 'danger',
      });
      navigate('/');
    } else {
      setDeleteError(res.error ?? 'Confirmation did not match.');
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Account Center</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Control profile identity, switch between accounts, export backups, deactivate, or delete
            your account permanently.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-2xl card-clean p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-bold text-ink">Profile &amp; Workspace Preferences</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">Primary Mode</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
              >
                <option value="developer">Developer</option>
                <option value="student">Student</option>
                <option value="creator">Creator</option>
                <option value="founder">Founder</option>
                <option value="general">General</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1">
                Daily Focus Goal (Minutes)
              </label>
              <input
                type="number"
                min={30}
                max={720}
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink font-mono-code"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1">GitHub Handle</label>
            <input
              type="text"
              value={githubHandle}
              onChange={(e) => setGithubHandle(e.target.value)}
              placeholder="e.g. hafizabdulhannan"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-2">Avatar Accent</label>
            <div className="flex items-center gap-2.5">
              {AVATAR_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAvatarColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-8 w-8 rounded-lg cursor-pointer transition-transform ${
                    avatarColor === hex ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''
                  }`}
                  aria-label={`Select color ${hex}`}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Save className="h-4 w-4" /> Save profile changes
          </button>
        </form>

        {/* Multi-Account Switcher Card */}
        <div className="lg:col-span-5 rounded-2xl card-clean p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
              <Users className="h-4 w-4 text-sky-400" /> Log on Other Account
            </h2>
            <Link
              to="/auth?mode=signup"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300"
            >
              <UserPlus className="h-3.5 w-3.5" /> New
            </Link>
          </div>
          <p className="text-xs text-ink-muted">
            Switch instantaneously between saved profiles or sign in on a different DevTracker
            account.
          </p>

          <div className="space-y-2">
            {accounts.map((acc) => {
              const active = acc.id === currentUser.id;
              return (
                <div
                  key={acc.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-raised p-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold text-slate-950 shrink-0"
                      style={{ backgroundColor: acc.avatarColor }}
                    >
                      {acc.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-ink truncate">{acc.name}</p>
                      <p className="text-[11px] text-ink-muted truncate">@{acc.username}</p>
                    </div>
                  </div>
                  {active ? (
                    <span className="text-[11px] font-semibold text-emerald-400">Current</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const res = switchAccount(acc.id);
                        if (res.ok) {
                          pushToast({ title: `Switched to ${acc.name}`, tone: 'success' });
                          navigate('/dashboard');
                        } else if (res.needsReactivation) {
                          navigate('/auth?mode=switch');
                        }
                      }}
                      className="rounded-lg bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-400 hover:bg-sky-500/25 cursor-pointer"
                    >
                      {acc.status === 'deactivated' ? 'Paused' : 'Switch'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Danger Zone: Deactivate & Permanently Delete Account */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Deactivate Account */}
        <div className="rounded-3xl border border-amber-500/35 bg-amber-500/6 p-6 space-y-4">
          <div className="flex items-center gap-2 text-amber-400">
            <PauseCircle className="h-5 w-5" />
            <h3 className="font-display text-lg font-bold text-ink">Deactivate Account</h3>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Temporarily pause your DevTracker profile. You will be signed out immediately, but your
            routines, habit streaks, code journal, and analytics remain preserved and can be
            reactivated anytime you sign back in.
          </p>
          {showDeactivateConfirm ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDeactivate}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Confirm deactivation
              </button>
              <button
                type="button"
                onClick={() => setShowDeactivateConfirm(false)}
                className="rounded-xl border border-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowDeactivateConfirm(true)}
              className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 cursor-pointer"
            >
              Deactivate @{currentUser.username}
            </button>
          )}
        </div>

        {/* Permanently Delete Account */}
        <form
          onSubmit={handleDelete}
          className="rounded-3xl border border-rose-500/40 bg-rose-500/6 p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-rose-400">
            <AlertOctagon className="h-5 w-5" />
            <h3 className="font-display text-lg font-bold text-ink">Permanently Delete Account</h3>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            This permanently erases <strong>@{currentUser.username}</strong> and all associated
            tasks, habits, analytics, and saved quotes. Type{' '}
            <code className="font-mono-code text-rose-400">{currentUser.username}</code> below to
            confirm.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder={`Type ${currentUser.username}`}
              className="flex-1 rounded-xl border border-rose-500/35 bg-surface px-3.5 py-2 text-xs text-ink focus:border-rose-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete forever
            </button>
          </div>
          {deleteError ? <p className="text-xs text-rose-400">{deleteError}</p> : null}
        </form>
      </div>
    </div>
  );
}
