import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  KeyRound,
  LogIn,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  deactivateUserAccount,
  deleteUserAccount,
  updateUserProfile,
} from '../services/api.js';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AccountModal({
  isOpen,
  user,
  onClose,
  onProfileUpdated,
  onSwitchAccount,
  onAccountClosed,
}) {
  const [tab, setTab] = useState('profile'); // 'profile' | 'security'
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [bio, setBio] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (isOpen && user) {
      setTab('profile');
      setName(user.name || '');
      setRole(user.role || 'Developer');
      setBio(user.bio || '');
      setCurrentPassword('');
      setNewPassword('');
      setMessage('');
      setError('');
      setConfirmDelete(false);
    }
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      setSaving(true);
      const data = await updateUserProfile({
        name: name.trim(),
        role: role.trim(),
        bio: bio.trim(),
        ...(newPassword ? { currentPassword, newPassword } : {}),
      });
      setCurrentPassword('');
      setNewPassword('');
      onProfileUpdated(data);
      setMessage('Profile updated successfully.');
    } catch (err) {
      setError(err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    setError('');
    try {
      setSaving(true);
      await deactivateUserAccount();
      onAccountClosed('Your account has been deactivated. Sign in anytime to reactivate it.');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not deactivate account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setError('');
    try {
      setSaving(true);
      await deleteUserAccount();
      onAccountClosed('Your account and all saved data were permanently deleted.');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not delete account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-5 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-11 w-11 rounded-full bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0">
              <h2 id="account-modal-title" className="font-display text-base font-bold text-slate-900 truncate">
                {user.name}
              </h2>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('profile');
                setError('');
                setMessage('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'profile' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="h-3.5 w-3.5" /> Profile &amp; Password
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('security');
                setError('');
                setMessage('');
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'security' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldAlert className="h-3.5 w-3.5" /> Account Control
            </button>
          </div>
        </div>

        <div className="px-6 py-5 space-y-4">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          {message ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-700">
              {message}
            </div>
          ) : null}

          {tab === 'profile' ? (
            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Full Name</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Role</span>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Bio</span>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="What are you building or studying?"
                  className="w-full rounded-xl input-clean px-3 py-2 text-xs resize-none"
                />
              </label>

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <KeyRound className="h-3.5 w-3.5 text-blue-600" /> Change Password (optional)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (min 6 chars)"
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {/* Switch Account */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Log in to another account</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Switch between personal, work, or team accounts cleanly.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSwitchAccount();
                  }}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" /> Switch
                </button>
              </div>

              {/* Deactivate Account */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Deactivate Account</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Pause your account without losing tasks. Reactivate anytime on sign in.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeactivate}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  <AlertTriangle className="h-3.5 w-3.5" /> Deactivate
                </button>
              </div>

              {/* Delete Account Permanently */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-rose-900">Delete Account Permanently</p>
                    <p className="text-[11px] text-rose-700/80 mt-0.5">
                      Removes your account, tasks, calendar records, and habits permanently.
                    </p>
                  </div>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  ) : null}
                </div>

                {confirmDelete ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-200">
                    <span className="text-[11px] font-semibold text-rose-800">
                      Are you sure? This cannot be undone.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDelete}
                        className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        {saving ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
