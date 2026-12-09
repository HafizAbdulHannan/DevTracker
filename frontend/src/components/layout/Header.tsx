import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarClock,
  ChevronDown,
  Flame,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  Quote,
  Search,
  Settings,
  ShieldBan,
  Square,
  Sun,
  Terminal,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DevTrackerLogo } from '../brand/DevTrackerLogo';
import { useAuth } from '../../context/AuthContext';
import { useTracker } from '../../context/TrackerContext';
import { useTheme } from '../../context/ThemeContext';

interface HeaderProps {
  onOpenCommandPalette: () => void;
}

const TRACK_MENU = [
  {
    to: '/routines',
    label: 'Daily Routine',
    desc: 'Tasks, live stopwatch & honest time audit',
    icon: ListChecks,
  },
  {
    to: '/habits?tab=make',
    label: 'Habit Maker',
    desc: 'Build positive daily cues and streaks',
    icon: PlusCircle,
  },
  {
    to: '/habits?tab=remove',
    label: 'Habit Remover',
    desc: 'Break bad habits with urge rescue',
    icon: ShieldBan,
  },
  {
    to: '/scheduler',
    label: 'Scheduler & Reminders',
    desc: 'Weekly time blocks & chime alerts',
    icon: CalendarClock,
  },
];

const INSIGHTS_MENU = [
  {
    to: '/analytics',
    label: 'Visual Analytics',
    desc: 'Task time charts & 16-week heatmap',
    icon: TrendingUp,
  },
  {
    to: '/roaster',
    label: 'AI Voice Roaster',
    desc: 'Speaking AI feedback based on your stats',
    icon: Flame,
  },
  {
    to: '/quotes',
    label: 'English & Urdu Quotes',
    desc: 'Verified wisdom & Nastaliq poetry',
    icon: Quote,
  },
];

