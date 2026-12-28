import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bug,
  CalendarRange,
  Code2,
  Cookie,
  CornerDownLeft,
  FileText,
  HelpCircle,
  Info,
  LayoutDashboard,
  Lightbulb,
  ListChecks,
  Mail,
  MessageSquarePlus,
  Moon,
  Newspaper,
  RefreshCw,
  Search,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Wrench,
} from 'lucide-react';
import { COMPILER_LANGUAGES } from '../data/compilerTemplates.js';

export function CommandPalette({
  isOpen,
  onClose,
  theme,
  tasks = [],
  habits = [],
  onNavigate,
  onToggleTheme,
  onOpenAccount,
  onOpenAdmin,
  onRefresh,
  isAdmin = false,
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  const items = useMemo(() => {
    const base = [
      {
        id: 'nav-dashboard',
        group: 'Navigate',
        label: 'Dashboard',
        hint: "Today's queue, quotes & AI",
        icon: LayoutDashboard,
        run: () => onNavigate({ section: 'dashboard' }),
      },
      {
        id: 'nav-tasks',
        group: 'Navigate',
        label: 'Tasks — Create Tasks',
        hint: 'Timer, daily, reminder & to-do tasks',
        icon: ListChecks,
        run: () => onNavigate({ section: 'tasks' }),
      },
      {
        id: 'nav-schedule',
        group: 'Navigate',
        label: 'Tasks — Create Schedule',
        hint: 'Color-coded daily, weekly, monthly & yearly timetable',
        icon: CalendarRange,
        run: () => onNavigate({ section: 'schedule' }),
      },
      {
        id: 'nav-analytics-tasks',
        group: 'Analytics',
        label: 'Analytics · Tasks',
        hint: 'Task scores, trends & date records',
        icon: BarChart3,
        run: () => onNavigate({ section: 'analytics', analyticsScope: 'tasks' }),
      },
      {
        id: 'nav-analytics-schedule',
        group: 'Analytics',
        label: 'Analytics · Schedule',
        hint: 'Schedule adherence & timetable records',
        icon: BarChart3,
        run: () => onNavigate({ section: 'analytics', analyticsScope: 'schedule' }),
      },
      {
        id: 'nav-analytics-adopt',
        group: 'Analytics',
        label: 'Analytics · Adopt',
        hint: 'Positive habit consistency & streaks',
        icon: BarChart3,
        run: () => onNavigate({ section: 'analytics', analyticsScope: 'adopt' }),
      },
      {
        id: 'nav-analytics-lose',
        group: 'Analytics',
        label: 'Analytics · Lose',
        hint: 'Clean discipline & slip-free ratios',
        icon: BarChart3,
        run: () => onNavigate({ section: 'analytics', analyticsScope: 'lose' }),
      },
      {
        id: 'nav-adopt',
        group: 'Habits',
        label: 'Habits — Adopt',
        hint: 'Build positive daily habits',
        icon: Sparkles,
        run: () => onNavigate({ section: 'adopt' }),
      },
      {
        id: 'nav-lose',
        group: 'Habits',
        label: 'Habits — Lose',
        hint: 'Quit bad habits & track clean days',
        icon: ShieldBan,
        run: () => onNavigate({ section: 'lose' }),
      },
      {
        id: 'nav-dev-compiler',
        group: 'Developer',
        label: 'Developer — Code Compiler',
        hint: '38 languages & live UI sandboxes',
        icon: Code2,
        run: () => onNavigate({ section: 'developer', developerTab: 'compiler' }),
      },
      {
        id: 'nav-dev-tools',
        group: 'Developer',
        label: 'Developer — Tools',
        hint: '12 built-in converters + AI & web tools directory',
        icon: Wrench,
        run: () => onNavigate({ section: 'developer', developerTab: 'tools' }),
      },
      {
        id: 'nav-dev-tips',
        group: 'Developer',
        label: 'Developer — Tips & Tricks',
        hint: 'Live video tips, languages, PC, mobile & tablet guides',
        icon: Lightbulb,
        run: () => onNavigate({ section: 'developer', developerTab: 'tips' }),
      },
      {
        id: 'nav-dev-news',
        group: 'Developer',
        label: 'Developer — Live News',
        hint: 'Tech, programming, GPUs, laptops, phones & tablets',
        icon: Newspaper,
        run: () => onNavigate({ section: 'developer', developerTab: 'news' }),
      },
      {
        id: 'act-theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: 'Toggle color theme',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'act-account',
        group: 'Actions',
        label: 'Privacy & Settings',
        hint: 'Profile, role, voice, privacy, data export & security',
        icon: Settings,
        run: onOpenAccount,
      },
      ...(isAdmin && onOpenAdmin
        ? [
            {
              id: 'act-admin',
              group: 'Actions',
              label: 'Owner Admin Panel',
              hint: 'Manage bug reports, reviews, users & Pro plans',
              icon: ShieldCheck,
              run: onOpenAdmin,
            },
          ]
        : []),
      {
        id: 'act-refresh',
        group: 'Actions',
        label: 'Sync Workspace Data',
        hint: 'Refresh tasks, habits & analytics from MongoDB',
        icon: RefreshCw,
        run: onRefresh,
      },
      { id: 'info-about', group: 'Info & Legal', label: 'About Us', icon: Info, hint: 'Mission, stack & creator', run: () => onNavigate({ section: 'info', infoPage: 'about' }) },
      { id: 'info-privacy', group: 'Info & Legal', label: 'Privacy Policy', icon: ShieldCheck, hint: 'How your data is protected', run: () => onNavigate({ section: 'info', infoPage: 'privacy-policy' }) },
      { id: 'info-cookies', group: 'Info & Legal', label: 'Cookies Policy', icon: Cookie, hint: 'Browser storage transparency', run: () => onNavigate({ section: 'info', infoPage: 'cookies' }) },
      { id: 'info-terms', group: 'Info & Legal', label: 'Terms & Conditions', icon: FileText, hint: 'Usage rules & policies', run: () => onNavigate({ section: 'info', infoPage: 'terms' }) },
      { id: 'info-report', group: 'Support', label: 'Report a Problem', icon: Bug, hint: 'Report a bug, crash, or broken feature', run: () => onNavigate({ section: 'info', infoPage: 'report' }) },
      { id: 'info-contact', group: 'Support', label: 'Contact Us', icon: Mail, hint: 'Send us a message', run: () => onNavigate({ section: 'info', infoPage: 'contact' }) },
      { id: 'info-feedback', group: 'Support', label: 'Feedback', icon: MessageSquarePlus, hint: 'Share product feedback', run: () => onNavigate({ section: 'info', infoPage: 'feedback' }) },
      { id: 'info-review', group: 'Support', label: 'Give Review', icon: Star, hint: 'Rate DevTracker', run: () => onNavigate({ section: 'info', infoPage: 'review' }) },
      { id: 'info-question', group: 'Support', label: 'Ask a Question', icon: HelpCircle, hint: 'FAQs & support questions', run: () => onNavigate({ section: 'info', infoPage: 'question' }) },
      { id: 'info-suggestion', group: 'Support', label: 'Give Suggestions', icon: Lightbulb, hint: 'Request features or new roles', run: () => onNavigate({ section: 'info', infoPage: 'suggestion' }) },
      ...COMPILER_LANGUAGES.map((lang) => ({
        id: `comp-${lang.id}`,
        group: 'Compiler',
        label: `Compiler → ${lang.label}`,
        hint: lang.defaultEngine,
        icon: Code2,
        run: () => onNavigate({ section: 'compiler', compilerLanguage: lang.id }),
      })),
    ];

    const q = query.trim().toLowerCase();
    if (!q) return base.slice(0, 18);

    const taskItems = tasks.slice(0, 20).map((t) => ({
      id: `task-${t._id}`,
      group: 'Your Tasks',
      label: t.title,
      hint: `${t.category || 'Task'} · ${t.schedule?.isScheduled ? 'Schedule' : t.taskType || 'timed'}`,
      icon: ListChecks,
      run: () => onNavigate({ section: t.schedule?.isScheduled ? 'schedule' : 'tasks' }),
    }));

    const habitItems = habits.slice(0, 15).map((h) => ({
      id: `hab-${h._id}`,
      group: 'Your Habits',
      label: h.name,
      hint: `${h.mode === 'adopt' ? 'Adopt' : 'Lose'} · ${h.streakDays || 0}d streak`,
      icon: h.mode === 'adopt' ? Sparkles : ShieldBan,
      run: () => onNavigate({ section: h.mode === 'adopt' ? 'adopt' : 'lose' }),
    }));

    return [...base, ...taskItems, ...habitItems]
      .filter((it) => `${it.label} ${it.hint} ${it.group}`.toLowerCase().includes(q))
      .slice(0, 18);
  }, [query, theme, tasks, habits, isAdmin, onNavigate, onToggleTheme, onOpenAccount, onOpenAdmin, onRefresh]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => (items.length > 0 ? (i + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => (items.length > 0 ? (i - 1 + items.length) % items.length : 0));
      } else if (e.key === 'Enter' && items[activeIdx]) {
        e.preventDefault();
        items[activeIdx].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, items, activeIdx, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="dt-backdrop-in fixed inset-0 z-50 flex items-start justify-center pt-[6dvh] sm:pt-[12dvh] px-3 sm:px-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="dt-modal-in w-full max-w-xl max-h-[86dvh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2.5 px-3.5 sm:px-4 py-3 border-b border-slate-200 shrink-0">
          <Search className="h-4 w-4 text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, compiler language, task, or action..."
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none"
          />
          <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono-code text-[10px] text-slate-500 shrink-0">
            ESC
          </kbd>
        </div>

        <div className="flex-1 min-h-0 max-h-[min(22rem,55dvh)] overflow-y-auto p-2 space-y-0.5">
          {items.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No matching commands found.</p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full rounded-xl px-3 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                    selected ? 'bg-blue-600 text-white' : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${selected ? 'text-white' : 'text-blue-600'}`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{item.label}</p>
                      <p
                        className={`text-[11px] truncate ${
                          selected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {item.hint}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-semibold shrink-0 flex items-center gap-1 ${
                      selected ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    <span>{item.group}</span>
                    {selected ? <CornerDownLeft className="h-3 w-3" /> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
          <span>Use ↑ ↓ and Enter to navigate</span>
          <span className="font-mono-code">Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}
