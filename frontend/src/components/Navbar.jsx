import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  ChevronDown,
  Database,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  Settings,
  ShieldBan,
  Sparkles,
  Square,
  User,
  UserPlus,
} from 'lucide-react';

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
  dbMode,
  activeTimer,
  activeTaskTitle,
  onStopTimer,
  activeRemindersCount,
  notifPermission,
  onRequestNotifications,
  user,
  onOpenAuth,
  onOpenAccount,
  onLogout,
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

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', count: counts?.today ?? 0, icon: LayoutDashboard },
    { id: 'tasks', label: 'Tasks', count: counts?.tasks ?? 0, icon: ListChecks },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'adopt', label: 'Adopt', count: counts?.adopt ?? 0, icon: Sparkles },
    { id: 'lose', label: 'Lose', count: counts?.lose ?? 0, icon: ShieldBan },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand Logo */}
        <button
          type="button"
          onClick={() => onChangeSection('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer shrink-0"
        >
          <div className="h-9 w-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-sm shadow-blue-600/20">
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
            <span className="font-display text-lg font-bold text-slate-900 block leading-tight">
              Dev<span className="text-blue-600">Tracker</span>
            </span>
            <p className="text-[11px] text-slate-500 leading-none mt-0.5">An AI-Based Tracker</p>
          </div>
        </button>

        {/* Center Navigation Pills (Desktop) */}
        <nav
          aria-label="Workspace sections"
          className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50/90 p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.count !== undefined ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {item.count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Right Controls + Profile Icon */}
        <div className="flex items-center gap-2 shrink-0">
          {activeTimer ? (
            <button
              type="button"
              onClick={onStopTimer}
              title={`Stop timer for ${activeTaskTitle || 'task'}`}
              className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
              <span className="font-mono-code">{formatElapsed(activeTimer.elapsedSeconds)}</span>
              <Square className="h-3 w-3 fill-current" />
            </button>
          ) : null}

          {notifPermission !== 'granted' ? (
            <button
              type="button"
              onClick={onRequestNotifications}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              title="Allow desktop alerts when task reminders fire"
            >
              <Bell className="h-3.5 w-3.5 text-blue-600" />
              <span>Alerts</span>
            </button>
          ) : (
            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-1 text-xs font-medium text-blue-700"
              title="Active task reminders armed"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="font-mono-code">{activeRemindersCount}</span>
              <span className="hidden xl:inline">armed</span>
            </span>
          )}

          <span
            className={`hidden md:inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              dbMode === 'mongodb'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-blue-200 bg-blue-50 text-blue-700'
            }`}
            title={
              dbMode === 'mongodb'
                ? 'Connected to MongoDB database'
                : 'Running via Express API (in-memory fallback until MongoDB starts)'
            }
          >
            <Database className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">
              {dbMode === 'mongodb' ? 'MongoDB' : 'Express API'}
            </span>
          </span>

          {/* Profile Icon & Complete Auth Dropdown */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              aria-label={user ? `Account menu for ${user.name}` : 'Sign in or sign up'}
              className={`inline-flex items-center gap-1.5 rounded-full border p-1 pr-2.5 text-xs font-semibold cursor-pointer transition-all ${
                user
                  ? 'border-blue-200 bg-blue-50/80 text-blue-900 hover:bg-blue-100/80'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                  user ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'
                }`}
              >
                {user ? getInitials(user.name) : <User className="h-4 w-4" />}
              </span>
              <span className="hidden sm:inline max-w-[92px] truncate">
                {user ? user.name.split(' ')[0] : 'Sign In'}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform ${
                  profileMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {profileMenuOpen ? (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl z-40"
              >
                {user ? (
                  <>
                    <div className="px-3 py-2.5 border-b border-slate-100">
                      <p className="text-xs font-bold text-slate-900 truncate">{user.name}</p>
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
                        <span>Profile &amp; Account Settings</span>
                      </button>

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
                    <div className="px-2 py-1">
                      <p className="text-xs font-bold text-slate-900">Guest Workspace</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Sign in or create an account to save your own tasks, calendar &amp; habits.
                      </p>
                    </div>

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

      {/* Tablet / Mobile Navigation Strip */}
      <div className="lg:hidden border-t border-slate-100 bg-slate-50/80 px-3 py-2">
        <div className="grid grid-cols-5 gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 px-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
