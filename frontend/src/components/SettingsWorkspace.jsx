import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Bell,
  BellOff,
  Check,
  Cookie,
  Database,
  Download,
  Globe,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Moon,
  Play,
  Send,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sun,
  Trash2,
  User,
  Volume2,
} from 'lucide-react';
import {
  deactivateUserAccount,
  deleteUserAccount,
  exportAccountData,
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
import {
  GEMINI_VOICES,
  getSavedGeminiVoice,
  playGeminiTts,
  setSavedGeminiVoice,
} from '../utils/geminiLiveClient.js';
import { playReminderChime } from '../utils/chime.js';
import { AVAILABLE_ROLES } from '../data/roleConfig.js';
import { INFO_PAGES, InfoSupportWorkspace } from './InfoSupportWorkspace.jsx';

const COMMON_TIMEZONES = [
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Riyadh',
  'Asia/Dhaka',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];

const SETTINGS_SECTIONS = [
  { id: 'profile', label: 'Profile & Role', icon: User },
  { id: 'preferences', label: 'Appearance & Voice', icon: SlidersHorizontal },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'privacy', label: 'Privacy & Data', icon: Shield },
  { id: 'security', label: 'Security & Sessions', icon: Lock },
  { id: 'danger', label: 'Danger Zone', icon: AlertTriangle, danger: true },
];

