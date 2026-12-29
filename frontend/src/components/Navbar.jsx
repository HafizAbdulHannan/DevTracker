import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Code2,
  Download,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Square,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { resolveUserRole } from '../data/roleConfig.js';

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Navbar({
  section,
  onChangeSection,
  counts,
  theme,
  onToggleTheme,
  activeTimer,
  activeTaskTitle,
  onStopTimer,
  user,
  onOpenAuth,
  onOpenAccount,
  onOpenAdmin,
  onLogout,
  onOpenCommandPalette,
  canInstallPwa = false,
  onInstallPwa,
}) {
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [profileMenuOpen]);

  const formatElapsed = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const activeRole = resolveUserRole(user?.role);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', count: counts?.today ?? 0, icon: LayoutDashboard },
    { id: 'tasks', label: 'Tasks', count: counts?.tasks ?? 0, icon: ListChecks },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'habits', label: 'Habits', count: counts?.habits ?? 0, icon: Sparkles },
    { id: 'developer', label: activeRole.label, icon: Code2 },
  ];

  const isDark = theme === 'dark';
  const isPro = Boolean(user && (user.plan === 'pro' || user.lifetimePro || user.isAdmin));

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto max-w-7xl 2xl:max-w-[1440px] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => onChangeSection('dashboard')}
          className="group flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer shrink-0 min-w-0"
        >
          <div className="h-8 w-8 sm:h-9 sm:w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0 transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3">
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
                stroke="#FFFFFF"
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
          <div className="min-w-0">
            <span className="font-display text-base sm:text-lg font-bold text-slate-900 block leading-tight truncate">
              Dev<span className="text-blue-600">Tracker</span>
            </span>
            <p className="hidden min-[360px]:block text-[10px] sm:text-[11px] text-slate-500 leading-none mt-0.5 truncate">
              An AI-Based Tracker
            </p>
          </div>
        </button>

        {/* Center Navigation Pills (Desktop) */}
        <nav
          aria-label="Workspace sections"
          className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/90 p-1 shrink-0"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 xl:px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.count > 0 ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Active Timer (if running), Quick Cmd+K, Install PWA (if available), Dark/Light Mode, Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {user && onOpenCommandPalette ? (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Open Command Palette (Ctrl + K)"
              aria-label="Open command palette"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
            >
              <Search className="h-3.5 w-3.5" />
              <kbd className="hidden sm:inline font-mono-code text-[10px] text-slate-500">Ctrl K</kbd>
            </button>
          ) : null}

          {canInstallPwa && onInstallPwa ? (
            <button
              type="button"
              onClick={onInstallPwa}
              title="Install DevTracker as an app"
              aria-label="Install DevTracker app"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install</span>
            </button>
          ) : null}

          {activeTimer ? (
            <button
              type="button"
              onClick={onStopTimer}
              title={`Stop timer for ${activeTaskTitle || 'task'}`}
              className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-blue-200 bg-blue-50 px-2 sm:px-3 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse shrink-0" />
              <span className="font-mono-code">{formatElapsed(activeTimer.elapsedSeconds)}</span>
              <Square className="h-3 w-3 fill-current shrink-0" />
            </button>
          ) : null}

          {/* Dark Mode / Light Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white p-2 sm:px-2.5 xl:px-3 sm:py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5 text-blue-400 transition-transform duration-300 hover:rotate-45" />
                <span className="hidden sm:inline lg:hidden xl:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-blue-600 transition-transform duration-300 hover:-rotate-12" />
                <span className="hidden sm:inline lg:hidden xl:inline">Dark</span>
              </>
            )}
          </button>

          {/* Profile Icon & Complete Auth Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              aria-label={user ? `Account menu for ${user.name}` : 'Sign in or sign up'}
              title={isPro ? (user.lifetimePro ? 'Pro · Lifetime Account' : 'Pro Account') : undefined}
              className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-full p-1 pr-2 sm:pr-2.5 text-xs font-semibold cursor-pointer transition-all ${
                isPro
                  ? `dt-pro-pill-border text-blue-900 ${section === 'settings' ? 'ring-2 ring-blue-300/60' : ''}`
                  : section === 'settings'
                  ? 'border border-blue-600 bg-blue-600/10 text-blue-700 ring-1 ring-blue-300'
                  : user
                  ? 'border border-blue-200 bg-blue-50/80 text-blue-900 hover:bg-blue-100/80'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold shrink-0 ${
                  user ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'
                }`}
              >
                {user ? getInitials(user.name) : <User className="h-4 w-4" />}
              </span>
              <span className="hidden sm:inline max-w-[88px] truncate">
                {user ? user.name.split(' ')[0] : 'Sign In'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform shrink-0 ${
                  profileMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileMenuOpen ? (
              <div
                role="menu"
                className="dt-modal-in absolute right-0 mt-2 w-[min(16rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-40"
              >
                {user ? (
                  <>
                    <div className="px-3 py-2.5 border-b border-slate-100">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 truncate min-w-0">{user.name}</p>
                        {isPro ? (
                          <span
                            title={user.lifetimePro ? 'Lifetime Pro Subscription' : 'Pro Subscription'}
                            className="shrink-0 inline-flex items-center rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shadow-2xs"
                          >
                            Pro
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                      <span className="mt-1.5 inline-block rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        {user.role || 'Developer'}
                      </span>
                    </div>

                    <div className="py-1 space-y-0.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenAccount();
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 cursor-pointer"
                      >
                        <Settings className="h-3.5 w-3.5 text-slate-400" />
                        <span>Privacy &amp; Settings</span>
                      </button>

                      {user.isAdmin && onOpenAdmin ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onOpenAdmin();
                          }}
                          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                          <span>Admin Panel</span>
                        </button>
                      ) : null}

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onOpenAuth('login');
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 cursor-pointer"
                      >
                        <LogIn className="h-3.5 w-3.5 text-slate-400" />
                        <span>Switch Account</span>
                      </button>

                      {canInstallPwa && onInstallPwa ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setProfileMenuOpen(false);
                            onInstallPwa();
                          }}
                          className="sm:hidden w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Install App</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          onLogout();
                        }}
                        className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Log Out</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-1.5 space-y-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenAuth('login');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      <span>Sign In</span>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenAuth('signup');
                      }}
                      className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Create Account</span>
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* Tablet / Mobile Navigation Strip — horizontally scrollable pill rail on narrow phones, clean 5-col bar on >= 640px */}
      <div className="lg:hidden border-t border-slate-100 bg-slate-50/80 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 py-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:grid sm:grid-cols-5 sm:gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg py-1.5 px-2.5 sm:px-1.5 text-xs sm:text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.label}</span>
                {item.count > 0 ? (
                  <span
                    className={`rounded px-1 py-0.5 font-mono-code text-[10px] leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
