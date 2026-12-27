import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  KeyRound,
  LogIn,
  LogOut,
  Mail,
  Send,
  ShieldAlert,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  deactivateUserAccount,
  deleteUserAccount,
  fetchReminderStatus,
  logoutAllUserSessions,
  sendTestReminder,
  updateReminderPreferences,
  updateUserProfile,
} from '../services/api.js';
import {
  disableBackgroundPush,
  enableBackgroundPush,
  isBackgroundPushSupported,
} from '../utils/pushNotifications.js';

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
  const [tab, setTab] = useState('profile'); // 'profile' | 'reminders' | 'security'
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [bio, setBio] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  // Background Push + Email Reminder live status
  const [reminderStatus, setReminderStatus] = useState(null);
  const [loadingRemStatus, setLoadingRemStatus] = useState(false);
  const [testOutcome, setTestOutcome] = useState(null);

  const pushSupported = isBackgroundPushSupported();

  useEffect(() => {
    if (isOpen && user) {
      setTab('profile');
      setName(user.name || '');
      setRole(user.role || 'Developer');
      setBio(user.bio || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setMessage('');
      setError('');
      setConfirmDeactivate(false);
      setDeactivatePassword('');
      setConfirmDelete(false);
      setDeletePassword('');
      setTestOutcome(null);
    }
  }, [isOpen, user]);

  useEffect(() => {
    if (!isOpen || !user || tab !== 'reminders') return;
    let active = true;
    setLoadingRemStatus(true);
    fetchReminderStatus()
      .then((res) => {
        if (active) setReminderStatus(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load reminder settings.');
      })
      .finally(() => {
        if (active) setLoadingRemStatus(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, user, tab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !user) return null;

  const confirmEntered = confirmNewPassword.length > 0;
  const newPasswordsMatch = Boolean(newPassword) && confirmNewPassword === newPassword;
  const newPasswordsMismatch = confirmEntered && confirmNewPassword !== newPassword;

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (newPassword) {
      if (!currentPassword) {
        setError('Please enter your current password to set a new password.');
        return;
      }
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        setError('New password must be at least 8 characters and include letters and numbers.');
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setError('New passwords do not match.');
        return;
      }
    }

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
      setConfirmNewPassword('');
      onProfileUpdated(data);
      setMessage(
        newPassword
          ? 'Profile and encrypted password updated. Previous sessions were revoked.'
          : 'Profile updated successfully.'
      );
    } catch (err) {
      setError(err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleEnablePush = async () => {
    setError('');
    setMessage('');
    try {
      setSaving(true);
      const res = await enableBackgroundPush(reminderStatus?.vapidPublicKey || '');
      setReminderStatus((prev) => ({
        ...(prev || {}),
        pushSubscriptionsCount: res.pushSubscriptionsCount,
      }));
      onProfileUpdated({
        user: { ...user, pushSubscriptionsCount: res.pushSubscriptionsCount },
      });
      setMessage(res.message || 'Background push notifications enabled.');
    } catch (err) {
      setError(err.message || 'Could not enable background push.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisablePush = async () => {
    setError('');
    setMessage('');
    try {
      setSaving(true);
      const res = await disableBackgroundPush();
      setReminderStatus((prev) => ({
        ...(prev || {}),
        pushSubscriptionsCount: res.pushSubscriptionsCount,
      }));
      onProfileUpdated({
        user: { ...user, pushSubscriptionsCount: res.pushSubscriptionsCount },
      });
      setMessage(res.message || 'Background push notifications disabled.');
    } catch (err) {
      setError(err.message || 'Could not disable background push.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEmailReminders = async () => {
    if (!reminderStatus) return;
    setError('');
    setMessage('');
    try {
      setSaving(true);
      const next = !reminderStatus.emailRemindersEnabled;
      const res = await updateReminderPreferences({ emailRemindersEnabled: next });
      setReminderStatus((prev) => ({
        ...(prev || {}),
        emailRemindersEnabled: res.emailRemindersEnabled,
      }));
      setMessage(
        res.emailRemindersEnabled
          ? `Email reminders enabled for ${user.email}.`
          : 'Email reminders paused.'
      );
    } catch (err) {
      setError(err.message || 'Could not update email reminder preference.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestReminders = async () => {
    setError('');
    setMessage('');
    setTestOutcome(null);
    try {
      setSaving(true);
      const res = await sendTestReminder();
      setTestOutcome(res);
    } catch (err) {
      setError(err.message || 'Could not send test reminder.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    setError('');
    try {
      setSaving(true);
      await logoutAllUserSessions();
      onAccountClosed('Signed out from all devices. Please login again to continue.');
      onClose();
    } catch (err) {
      setError(err.message || 'Could not sign out from all sessions.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    setError('');
    if (!deactivatePassword) {
      setError('Enter your current password to confirm deactivation.');
      return;
    }
    try {
      setSaving(true);
      await deactivateUserAccount(deactivatePassword);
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
    if (!deletePassword) {
      setError('Enter your current password to permanently delete your account.');
      return;
    }
    try {
      setSaving(true);
      await deleteUserAccount(deletePassword);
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
      className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="dt-modal-in w-full max-w-lg max-h-[92dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-full bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0">
              <h2
                id="account-modal-title"
                className="font-display text-base font-bold text-slate-900 truncate"
              >
                {user.name}
              </h2>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer shrink-0"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3 Clean Tabs */}
        <div className="px-4 sm:px-6 pt-3 sm:pt-4 shrink-0">
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {[
              { id: 'profile', label: 'Profile', icon: User },
              { id: 'reminders', label: 'Push & Email', icon: Bell },
              { id: 'security', label: 'Security', icon: ShieldAlert },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setError('');
                    setMessage('');
                  }}
                  className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-lg px-1.5 py-2 text-[11px] sm:text-xs font-semibold cursor-pointer transition-colors min-w-0 ${
                    tab === item.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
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
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Role</span>
                  <input
                    type="text"
                    maxLength={60}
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
                  maxLength={240}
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
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New password (8+ chars)"
                    className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                  />
                  <input
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className={`w-full rounded-xl input-clean px-3 py-2 text-xs ${
                      newPasswordsMatch
                        ? '!border-emerald-500'
                        : newPasswordsMismatch
                        ? '!border-rose-500'
                        : ''
                    }`}
                  />
                </div>
                {confirmEntered ? (
                  <p
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      newPasswordsMatch ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {newPasswordsMatch ? (
                      <>
                        <Check className="h-3 w-3" /> New passwords match
                      </>
                    ) : (
                      <>
                        <X className="h-3 w-3" /> New passwords do not match
                      </>
                    )}
                  </p>
                ) : null}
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
                  disabled={saving || newPasswordsMismatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          ) : tab === 'reminders' ? (
            <div className="space-y-3">
              {loadingRemStatus ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Loading background push &amp; email status...
                </div>
              ) : (
                <>
                  {/* 1. Background Push Notifications (Service Worker) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <Bell className="h-3.5 w-3.5 text-blue-600" />
                        Background Push Notifications
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Delivers desktop reminders via Service Worker even when the browser is closed.
                      </p>
                      <p className="text-[10px] font-semibold mt-1 text-blue-700">
                        {reminderStatus?.pushSubscriptionsCount > 0
                          ? `Active on ${reminderStatus.pushSubscriptionsCount} registered browser(s)`
                          : 'Not subscribed on this browser yet'}
                      </p>
                    </div>

                    {pushSupported ? (
                      reminderStatus?.pushSubscriptionsCount > 0 ? (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleDisablePush}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <BellOff className="h-3.5 w-3.5" /> Disable
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleEnablePush}
                          className="shrink-0 inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                        >
                          <Bell className="h-3.5 w-3.5" /> Enable Push
                        </button>
                      )
                    ) : (
                      <span className="text-[10px] text-slate-400">Unsupported</span>
                    )}
                  </div>

                  {/* 2. Real SMTP Email Reminders */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                        <Mail className="h-3.5 w-3.5 text-blue-600" />
                        Email Reminders
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        Sends real task reminder emails to <strong>{user.email}</strong>.
                      </p>
                      <p
                        className={`text-[10px] font-semibold mt-1 ${
                          reminderStatus?.emailConfigured ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {reminderStatus?.emailConfigured
                          ? 'SMTP Connected · Real email delivery active'
                          : 'SMTP credentials (SMTP_USER & SMTP_PASS) needed in backend/.env'}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleToggleEmailReminders}
                      className={`shrink-0 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        reminderStatus?.emailRemindersEnabled
                          ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {reminderStatus?.emailRemindersEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  {/* 3. Real Test Button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">
                      Checks every 30s · Timezone:{' '}
                      <strong className="text-slate-700">
                        {reminderStatus?.timezone || user.timezone || 'Asia/Karachi'}
                      </strong>
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleTestReminders}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{saving ? 'Sending...' : 'Test Push & Email'}</span>
                    </button>
                  </div>

                  {testOutcome ? (
                    <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 text-[11px]">
                      <p className={testOutcome.push?.sent > 0 ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                        Push:{' '}
                        {testOutcome.push?.sent > 0
                          ? `Delivered to ${testOutcome.push.sent} device(s).`
                          : testOutcome.push?.reason || 'Not sent (enable push first).'}
                      </p>
                      <p className={testOutcome.email?.sent ? 'text-emerald-700 font-semibold' : 'text-amber-700'}>
                        Email:{' '}
                        {testOutcome.email?.sent
                          ? `Sent to ${testOutcome.email.to}!`
                          : testOutcome.email?.reason || 'Not sent.'}
                      </p>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Switch Account */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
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

              {/* Sign out from all sessions */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-slate-900">Sign out everywhere</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Immediately revokes all active login tokens across every device.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleLogoutAll}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out All
                </button>
              </div>

              {/* Deactivate Account (Password Confirmed) */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Deactivate Account</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Pause your account without losing tasks. Reactivate anytime on login.
                    </p>
                  </div>
                  {!confirmDeactivate ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeactivate(true);
                        setConfirmDelete(false);
                        setError('');
                      }}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" /> Deactivate
                    </button>
                  ) : null}
                </div>

                {confirmDeactivate ? (
                  <div className="space-y-2 pt-2 border-t border-amber-200">
                    <input
                      type="password"
                      value={deactivatePassword}
                      onChange={(e) => setDeactivatePassword(e.target.value)}
                      placeholder="Enter current password to confirm deactivation"
                      className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeactivate(false);
                          setDeactivatePassword('');
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDeactivate}
                        className="rounded-lg bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                      >
                        {saving ? 'Deactivating...' : 'Confirm Deactivate'}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Delete Account Permanently (Password Confirmed) */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-rose-900">Delete Account Permanently</p>
                    <p className="text-[11px] text-rose-700/80 mt-0.5">
                      Removes your account, tasks, calendar records, and habits permanently.
                    </p>
                  </div>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(true);
                        setConfirmDeactivate(false);
                        setError('');
                      }}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  ) : null}
                </div>

                {confirmDelete ? (
                  <div className="space-y-2 pt-2 border-t border-rose-200">
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      placeholder="Enter current password to confirm permanent deletion"
                      className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-rose-800">
                        This action cannot be undone.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDelete(false);
                            setDeletePassword('');
                          }}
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