export function Header({ onOpenCommandPalette }: HeaderProps) {
  const { currentUser, accounts, isAuthenticated, logout, switchAccount } = useAuth();
  const { activeTimer, stopTaskTimer, workspace, testReminderAlert, pushToast } = useTracker();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'track' | 'insights' | 'account' | 'bell' | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setMobileOpen(false);
    setOpenMenu(null);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const enabledReminders = workspace.reminders.filter((r) => r.enabled);
  const activeTask = activeTimer
    ? workspace.tasks.find((t) => t.id === activeTimer.taskId)
    : null;

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleQuickSwitch = (accountId: string) => {
    const res = switchAccount(accountId);
    if (res.ok) {
      pushToast({ title: 'Switched account', description: 'Workspace loaded.', tone: 'success' });
      navigate('/dashboard');
    } else if (res.needsReactivation) {
      navigate(`/auth?mode=login&email=${encodeURIComponent(res.needsReactivation.email)}`);
    }
    setOpenMenu(null);
  };

  const isTrackRoute = ['/routines', '/habits', '/scheduler'].includes(location.pathname);
  const isInsightsRoute = ['/analytics', '/roaster', '/quotes'].includes(location.pathname);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 border-b border-subtle bg-surface/90 backdrop-blur-md"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-4">
          {/* Logo */}
          <Link to="/" className="shrink-0 focus-visible:rounded-xl">
            <DevTrackerLogo size="md" />
          </Link>

          {/* Calm 5-item Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            <Link
              to="/dashboard"
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                location.pathname === '/dashboard'
                  ? 'bg-brand-soft text-brand'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-raised'
              }`}
            >
              Dashboard
            </Link>

            {/* Track & Habits Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'track' ? null : 'track')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  isTrackRoute || openMenu === 'track'
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-raised'
                }`}
              >
                <span>Routines &amp; Habits</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    openMenu === 'track' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu === 'track' ? (
                <div className="absolute left-0 mt-2 w-80 rounded-2xl card-clean p-2 space-y-0.5">
                  {TRACK_MENU.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-raised transition-colors"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand shrink-0 mt-0.5">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{item.label}</p>
                          <p className="text-xs text-ink-muted">{item.desc}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Insights & AI Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'insights' ? null : 'insights')}
                className={`inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                  isInsightsRoute || openMenu === 'insights'
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-raised'
                }`}
              >
                <span>Insights &amp; AI</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${
                    openMenu === 'insights' ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu === 'insights' ? (
                <div className="absolute left-0 mt-2 w-80 rounded-2xl card-clean p-2 space-y-0.5">
                  {INSIGHTS_MENU.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-surface-raised transition-colors"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand shrink-0 mt-0.5">
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink">{item.label}</p>
                          <p className="text-xs text-ink-muted">{item.desc}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <Link
              to="/dev-lab"
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                location.pathname === '/dev-lab'
                  ? 'bg-brand-soft text-brand'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-raised'
              }`}
            >
              Dev Lab
            </Link>

            <Link
              to="/about"
              className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                location.pathname === '/about'
                  ? 'bg-brand-soft text-brand'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-raised'
              }`}
            >
              About
            </Link>
          </nav>

          {/* Calm Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {activeTimer ? (
              <button
                type="button"
                onClick={stopTaskTimer}
                title={`Stop timer for ${activeTask?.title ?? 'active task'}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft border border-brand px-3 py-1.5 text-xs font-semibold text-brand hover:opacity-90 cursor-pointer"
              >
                <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
                <span className="font-mono-code">{formatTimer(activeTimer.elapsedSeconds)}</span>
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
              aria-label="Open command search (Ctrl K)"
              title="Quick search (Ctrl+K)"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Reminder Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'bell' ? null : 'bell')}
                className="relative flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
                aria-label="Reminders"
              >
                <Bell className="h-4 w-4" />
                {enabledReminders.length > 0 ? (
                  <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-blue-600" />
                ) : null}
              </button>

              {openMenu === 'bell' ? (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl card-clean p-3.5">
                  <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-subtle">
                    <span className="text-sm font-semibold text-ink">
                      Reminders ({enabledReminders.length})
                    </span>
                    <Link to="/scheduler" className="text-xs font-medium text-brand hover:underline">
                      Manage
                    </Link>
                  </div>
                  {enabledReminders.length === 0 ? (
                    <p className="py-4 text-center text-xs text-ink-muted">No active reminders.</p>
                  ) : (
                    <ul className="space-y-2 max-h-60 overflow-y-auto">
                      {enabledReminders.slice(0, 4).map((r) => (
                        <li
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-surface-raised px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-ink truncate">{r.title}</p>
                            <p className="text-[11px] font-mono-code text-ink-muted">{r.time}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => testReminderAlert(r.title)}
                            className="shrink-0 rounded-lg bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand cursor-pointer"
                          >
                            Test
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-raised transition-colors cursor-pointer"
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div className="hidden sm:block h-5 w-px bg-[var(--border-subtle)] mx-1" />

            {/* Account or Sign In */}
            {isAuthenticated && currentUser ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === 'account' ? null : 'account')}
                  className="inline-flex items-center gap-2 rounded-full border border-subtle bg-surface pl-1 pr-2.5 py-1 hover:border-strong transition-colors cursor-pointer"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white shrink-0">
                    {currentUser.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <span className="hidden sm:inline text-xs font-semibold text-ink max-w-[100px] truncate">
                    {currentUser.name.split(' ')[0]}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
                </button>

                {openMenu === 'account' ? (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl card-clean p-2.5">
                    <div className="rounded-xl bg-surface-raised px-3.5 py-3 mb-2">
                      <p className="text-sm font-semibold text-ink">{currentUser.name}</p>
                      <p className="text-xs text-ink-muted truncate">{currentUser.email}</p>
                    </div>

                    <div className="px-2 py-1.5">
                      <p className="text-[11px] font-semibold text-ink-muted mb-1.5 flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5" /> Switch account
                      </p>
                      <div className="space-y-1">
                        {accounts
                          .filter((a) => a.id !== currentUser.id)
                          .map((acc) => (
                            <button
                              key={acc.id}
                              type="button"
                              onClick={() => handleQuickSwitch(acc.id)}
                              className="w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-surface-raised transition-colors cursor-pointer"
                            >
                              <span className="text-xs font-medium text-ink truncate">
                                {acc.name}
                              </span>
                              <span className="text-[11px] text-brand font-medium shrink-0">
                                {acc.status === 'deactivated' ? 'Paused' : 'Switch'}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="my-1.5 border-t border-subtle" />

                    <Link
                      to="/auth?mode=switch"
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-raised hover:text-ink"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-brand" /> Log on other account
                    </Link>
                    <Link
                      to="/account"
                      className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-ink-secondary hover:bg-surface-raised hover:text-ink"
                    >
                      <Settings className="h-3.5 w-3.5 text-ink-muted" /> Account settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        pushToast({ title: 'Signed out', tone: 'info' });
                        navigate('/');
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to="/auth?mode=login"
                  className="rounded-lg px-3.5 py-2 text-sm font-medium text-ink-secondary hover:text-ink transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  to="/auth?mode=signup"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 transition-colors"
                >
                  Get started
                </Link>
              </div>
            )}

            {/* Mobile menu toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="flex lg:hidden h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-surface-raised cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Clean Mobile Drawer */}
      {mobileOpen ? (
        <div className="lg:hidden border-t border-subtle bg-surface px-4 py-5 space-y-5">
          <div className="space-y-1">
            <Link
              to="/dashboard"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink hover:bg-surface-raised"
            >
              <LayoutDashboard className="h-4 w-4 text-brand" /> Dashboard
            </Link>
            {[...TRACK_MENU, ...INSIGHTS_MENU].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-secondary hover:bg-surface-raised hover:text-ink"
                >
                  <Icon className="h-4 w-4 text-brand" /> {item.label}
                </Link>
              );
            })}
            <Link
              to="/dev-lab"
              className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-secondary hover:bg-surface-raised hover:text-ink"
            >
              <Terminal className="h-4 w-4 text-brand" /> Dev Lab
            </Link>
          </div>

          {!isAuthenticated ? (
            <div className="flex gap-2 pt-3 border-t border-subtle">
              <Link
                to="/auth?mode=login"
                className="flex-1 text-center rounded-xl border border-subtle py-2.5 text-sm font-semibold text-ink"
              >
                Sign in
              </Link>
              <Link
                to="/auth?mode=signup"
                className="flex-1 text-center rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white"
              >
                Get started
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </header>
  );
}
