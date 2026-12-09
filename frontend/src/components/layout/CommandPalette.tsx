import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  Flame,
  LayoutDashboard,
  ListChecks,
  Moon,
  PlusCircle,
  Quote,
  Search,
  Settings,
  ShieldBan,
  Sun,
  Terminal,
  TrendingUp,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useTracker } from '../../context/TrackerContext';
import { useAuth } from '../../context/AuthContext';
import { generateStatRoast, speakText } from '../../utils/roastEngine';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  group: 'Navigation' | 'Actions' | 'Account';
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { currentUser } = useAuth();
  const { metrics, workspace, addRoastEntry, pushToast } = useTracker();

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const actions = useMemo<PaletteAction[]>(
    () => [
      {
        id: 'nav-dashboard',
        label: 'Dashboard',
        hint: 'Consistency rating and overview',
        group: 'Navigation',
        icon: LayoutDashboard,
        run: () => navigate('/dashboard'),
      },
      {
        id: 'nav-routines',
        label: 'Daily Routine & Time Tracker',
        hint: 'Live timer and time audit',
        group: 'Navigation',
        icon: ListChecks,
        run: () => navigate('/routines'),
      },
      {
        id: 'nav-habit-make',
        label: 'Habit Maker',
        hint: 'Build positive daily habits',
        group: 'Navigation',
        icon: PlusCircle,
        run: () => navigate('/habits?tab=make'),
      },
      {
        id: 'nav-habit-remove',
        label: 'Habit Remover',
        hint: 'Break bad habits & urge rescue',
        group: 'Navigation',
        icon: ShieldBan,
        run: () => navigate('/habits?tab=remove'),
      },
      {
        id: 'nav-scheduler',
        label: 'Scheduler & Reminders',
        hint: 'Weekly blocks and chime reminders',
        group: 'Navigation',
        icon: CalendarClock,
        run: () => navigate('/scheduler'),
      },
      {
        id: 'nav-roaster',
        label: 'AI Voice Roaster',
        hint: 'Hear voice feedback on your stats',
        group: 'Navigation',
        icon: Flame,
        run: () => navigate('/roaster'),
      },
      {
        id: 'nav-quotes',
        label: 'English & Urdu Quotes',
        hint: 'Verified quotes and Nastaliq poetry',
        group: 'Navigation',
        icon: Quote,
        run: () => navigate('/quotes'),
      },
      {
        id: 'nav-analytics',
        label: 'Visual Analytics',
        hint: 'Charts and 16-week heatmap',
        group: 'Navigation',
        icon: TrendingUp,
        run: () => navigate('/analytics'),
      },
      {
        id: 'nav-devlab',
        label: 'Developer Lab',
        hint: 'CLI, focus soundscapes, rubber duck debugger',
        group: 'Navigation',
        icon: Terminal,
        run: () => navigate('/dev-lab'),
      },
      {
        id: 'act-roast',
        label: 'Speak Instant Stats Roast',
        hint: 'Reads your lowest-time task aloud',
        group: 'Actions',
        icon: Volume2,
        run: () => {
          const result = generateStatRoast({
            userName: currentUser?.name ?? 'Developer',
            metrics,
            tasks: workspace.tasks,
            habits: workspace.habits,
            persona: 'senior-dev',
            intensity: 'savage',
            focusMode: 'lowest-task',
          });
          addRoastEntry({
            text: result.text,
            persona: 'senior-dev',
            intensity: 'savage',
            consistencyScoreAtTime: metrics.overallScore,
            lowestTaskName: result.lowestTaskName,
          });
          speakText(result.text);
          pushToast({ title: 'AI Roaster Speaking', description: result.text, tone: 'info' });
        },
      },
      {
        id: 'act-theme',
        label: `Switch to ${theme === 'light' ? 'Midnight Dark' : 'White & Blue Light'} Theme`,
        hint: 'Toggle color theme',
        group: 'Actions',
        icon: theme === 'light' ? Moon : Sun,
        run: () => toggleTheme(),
      },
      {
        id: 'acc-switch',
        label: 'Log on Another Account',
        hint: 'Switch between saved profiles',
        group: 'Account',
        icon: UserPlus,
        run: () => navigate('/auth?mode=switch'),
      },
      {
        id: 'acc-settings',
        label: 'Account Settings',
        hint: 'Profile, deactivate, or delete account',
        group: 'Account',
        icon: Settings,
        run: () => navigate('/account'),
      },
    ],
    [navigate, theme, toggleTheme, currentUser, metrics, workspace, addRoastEntry, pushToast]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q)
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 backdrop-blur-xs px-4 pt-24"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div
        className="w-full max-w-lg rounded-2xl card-clean overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-subtle px-4 py-3.5">
          <Search className="h-4 w-4 text-brand shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump anywhere or run a quick action..."
            className="w-full bg-transparent text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted hover:text-ink cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-88 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-muted">No matches found.</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface-raised transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand shrink-0">
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{item.label}</p>
                      <p className="text-xs text-ink-muted truncate">{item.hint}</p>
                    </div>
                  </div>
                  <span className="text-[11px] text-ink-muted shrink-0">{item.group}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