const SUPPORT_INFO_SECTIONS = INFO_PAGES.filter((p) => p.group === 'Support & Community');
const LEGAL_INFO_SECTIONS = INFO_PAGES.filter((p) => p.group === 'About & Legal');
const INFO_SECTION_IDS = new Set(INFO_PAGES.map((p) => p.id));

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function ToggleRow({ title, description, checked, onChange, disabled = false }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-4">
      <div className="min-w-0 space-y-0.5">
        <p className="text-xs sm:text-sm font-semibold text-slate-900">{title}</p>
        <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
          checked ? 'bg-blue-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-5.5' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsWorkspace({
  user,
  theme,
  onToggleTheme,
  onProfileUpdated,
  onSwitchAccount,
  onAccountClosed,
  initialSection = 'profile',
}) {
  const [section, setSection] = useState(initialSection || 'profile');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialSection) {
      setSection(initialSection || 'profile');
      setError('');
      setMessage('');
    }
  }, [initialSection]);

  // Profile
  const [name, setName] = useState(user?.name || '');
  const [role, setRole] = useState(user?.role || 'Developer');
  const [bio, setBio] = useState(user?.bio || '');

  // Preferences & Privacy
  const initialPrefs = user?.preferences || {};
  const [geminiVoice, setGeminiVoice] = useState(() => getSavedGeminiVoice());
  const [testingVoice, setTestingVoice] = useState(false);
  const [defaultFocusMinutes, setDefaultFocusMinutes] = useState(
    initialPrefs.defaultFocusMinutes || 30
  );
  const [weekStartsOn, setWeekStartsOn] = useState(initialPrefs.weekStartsOn || 'monday');
  const [timeFormat, setTimeFormat] = useState(initialPrefs.timeFormat || '12h');
  const [aiContextAccess, setAiContextAccess] = useState(
    initialPrefs.aiContextAccess !== false
  );
  const [rememberCompilerDrafts, setRememberCompilerDrafts] = useState(
    initialPrefs.rememberCompilerDrafts !== false
  );
  const [cacheDailyQuotes, setCacheDailyQuotes] = useState(
    initialPrefs.cacheDailyQuotes !== false
  );
  const [timezone, setTimezone] = useState(user?.timezone || 'Asia/Karachi');

  // Notifications
  const [reminderStatus, setReminderStatus] = useState(null);
  const [loadingRemStatus, setLoadingRemStatus] = useState(false);
  const [testOutcome, setTestOutcome] = useState(null);

  // Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Danger Zone
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivatePassword, setDeactivatePassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  const [exporting, setExporting] = useState(false);
  const pushSupported = isBackgroundPushSupported();

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setRole(user.role || 'Developer');
    setBio(user.bio || '');
    setTimezone(user.timezone || 'Asia/Karachi');
    const p = user.preferences || {};
    setDefaultFocusMinutes(p.defaultFocusMinutes || 30);
    setWeekStartsOn(p.weekStartsOn || 'monday');
    setTimeFormat(p.timeFormat || '12h');
    setAiContextAccess(p.aiContextAccess !== false);
    setRememberCompilerDrafts(p.rememberCompilerDrafts !== false);
    setCacheDailyQuotes(p.cacheDailyQuotes !== false);
  }, [user]);

  useEffect(() => {
    if (!user || section !== 'notifications') return;
    let active = true;
    setLoadingRemStatus(true);
    fetchReminderStatus()
      .then((res) => {
        if (active) setReminderStatus(res);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Could not load notification status.');
      })
      .finally(() => {
        if (active) setLoadingRemStatus(false);
      });
    return () => {
      active = false;
    };
  }, [user, section]);

  if (!user) return null;

  const clearAlerts = () => {
    setError('');
    setMessage('');
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    clearAlerts();
    try {
      setSaving(true);
      const data = await updateUserProfile({
        name: name.trim(),
        role,
        bio: bio.trim(),
      });
      onProfileUpdated(data);
      setMessage('Profile and workspace role saved.');
    } catch (err) {
      setError(err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const persistPreferences = async (patch, successText = 'Preferences saved.') => {
    clearAlerts();
    try {
      setSaving(true);
      const nextPrefs = {
        aiContextAccess,
        rememberCompilerDrafts,
        cacheDailyQuotes,
        defaultFocusMinutes,
        weekStartsOn,
        timeFormat,
        ...patch,
      };
      const data = await updateUserProfile({ preferences: nextPrefs });
      onProfileUpdated(data);
      setMessage(successText);
    } catch (err) {
      setError(err.message || 'Could not update preferences.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTimezone = async (nextTz) => {
    clearAlerts();
    setTimezone(nextTz);
    try {
      setSaving(true);
      await updateReminderPreferences({ timezone: nextTz });
      onProfileUpdated({ user: { ...user, timezone: nextTz } });
      setReminderStatus((prev) => (prev ? { ...prev, timezone: nextTz } : prev));
      setMessage(`Timezone updated to ${nextTz}.`);
    } catch (err) {
      setError(err.message || 'Could not update timezone.');
    } finally {
      setSaving(false);
    }
  };

  const handleTestVoice = async () => {
    setTestingVoice(true);
    try {
      await playGeminiTts({
        text: 'Hello from DevTracker! Your selected Gemini voice is ready.',
        voiceName: geminiVoice,
        tone: 'tareef',
        language: 'en',
        onEnd: () => setTestingVoice(false),
      });
    } catch {
      setTestingVoice(false);
      setError('Gemini voice preview is unavailable right now.');
    }
  };

  const handleEnablePush = async () => {
    clearAlerts();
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
    clearAlerts();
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
    clearAlerts();
    try {
      setSaving(true);
      const next = !reminderStatus.emailRemindersEnabled;
      const res = await updateReminderPreferences({ emailRemindersEnabled: next });
      setReminderStatus((prev) => ({
        ...(prev || {}),
        emailRemindersEnabled: res.emailRemindersEnabled,
      }));
      onProfileUpdated({ user: { ...user, emailRemindersEnabled: res.emailRemindersEnabled } });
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
    clearAlerts();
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

  const handleExportJson = async () => {
    clearAlerts();
    try {
      setExporting(true);
      const dump = await exportAccountData();
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `devtracker-data-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage('Your complete account data archive (JSON) has been downloaded.');
    } catch (err) {
      setError(err.message || 'Could not export your data.');
    } finally {
      setExporting(false);
    }
  };

  const handleClearLocalCache = () => {
    try {
      window.localStorage.removeItem('devtracker_compiler_drafts_v1');
      window.localStorage.removeItem('devtracker_daily_quote_v1');
      window.localStorage.removeItem('devtracker_saved_tips_v1');
    } catch {
      // ignore
    }
    setMessage('Local browser drafts, saved tips, and cached quotes cleared (you remain signed in).');
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    clearAlerts();
    if (!currentPassword) {
      setError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setError('New password must be at least 8 characters with letters and numbers.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    try {
      setSaving(true);
      const data = await updateUserProfile({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onProfileUpdated(data);
      setMessage('Password updated securely. Previous sessions were revoked.');
    } catch (err) {
      setError(err.message || 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutAll = async () => {
    clearAlerts();
    try {
      setSaving(true);
      await logoutAllUserSessions();
      onAccountClosed('Signed out from all devices. Please login again to continue.');
    } catch (err) {
      setError(err.message || 'Could not sign out from all sessions.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    clearAlerts();
    if (!deactivatePassword) {
      setError('Enter your current password to confirm deactivation.');
      return;
    }
    try {
      setSaving(true);
      await deactivateUserAccount(deactivatePassword);
      onAccountClosed('Your account has been deactivated. Sign in anytime to reactivate.');
    } catch (err) {
      setError(err.message || 'Could not deactivate account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    clearAlerts();
    if (!deletePassword) {
      setError('Enter your current password to permanently delete your account.');
      return;
    }
    try {
      setSaving(true);
      await deleteUserAccount(deletePassword);
      onAccountClosed('Your account and all saved data were permanently deleted.');
    } catch (err) {
      setError(err.message || 'Could not delete account.');
    } finally {
      setSaving(false);
    }
  };

  const confirmEntered = confirmNewPassword.length > 0;
  const newPasswordsMatch = Boolean(newPassword) && confirmNewPassword === newPassword;
  const newPasswordsMismatch = confirmEntered && confirmNewPassword !== newPassword;
  const memberSince = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recently';
  const browserLabel =
    typeof navigator !== 'undefined'
      ? navigator.userAgent.includes('Edg')
        ? 'Microsoft Edge'
        : navigator.userAgent.includes('Chrome')
        ? 'Google Chrome'
        : navigator.userAgent.includes('Firefox')
        ? 'Mozilla Firefox'
        : 'Web Browser'
      : 'Web Browser';

  const timezoneOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start dt-reveal">
      {/* Left Sidebar Navigation (Unified Full-screen under header) */}
      <aside className="lg:col-span-3 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7.5rem)] lg:overflow-y-auto rounded-2xl card-clean p-2.5 sm:p-3 space-y-3">
        {/* Mini User Identity Card */}
        <div className="hidden lg:flex items-center gap-3 p-2.5 border-b border-slate-100">
          <div className="h-11 w-11 rounded-full bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{user.name}</p>
            <p className="text-xs text-slate-500 truncate">{user.email}</p>
          </div>
        </div>

        <nav aria-label="Settings and support sections" className="space-y-3">
          {/* Desktop grouped sidebar / Mobile single scrollable ribbon */}
          <div className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar lg:overflow-visible">
            <p className="hidden lg:block px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Account &amp; Privacy
            </p>
            {SETTINGS_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    clearAlerts();
                  }}
                  className={`shrink-0 lg:w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? item.danger
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                      : item.danger
                      ? 'text-rose-600 hover:bg-rose-50'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {/* Support & Community (including Report a Problem) */}
            <div className="hidden lg:block my-2 border-t border-slate-100" />
            <p className="hidden lg:block px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Support &amp; Community
            </p>
            {SUPPORT_INFO_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    clearAlerts();
                  }}
                  className={`shrink-0 lg:w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            {/* About & Legal */}
            <div className="hidden lg:block my-2 border-t border-slate-100" />
            <p className="hidden lg:block px-2.5 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              About &amp; Legal
            </p>
            {LEGAL_INFO_SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    clearAlerts();
                  }}
                  className={`shrink-0 lg:w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:text-[13px] font-semibold cursor-pointer transition-all whitespace-nowrap ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs shadow-blue-600/20'
                      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </aside>

      {/* Right Main Settings Workspace */}
      <div className="lg:col-span-9 space-y-5 min-w-0">
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dt-reveal">
            {error}
          </div>
        ) : null}

        {message ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-700 dt-reveal flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 dt-check-pop" />
            <span>{message}</span>
          </div>
        ) : null}

        {/* 1. PROFILE & ROLE */}
        {section === 'profile' ? (
          <form onSubmit={handleSaveProfile} className="rounded-2xl card-clean p-5 sm:p-7 space-y-6 dt-reveal">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl bg-blue-600 text-white font-display font-bold text-lg flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
                  {getInitials(name || user.name)}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Profile &amp; Workspace Role
                    </h2>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        user.lifetimePro || user.plan === 'pro'
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {user.lifetimePro
                        ? 'Pro · Lifetime'
                        : user.plan === 'pro'
                        ? 'Pro Plan'
                        : 'Free Plan'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Member since {memberSince} · Email: <strong className="text-slate-700">{user.email}</strong>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Full Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl input-clean px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Workspace Role</span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl input-clean px-3.5 py-2.5 text-sm font-medium text-slate-800"
                >
                  {AVAILABLE_ROLES.map((r) => (
                    <option key={r.id} value={r.label}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  Powers your role tab in the navbar. More roles will be added soon.
                </p>
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Bio / Focus Statement</span>
              <textarea
                rows={3}
                maxLength={240}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="What are you building, learning, or improving right now?"
                className="w-full rounded-xl input-clean px-3.5 py-2.5 text-sm resize-none"
              />
            </label>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer shadow-xs shadow-blue-600/20"
              >
                <Check className="h-4 w-4" />
                <span>{saving ? 'Saving...' : 'Save Profile'}</span>
              </button>
            </div>
          </form>
        ) : null}

        {/* 2. APPEARANCE & PREFERENCES */}
        {section === 'preferences' ? (
          <div className="rounded-2xl card-clean p-5 sm:p-7 space-y-6 dt-reveal">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Appearance, Voice &amp; Defaults
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Customize your theme, AI companion voice, and default planning preferences.
              </p>
            </div>

            {/* Theme Cards */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-700">Color Theme</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { id: 'light', label: 'Light Mode', desc: 'Cool Porcelain & Royal Cobalt', icon: Sun },
                  { id: 'dark', label: 'Dark Mode', desc: 'Obsidian Midnight & Electric Cobalt', icon: Moon },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = theme === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (!active) onToggleTheme();
                      }}
                      className={`rounded-2xl border p-4 text-left flex items-center gap-3.5 cursor-pointer transition-all ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-300'
                          : 'border-slate-200 bg-white hover:border-blue-300'
                      }`}
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">{opt.label}</p>
                        <p className="text-xs text-slate-500">{opt.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Gemini Voice Picker */}
            <div className="space-y-2.5 pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5">
                  <AudioLines className="h-4 w-4 text-blue-600" />
                  Default AI Companion Voice
                </p>
                <button
                  type="button"
                  disabled={testingVoice}
                  onClick={() => void handleTestVoice()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>{testingVoice ? 'Playing...' : `Test ${geminiVoice}`}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {GEMINI_VOICES.map((v) => {
                  const active = geminiVoice === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setGeminiVoice(v.id);
                        setSavedGeminiVoice(v.id);
                        setMessage(`Default AI voice switched to ${v.label}.`);
                      }}
                      className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 text-blue-900'
                          : 'border-slate-200 bg-slate-50/60 hover:border-blue-300'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">{v.label}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{v.style}</p>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Quotes &amp; Poetry stays pinned to Puck for brisk, expressive narration.
              </p>
            </div>

            {/* Defaults */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Default Focus Session</span>
                <select
                  value={defaultFocusMinutes}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDefaultFocusMinutes(val);
                    void persistPreferences({ defaultFocusMinutes: val });
                  }}
                  className="w-full rounded-xl input-clean px-3 py-2 text-xs font-mono-code"
                >
                  {[15, 25, 30, 45, 60, 90].map((m) => (
                    <option key={m} value={m}>
                      {m} minutes
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Week Starts On</span>
                <select
                  value={weekStartsOn}
                  onChange={(e) => {
                    const val = e.target.value;
                    setWeekStartsOn(val);
                    void persistPreferences({ weekStartsOn: val });
                  }}
                  className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                >
                  <option value="monday">Monday</option>
                  <option value="sunday">Sunday</option>
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="text-xs font-semibold text-slate-700">Time Display</span>
                <select
                  value={timeFormat}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTimeFormat(val);
                    void persistPreferences({ timeFormat: val });
                  }}
                  className="w-full rounded-xl input-clean px-3 py-2 text-xs"
                >
                  <option value="12h">12-hour (09:00 AM)</option>
                  <option value="24h">24-hour (21:00)</option>
                </select>
              </label>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">Preview your task reminder audio alert.</p>
              <button
                type="button"
                onClick={playReminderChime}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
              >
                <Volume2 className="h-3.5 w-3.5" /> Test Chime
              </button>
            </div>
          </div>
        ) : null}

        {/* 3. NOTIFICATIONS */}
        {section === 'notifications' ? (
          <div className="rounded-2xl card-clean p-5 sm:p-7 space-y-5 dt-reveal">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Push, Email &amp; Timezone
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Receive real task alerts even when your browser tab is closed.
              </p>
            </div>

            {loadingRemStatus ? (
              <div className="space-y-3">
                <div className="h-20 rounded-xl dt-skeleton" />
                <div className="h-20 rounded-xl dt-skeleton" />
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Bell className="h-4 w-4 text-blue-600" />
                      Background Web Push
                    </p>
                    <p className="text-xs text-slate-500">
                      Sends desktop notifications via Service Worker even when Chrome is minimized.
                    </p>
                    <p className="text-[11px] font-semibold text-blue-700 pt-0.5">
                      {reminderStatus?.pushSubscriptionsCount > 0
                        ? `Active on ${reminderStatus.pushSubscriptionsCount} registered browser(s)`
                        : 'Not enabled on this browser yet'}
                    </p>
                  </div>
                  {pushSupported ? (
                    reminderStatus?.pushSubscriptionsCount > 0 ? (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDisablePush}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <BellOff className="h-3.5 w-3.5" /> Disable
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleEnablePush}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        <Bell className="h-3.5 w-3.5" /> Enable Push
                      </button>
                    )
                  ) : (
                    <span className="text-xs text-slate-400">Not supported</span>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                      <Mail className="h-4 w-4 text-blue-600" />
                      Email Reminders
                    </p>
                    <p className="text-xs text-slate-500">
                      Deliver scheduled task reminders to <strong>{user.email}</strong>.
                    </p>
                    <p
                      className={`text-[11px] font-semibold pt-0.5 ${
                        reminderStatus?.emailConfigured ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {reminderStatus?.emailConfigured
                        ? 'SMTP connected · Real delivery active'
                        : 'SMTP credentials not configured in backend/.env'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleToggleEmailReminders}
                    className={`shrink-0 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      reminderStatus?.emailRemindersEnabled
                        ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {reminderStatus?.emailRemindersEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <Globe className="h-4 w-4 text-blue-600" />
                    <span>Reminder Timezone</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={timezone}
                      onChange={(e) => void handleSaveTimezone(e.target.value)}
                      className="rounded-xl input-clean px-3 py-1.5 text-xs font-mono-code"
                    >
                      {timezoneOptions.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const localTz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone;
                        if (localTz) void handleSaveTimezone(localTz);
                      }}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 cursor-pointer"
                    >
                      Detect Local
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500">
                    Scheduler polls every 30 seconds in {timezone}.
                  </span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleTestReminders}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{saving ? 'Sending...' : 'Test Push & Email'}</span>
                  </button>
                </div>

                {testOutcome ? (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5 text-xs">
                    <p
                      className={
                        testOutcome.push?.sent > 0 ? 'text-emerald-700 font-semibold' : 'text-amber-700'
                      }
                    >
                      Push:{' '}
                      {testOutcome.push?.sent > 0
                        ? `Delivered to ${testOutcome.push.sent} device(s).`
                        : testOutcome.push?.reason || 'Not sent (enable push first).'}
                    </p>
                    <p
                      className={
                        testOutcome.email?.sent ? 'text-emerald-700 font-semibold' : 'text-amber-700'
                      }
                    >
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
        ) : null}

        {/* 4. PRIVACY & DATA */}
        {section === 'privacy' ? (
          <div className="rounded-2xl card-clean p-5 sm:p-7 space-y-5 dt-reveal">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Privacy Controls &amp; Your Data
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Decide what DevTracker AI can access and export or clear your stored data anytime.
              </p>
            </div>

            <div className="space-y-3">
              <ToggleRow
                title="AI Workspace Context Access"
                description="Allow DevTracker AI to read your today’s tasks, consistency score, and habits for personalized coaching. Turn OFF to chat privately with zero workspace data."
                checked={aiContextAccess}
                disabled={saving}
                onChange={(val) => {
                  setAiContextAccess(val);
                  void persistPreferences(
                    { aiContextAccess: val },
                    val ? 'AI context access enabled.' : 'AI context access restricted for privacy.'
                  );
                }}
              />

              <ToggleRow
                title="Remember Code Compiler Drafts"
                description="Keep unsaved code edits in this browser’s local storage across page reloads."
                checked={rememberCompilerDrafts}
                disabled={saving}
                onChange={(val) => {
                  setRememberCompilerDrafts(val);
                  void persistPreferences({ rememberCompilerDrafts: val });
                }}
              />

              <ToggleRow
                title="Cache Daily Quotes Locally"
                description="Store today’s quote in browser storage so the Dashboard renders instantaneously."
                checked={cacheDailyQuotes}
                disabled={saving}
                onChange={(val) => {
                  setCacheDailyQuotes(val);
                  void persistPreferences({ cacheDailyQuotes: val });
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-slate-100">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Database className="h-4 w-4 text-blue-600" />
                    Export Your Data
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Download a complete JSON copy of your profile, tasks, habits, code snippets, and submissions.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={exporting}
                  onClick={() => void handleExportJson()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{exporting ? 'Preparing JSON...' : 'Download My Data'}</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Cookie className="h-4 w-4 text-blue-600" />
                    Clear Browser Cache
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Remove local compiler drafts, cached quotes, and saved tip bookmarks on this device.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearLocalCache}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear Local Storage</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSection('privacy-policy');
                  clearAlerts();
                }}
                className="font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Read Privacy Policy
              </button>
              <span className="text-slate-300">•</span>
              <button
                type="button"
                onClick={() => {
                  setSection('cookies');
                  clearAlerts();
                }}
                className="font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                Read Cookie &amp; Storage Policy
              </button>
            </div>
          </div>
        ) : null}

        {/* 5. SECURITY & SESSIONS */}
        {section === 'security' ? (
          <div className="rounded-2xl card-clean p-5 sm:p-7 space-y-6 dt-reveal">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Security &amp; Active Sessions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Passwords use salted scrypt hashing and every session is protected with revocable JWT tokens.
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <ShieldAlert className="h-4 w-4 text-blue-600" />
                  Current Active Session
                </p>
                <p className="text-xs text-slate-600">
                  {browserLabel} · Signed in as <strong>{user.email}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSwitchAccount}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" /> Switch Account
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleLogoutAll}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign Out Everywhere
                </button>
              </div>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3.5 pt-2">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                <KeyRound className="h-4 w-4 text-blue-600" />
                Change Password
              </p>

              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="w-full rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (8+ chars, letters & numbers)"
                  className="w-full rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm"
                />
                <input
                  type="password"
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className={`w-full rounded-xl input-clean px-3.5 py-2.5 text-xs sm:text-sm ${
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
                  className={`text-xs font-semibold ${
                    newPasswordsMatch ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {newPasswordsMatch ? 'Passwords match' : 'Passwords do not match'}
                </p>
              ) : null}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving || newPasswordsMismatch || !currentPassword || !newPassword}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-55 cursor-pointer"
                >
                  <Check className="h-4 w-4" />
                  <span>{saving ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {/* 6. DANGER ZONE */}
        {section === 'danger' ? (
          <div className="rounded-2xl card-clean p-5 sm:p-7 space-y-5 dt-reveal">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="font-display text-lg font-bold text-rose-700">Danger Zone</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Temporarily pause or permanently erase your DevTracker account and data.
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Deactivate Account</p>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Pause access without losing tasks, schedules, or habits. Reactivate anytime on login.
                  </p>
                </div>
                {!confirmDeactivate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeactivate(true);
                      setConfirmDelete(false);
                      clearAlerts();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" /> Deactivate
                  </button>
                ) : null}
              </div>

              {confirmDeactivate ? (
                <div className="space-y-2.5 pt-3 border-t border-amber-200">
                  <input
                    type="password"
                    value={deactivatePassword}
                    onChange={(e) => setDeactivatePassword(e.target.value)}
                    placeholder="Enter current password to confirm deactivation"
                    className="w-full rounded-xl input-clean px-3.5 py-2 text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeactivate(false);
                        setDeactivatePassword('');
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDeactivate}
                      className="rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                    >
                      {saving ? 'Deactivating...' : 'Confirm Deactivate'}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-rose-900">Delete Account Permanently</p>
                  <p className="text-xs text-rose-700/80 mt-0.5">
                    Removes your profile, tasks, analytics, habits, code snippets, and submissions permanently.
                  </p>
                </div>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(true);
                      setConfirmDeactivate(false);
                      clearAlerts();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Account
                  </button>
                ) : null}
              </div>

              {confirmDelete ? (
                <div className="space-y-2.5 pt-3 border-t border-rose-200">
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    placeholder="Enter current password to confirm permanent deletion"
                    className="w-full rounded-xl input-clean px-3.5 py-2 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-rose-800">
                      This action cannot be undone.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDelete(false);
                          setDeletePassword('');
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleDelete}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                      >
                        {saving ? 'Deleting...' : 'Confirm Permanent Delete'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {/* 7. UNIFIED SUPPORT, COMMUNITY, REPORT A PROBLEM, ABOUT & LEGAL */}
        {INFO_SECTION_IDS.has(section) ? (
          <InfoSupportWorkspace
            page={section}
            user={user}
            onOpenSettings={() => {
              setSection('privacy');
              clearAlerts();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
