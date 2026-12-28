import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarRange,
  CheckCircle2,
  Download,
  ListChecks,
  PlusSquare,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  clearStoredToken,
  createHabit,
  createTask,
  deleteHabit,
  deleteTask,
  fetchCurrentUser,
  fetchHabits,
  fetchTasks,
  getStoredToken,
  logHabitSlip,
  setStoredToken,
  setUnauthorizedHandler,
  toggleHabitCheckin,
  updateReminderPreferences,
  updateTask,
} from './services/api.js';
import { Navbar } from './components/Navbar.jsx';
import { StatsBar } from './components/StatsBar.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { TaskForm } from './components/TaskForm.jsx';
import { TaskItem } from './components/TaskItem.jsx';
import { HabitSection } from './components/HabitSection.jsx';
import { DailyRoutineSection } from './components/DailyRoutineSection.jsx';
import { DeleteTaskModal } from './components/DeleteTaskModal.jsx';
import { AuthModal } from './components/AuthModal.jsx';
import { Footer } from './components/Footer.jsx';
import { resolveUserRole } from './data/roleConfig.js';

// Lazy-loaded heavy secondary workspaces & modals for faster initial Dashboard load
const AnalyticsView = lazy(() =>
  import('./components/AnalyticsView.jsx').then((m) => ({ default: m.AnalyticsView }))
);
const ScheduleWorkspace = lazy(() =>
  import('./components/ScheduleWorkspace.jsx').then((m) => ({ default: m.ScheduleWorkspace }))
);
const DeveloperHub = lazy(() =>
  import('./components/DeveloperHub.jsx').then((m) => ({ default: m.DeveloperHub }))
);
const SettingsWorkspace = lazy(() =>
  import('./components/SettingsWorkspace.jsx').then((m) => ({ default: m.SettingsWorkspace }))
);
const AdminWorkspace = lazy(() =>
  import('./components/AdminWorkspace.jsx').then((m) => ({ default: m.AdminWorkspace }))
);
const LandingPage = lazy(() =>
  import('./components/LandingPage.jsx').then((m) => ({ default: m.LandingPage }))
);
const DailyTaskHistoryModal = lazy(() =>
  import('./components/DailyTaskHistoryModal.jsx').then((m) => ({
    default: m.DailyTaskHistoryModal,
  }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette.jsx').then((m) => ({ default: m.CommandPalette }))
);

function SectionSkeleton() {
  return (
    <div className="space-y-5" aria-label="Loading workspace">
      <div className="h-11 w-full max-w-72 rounded-2xl dt-skeleton" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 h-64 sm:h-80 rounded-2xl dt-skeleton" />
        <div className="lg:col-span-6 h-64 sm:h-80 rounded-2xl dt-skeleton" />
      </div>
    </div>
  );
}
import { playReminderChime } from './utils/chime.js';
import {
  enableBackgroundPush,
  isBackgroundPushSupported,
  syncBackgroundPushIfGranted,
} from './utils/pushNotifications.js';
import {
  evaluateDueReminder,
  formatLocalDateISO,
  getNormalizedReminder,
  getTaskStatus,
  taskAppliesToDate,
} from './utils/reminders.js';

const SECTION_META = {
  dashboard: {
    title: 'Dashboard',
    subtitle: "Today's focus queue, daily routine grid, and live AI companion.",
  },
  tasks: {
    title: 'Tasks & Schedules',
    subtitle: 'Create single tasks, custom reminders, or color-coded timetables.',
  },
  analytics: {
    title: 'Analytics',
    subtitle: 'Scores, 14-day trends, and date-by-date records across four views.',
  },
  habits: {
    title: 'Habits',
    subtitle: 'Adopt positive daily routines or quit unwanted habits with streak tracking.',
  },
  developer: {
    title: 'Developer',
    subtitle: 'Code compiler, offline developer utilities, tips & tricks, and live tech news.',
  },
  settings: {
    title: 'Privacy & Settings',
    subtitle: 'Manage your profile, role, voice preferences, notifications, privacy, data, and security.',
  },
  admin: {
    title: 'Owner Admin Panel',
    subtitle: 'Manage bug reports, community submissions, users, Pro plans, and daily AI usage.',
  },
};

const EMPTY_SUMMARY = {
  totalTasks: 0,
  activeTasks: 0,
  completedTasks: 0,
  failedTasks: 0,
  activeReminders: 0,
  totalMinutesSpent: 0,
  totalMinutesTarget: 0,
  consistencyScore: 0,
};

function getInitialTheme() {
  try {
    const saved = window.localStorage.getItem('devtracker_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

export default function App() {
  const [section, setSection] = useState('dashboard'); // 'dashboard' | 'tasks' | 'analytics' | 'habits' | 'developer' | 'settings' | 'info'
  const [habitsMode, setHabitsMode] = useState('adopt'); // 'adopt' | 'lose'
  const [developerTab, setDeveloperTab] = useState('compiler'); // 'compiler' | 'tools' | 'tips' | 'news'
  const [settingsSection, setSettingsSection] = useState('profile');
  const [theme, setTheme] = useState(getInitialTheme);

  // Auth & Profile State
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState('');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [historyTaskId, setHistoryTaskId] = useState(null);
  const [pendingDeleteTaskId, setPendingDeleteTaskId] = useState(null);
  const [deletingTask, setDeletingTask] = useState(false);
  const [tasksMode, setTasksMode] = useState('tasks'); // 'tasks' (Create Tasks) | 'schedule' (Create Schedule)
  const [taskFormTypeSeed, setTaskFormTypeSeed] = useState(null);
  const [compilerLangJump, setCompilerLangJump] = useState('');
  const [analyticsScopeJump, setAnalyticsScopeJump] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(
    () => (typeof window !== 'undefined' ? window.__devtrackerInstallPrompt || null : null)
  );
  const [isStandalonePwa, setIsStandalonePwa] = useState(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
    );
  });
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const [tasks, setTasks] = useState([]);
  const [habits, setHabits] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'daily' | 'active' | 'completed' | 'failed' | 'reminders'
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);

  // Live Task Stopwatch
  const [activeTimer, setActiveTimer] = useState(null);
  const activeTimerRef = useRef(null);
  useEffect(() => {
    activeTimerRef.current = activeTimer;
  }, [activeTimer]);

  // Live Advanced Reminder Engine State
  const [dueAlert, setDueAlert] = useState(null); // { task, reminder, triggerLabel }
  const firedRemindersRef = useRef(new Set());
  const intervalLastFiredRef = useRef(new Map());
  const sessionStartRef = useRef(Date.now());

  // Sync Dark / Light Mode with <html> and localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem('devtracker_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Global Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    if (!user) return undefined;
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user]);

  // Register Service Worker & capture native PWA Install prompt
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }
    const onBeforeInstall = (e) => {
      e.preventDefault();
      window.__devtrackerInstallPrompt = e;
      setInstallPromptEvent(e);
    };
    const onInstalled = () => {
      window.__devtrackerInstallPrompt = null;
      setInstallPromptEvent(null);
      setIsStandalonePwa(true);
      setInstallGuideOpen(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Close Install guide modal on Escape
  useEffect(() => {
    if (!installGuideOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setInstallGuideOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [installGuideOpen]);

  const handleInstallPwa = async () => {
    const promptEvt = installPromptEvent || window.__devtrackerInstallPrompt;
    if (promptEvt) {
      try {
        await promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice?.outcome === 'accepted') {
          window.__devtrackerInstallPrompt = null;
          setInstallPromptEvent(null);
        }
      } catch {
        setInstallGuideOpen(true);
      }
      return;
    }
    setInstallGuideOpen(true);
  };

  const handleOpenSettings = useCallback((targetSection = 'profile') => {
    const cleanTarget = typeof targetSection === 'string' && targetSection ? targetSection : 'profile';
    setSettingsSection(cleanTarget);
    setSection('settings');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenAdmin = useCallback(() => {
    setSection('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenInfo = useCallback(
    (pageId = 'about') => {
      const normalized = pageId === 'privacy' ? 'privacy-policy' : pageId;
      handleOpenSettings(normalized);
    },
    [handleOpenSettings]
  );

  const handleSmartNavigate = useCallback(
    ({ section: target, analyticsScope, compilerLanguage, developerTab: nextDevTab, infoPage: nextInfoPage } = {}) => {
      if (!target) return;
      if (target === 'schedule') {
        setSection('tasks');
        setTasksMode('schedule');
        return;
      }
      if (target === 'tasks') {
        setSection('tasks');
        setTasksMode('tasks');
        return;
      }
      if (target === 'analytics') {
        if (analyticsScope) setAnalyticsScopeJump(analyticsScope);
        setSection('analytics');
        return;
      }
      if (target === 'adopt' || target === 'lose') {
        setHabitsMode(target);
        setSection('habits');
        return;
      }
      if (target === 'habits') {
        setSection('habits');
        return;
      }
      if (target === 'compiler') {
        if (compilerLanguage) setCompilerLangJump(compilerLanguage);
        setDeveloperTab('compiler');
        setSection('developer');
        return;
      }
      if (target === 'developer') {
        if (nextDevTab) setDeveloperTab(nextDevTab);
        if (compilerLanguage) setCompilerLangJump(compilerLanguage);
        setSection('developer');
        return;
      }
      if (target === 'settings') {
        handleOpenSettings();
        return;
      }
      if (target === 'info') {
        handleOpenInfo(nextInfoPage || 'about');
        return;
      }
      setSection(target);
    },
    [handleOpenSettings, handleOpenInfo]
  );

  const resetWorkspaceState = useCallback(() => {
    setTasks([]);
    setHabits([]);
    setSummary(EMPTY_SUMMARY);
    setActiveTimer(null);
    setDueAlert(null);
    setHistoryTaskId(null);
    setError('');
    setStatusNotice('');
    setSection('dashboard');
    firedRemindersRef.current.clear();
    intervalLastFiredRef.current.clear();
  }, []);

  const loadAll = useCallback(async () => {
    if (!getStoredToken()) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError('');
      const [tasksRes, habitsRes] = await Promise.all([fetchTasks(), fetchHabits()]);
      setTasks(tasksRes.tasks || []);
      if (tasksRes.summary) setSummary(tasksRes.summary);
      setHabits(habitsRes.habits || []);
      setCalendarRefreshKey((k) => k + 1);
    } catch (err) {
      if (err?.status !== 401) {
        setError(err.message || 'Could not reach DevTracker server.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Automatically lock workspace if any API response returns 401 Unauthorized
  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      clearStoredToken();
      setUser(null);
      resetWorkspaceState();
      setAuthNotice(msg || 'Your session expired. Please login to continue.');
    });
    return () => setUnauthorizedHandler(null);
  }, [resetWorkspaceState]);

  // Restore saved auth session (or handle OAuth callback token in URL) on startup
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const params = new URLSearchParams(window.location.search);
      const oauthToken = params.get('oauth_token');
      const oauthProvider = params.get('oauth_provider');
      const oauthError = params.get('oauth_error');

      if (oauthToken || oauthError) {
        window.history.replaceState({}, document.title, window.location.pathname || '/');
      }

      if (oauthError && mounted) {
        setAuthNotice(oauthError);
      }

      if (oauthToken) {
        setStoredToken(oauthToken);
      }

      const token = oauthToken || getStoredToken();
      if (token) {
        try {
          const res = await fetchCurrentUser();
          if (mounted && res?.user) {
            setUser(res.user);
            if (oauthProvider) {
              setStatusNotice(`Signed in with ${oauthProvider === 'github' ? 'GitHub' : 'Google'} as ${res.user.email}.`);
            }
            setAuthChecked(true);
            const localTz = Intl?.DateTimeFormat?.().resolvedOptions?.().timeZone || '';
            if (localTz && res.user.timezone !== localTz) {
              void updateReminderPreferences({ timezone: localTz }).catch(() => {});
            }
            void syncBackgroundPushIfGranted();
            await loadAll();
            return;
          }
        } catch {
          clearStoredToken();
          if (mounted) {
            setUser(null);
            resetWorkspaceState();
          }
        }
      }
      if (mounted) {
        setAuthChecked(true);
        setLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadAll, resetWorkspaceState]);

  // Live stopwatch ticker
  useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => {
      setActiveTimer((prev) =>
        prev ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : null
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [Boolean(activeTimer)]);

  // Live background watcher for clock-time & interval task reminders
  useEffect(() => {
    if (!user) return undefined;
    const checkDueReminders = () => {
      const now = new Date();
      for (const task of tasks) {
        const hit = evaluateDueReminder(
          task,
          now,
          firedRemindersRef.current,
          intervalLastFiredRef.current,
          sessionStartRef.current
        );
        if (!hit) continue;

        if (hit.reminder.sound !== false) {
          playReminderChime();
        }
        setDueAlert(hit);

        if (
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(`DevTracker · ${hit.triggerLabel}`, {
            body: `Time to complete: ${task.title}`,
          });
        }
        break;
      }
    };

    checkDueReminders();
    const id = window.setInterval(checkDueReminders, 15000);
    return () => window.clearInterval(id);
  }, [tasks, user]);

  // Auth Handlers
  const handleOpenAuth = (mode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = async ({ token, user: signedInUser }) => {
    setStoredToken(token);
    resetWorkspaceState();
    setAuthNotice('');
    setUser(signedInUser);
    setStatusNotice(`Signed in as ${signedInUser.name} (${signedInUser.email}).`);
    void syncBackgroundPushIfGranted();
    await loadAll();
  };

  const handleEnableBackgroundPushBanner = async () => {
    try {
      const res = await enableBackgroundPush();
      setUser((prev) =>
        prev ? { ...prev, pushSubscriptionsCount: res.pushSubscriptionsCount } : prev
      );
      setStatusNotice(
        'Background push enabled! Task reminders will notify you even when the browser is closed.'
      );
    } catch (err) {
      setError(err.message || 'Could not enable background push notifications.');
    }
  };

  const handleProfileUpdated = ({ token, user: updatedUser }) => {
    if (token) setStoredToken(token);
    setUser(updatedUser);
  };

  const handleLogout = () => {
    clearStoredToken();
    setUser(null);
    resetWorkspaceState();
    setAuthNotice('You have signed out. Please login to continue.');
  };

  const handleAccountClosed = (msg) => {
    clearStoredToken();
    setUser(null);
    resetWorkspaceState();
    setAuthNotice(msg || 'Please login to continue.');
  };

  const handleOpenTasksTab = (targetFilter = 'all') => {
    setTasksMode('tasks');
    setFilter(targetFilter);
    if (['timed', 'daily', 'reminder', 'task'].includes(targetFilter)) {
      setTaskFormTypeSeed({ type: targetFilter, nonce: Date.now() });
    }
    setSection('tasks');
  };

  // Task CRUD & Lifecycle Handlers
  const handleAddTask = async (payload) => {
    try {
      setSubmitting(true);
      await createTask(payload);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleComplete = async (task) => {
    const currentlyCompleted = getTaskStatus(task) === 'completed';
    const nextStatus = currentlyCompleted ? 'active' : 'completed';

    let extraMinutes = 0;
    if (!currentlyCompleted && activeTimerRef.current?.taskId === task._id) {
      extraMinutes = Math.round(activeTimerRef.current.elapsedSeconds / 60);
      setActiveTimer(null);
    }

    try {
      await updateTask(task._id, {
        status: nextStatus,
        completed: nextStatus === 'completed',
        ...(extraMinutes > 0 ? { addMinutes: extraMinutes } : {}),
      });
      if (dueAlert?.task?._id === task._id && nextStatus === 'completed') {
        setDueAlert(null);
      }
      if (nextStatus === 'completed' && section === 'dashboard') {
        setStatusNotice(`"${task.title}" completed and moved to Tasks → Completed.`);
      }
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleMarkFailed = async (task) => {
    let extraMinutes = 0;
    if (activeTimerRef.current?.taskId === task._id) {
      extraMinutes = Math.round(activeTimerRef.current.elapsedSeconds / 60);
      setActiveTimer(null);
    }
    if (dueAlert?.task?._id === task._id) {
      setDueAlert(null);
    }

    try {
      await updateTask(task._id, {
        status: 'failed',
        completed: false,
        ...(extraMinutes > 0 ? { addMinutes: extraMinutes } : {}),
      });
      setStatusNotice(`"${task.title}" marked as Failed and moved to Tasks → Failed.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRestoreTask = async (task) => {
    try {
      await updateTask(task._id, {
        status: 'active',
        completed: false,
        scheduledDate: formatLocalDateISO(),
      });
      setStatusNotice(`"${task.title}" moved back to Today's Dashboard.`);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleToggleTaskDate = async (taskId, isoDate) => {
    try {
      await updateTask(taskId, { toggleDate: isoDate });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSetTaskDateStatus = async (taskId, date, state) => {
    try {
      await updateTask(taskId, { dateStatus: { date, state } });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMinutes = async (taskId, minutes) => {
    try {
      await updateTask(taskId, { addMinutes: minutes });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateReminder = async (taskId, payload) => {
    try {
      await updateTask(taskId, payload);
      intervalLastFiredRef.current.set(taskId, Date.now());
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSnoozeDueReminder = async (minutes = 10) => {
    if (!dueAlert?.task) return;
    const { task, reminder } = dueAlert;
    setDueAlert(null);

    if (reminder.type === 'interval') {
      const intervalMs = Math.max(1, Number(reminder.intervalHours) || 2) * 3600 * 1000;
      intervalLastFiredRef.current.set(
        task._id,
        Date.now() - Math.max(0, intervalMs - minutes * 60000)
      );
      return;
    }

    const next = new Date(Date.now() + minutes * 60000);
    const nextHHMM = `${String(next.getHours()).padStart(2, '0')}:${String(
      next.getMinutes()
    ).padStart(2, '0')}`;
    await handleUpdateReminder(task._id, {
      reminder: {
        ...reminder,
        enabled: true,
        time: nextHHMM,
      },
    });
  };

  const handleStopTimer = async () => {
    const running = activeTimerRef.current;
    if (!running) return;
    setActiveTimer(null);
    const earnedMinutes = Math.max(1, Math.round(running.elapsedSeconds / 60));
    await handleAddMinutes(running.taskId, earnedMinutes);
  };

  const handleStartTimer = async (taskId) => {
    if (activeTimerRef.current && activeTimerRef.current.taskId !== taskId) {
      await handleStopTimer();
    }
    setActiveTimer({ taskId, elapsedSeconds: 0 });
  };

  const handleDeleteTask = (taskId) => {
    setPendingDeleteTaskId(taskId);
  };

  const handleConfirmDeleteTask = async () => {
    const taskId = pendingDeleteTaskId;
    if (!taskId) return;

    if (activeTimerRef.current?.taskId === taskId) {
      setActiveTimer(null);
    }
    if (dueAlert?.task?._id === taskId) {
      setDueAlert(null);
    }
    if (historyTaskId === taskId) {
      setHistoryTaskId(null);
    }

    try {
      setDeletingTask(true);
      await deleteTask(taskId);
      setPendingDeleteTaskId(null);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingTask(false);
    }
  };

  // Habit CRUD Handlers
  const handleAddHabit = async (payload) => {
    try {
      setSubmitting(true);
      await createHabit(payload);
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleHabitCheckin = async (habitId, date) => {
    try {
      await toggleHabitCheckin(habitId, date);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleLogHabitSlip = async (habitId) => {
    try {
      await logHabitSlip(habitId);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteHabit = async (habitId) => {
    try {
      await deleteHabit(habitId);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  };

  const todayISO = formatLocalDateISO();
  const yesterdayISO = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return formatLocalDateISO(d);
  }, [todayISO]);

  const todayTasksAll = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.taskType !== 'daily' &&
          (taskAppliesToDate(t, todayISO) || (t.failedDates || []).includes(todayISO))
      ),
    [tasks, todayISO]
  );

  const dailyTasksList = useMemo(
    () => tasks.filter((t) => t.taskType === 'daily'),
    [tasks]
  );

  const todayActiveCount = useMemo(
    () =>
      todayTasksAll.filter((t) => getTaskStatus(t) === 'active').length +
      dailyTasksList.filter(
        (t) =>
          !(t.completedDates || []).includes(todayISO) &&
          !(t.failedDates || []).includes(todayISO)
      ).length,
    [todayTasksAll, dailyTasksList, todayISO]
  );

  // Dashboard KPI Summary: strictly Today's Timer Tasks + Daily Routine Tasks + Yesterday's Consistency
  const todaySummary = useMemo(() => {
    const timedTotal = todayTasksAll.length;
    const timedCompleted = todayTasksAll.filter((t) => getTaskStatus(t) === 'completed').length;
    const timedFailed = todayTasksAll.filter((t) => getTaskStatus(t) === 'failed').length;

    const dailyTotal = dailyTasksList.length;
    const dailyCompleted = dailyTasksList.filter((t) =>
      (t.completedDates || []).includes(todayISO)
    ).length;
    const dailyFailed = dailyTasksList.filter(
      (t) =>
        !(t.completedDates || []).includes(todayISO) && (t.failedDates || []).includes(todayISO)
    ).length;

    const totalTasks = timedTotal + dailyTotal;
    const completedTasks = timedCompleted + dailyCompleted;
    const failedTasks = timedFailed + dailyFailed;

    const activeReminders = [...todayTasksAll, ...dailyTasksList].filter(
      (t) => getTaskStatus(t) === 'active' && getNormalizedReminder(t).enabled
    ).length;

    const totalMinutesTarget = todayTasksAll.reduce(
      (sum, t) => sum + (Number(t.targetMinutes) || 0),
      0
    );
    const liveExtraMinutes =
      activeTimer && todayTasksAll.some((t) => t._id === activeTimer.taskId)
        ? activeTimer.elapsedSeconds / 60
        : 0;
    const totalMinutesSpent = Math.round(
      todayTasksAll.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0) + liveExtraMinutes
    );

    const completionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
    const timeRatio =
      totalMinutesTarget > 0 ? Math.min(1, totalMinutesSpent / totalMinutesTarget) : 0;
    const consistencyScore =
      totalTasks > 0 && completedTasks === totalTasks
        ? 100
        : Math.round((completionRatio * 0.75 + timeRatio * 0.25) * 100);

    // Yesterday's consistency across yesterday's timer + daily routine tasks
    const yesterdayApplicable = tasks.filter((t) => taskAppliesToDate(t, yesterdayISO));
    const yesterdayCompleted = yesterdayApplicable.filter((t) =>
      (t.completedDates || []).includes(yesterdayISO)
    ).length;
    const yesterdayConsistency =
      yesterdayApplicable.length > 0
        ? Math.round((yesterdayCompleted / yesterdayApplicable.length) * 100)
        : 0;

    return {
      totalTasks,
      completedTasks,
      failedTasks,
      activeReminders,
      totalMinutesSpent,
      totalMinutesTarget,
      consistencyScore,
      yesterdayConsistency,
      yesterdayCompleted,
      yesterdayTotal: yesterdayApplicable.length,
    };
  }, [todayTasksAll, dailyTasksList, tasks, todayISO, yesterdayISO, activeTimer]);

  const timedTasksCount = useMemo(
    () => tasks.filter((t) => !t.taskType || t.taskType === 'timed').length,
    [tasks]
  );
  const reminderTypeTasksCount = useMemo(
    () => tasks.filter((t) => t.taskType === 'reminder').length,
    [tasks]
  );
  const simpleTasksCount = useMemo(
    () => tasks.filter((t) => t.taskType === 'task').length,
    [tasks]
  );
  const activeTasksCount = useMemo(
    () => tasks.filter((t) => t.taskType !== 'daily' && getTaskStatus(t) === 'active').length,
    [tasks]
  );
  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.taskType !== 'daily' && getTaskStatus(t) === 'completed').length,
    [tasks]
  );
  const failedTasksCount = useMemo(
    () => tasks.filter((t) => t.taskType !== 'daily' && getTaskStatus(t) === 'failed').length,
    [tasks]
  );
  const dailyTasksCount = dailyTasksList.length;
  const activeRemindersCount = useMemo(
    () =>
      tasks.filter((t) => getTaskStatus(t) === 'active' && getNormalizedReminder(t).enabled).length,
    [tasks]
  );
  const existingCategories = useMemo(
    () => [...new Set(tasks.map((t) => t.category).filter(Boolean))],
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const st = getTaskStatus(t);
      const rem = getNormalizedReminder(t);
      const isDaily = t.taskType === 'daily';
      const isTimed = !t.taskType || t.taskType === 'timed';
      if (filter === 'timed' && !isTimed) return false;
      if (filter === 'daily' && !isDaily) return false;
      if (filter === 'reminder' && t.taskType !== 'reminder') return false;
      if (filter === 'task' && t.taskType !== 'task') return false;
      if (filter === 'active' && (isDaily || st !== 'active')) return false;
      if (filter === 'completed' && (isDaily || st !== 'completed')) return false;
      if (filter === 'failed' && (isDaily || st !== 'failed')) return false;
      if (filter === 'reminders' && !(rem.enabled && st === 'active')) return false;
      if (filter === 'all' && isDaily) return false;
      if (priorityFilter !== 'all' && (t.priority || 'medium') !== priorityFilter) return false;
      if (q && !`${t.title} ${t.category} ${t.priority || ''} ${t.taskType || ''} ${st}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, priorityFilter, search]);

  const historyTask = useMemo(
    () => (historyTaskId ? tasks.find((t) => t._id === historyTaskId) || null : null),
    [historyTaskId, tasks]
  );

  const pendingDeleteTask = useMemo(
    () => (pendingDeleteTaskId ? tasks.find((t) => t._id === pendingDeleteTaskId) || null : null),
    [pendingDeleteTaskId, tasks]
  );

  const adoptCount = useMemo(() => habits.filter((h) => h.mode === 'adopt').length, [habits]);
  const loseCount = useMemo(() => habits.filter((h) => h.mode === 'lose').length, [habits]);

  const activeTaskTitle = activeTimer
    ? tasks.find((t) => t._id === activeTimer.taskId)?.title
    : '';

  const activeRole = resolveUserRole(user?.role);
  const pageMeta =
    section === 'developer'
      ? { title: activeRole.label, subtitle: activeRole.tagline }
      : SECTION_META[section] || SECTION_META.dashboard;

  const isLocked = !user;

  if (authChecked && isLocked) {
    return (
      <div className="min-h-[100dvh] bg-slate-50 text-slate-900">
        <Suspense fallback={<SectionSkeleton />}>
          <LandingPage
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onOpenAuth={handleOpenAuth}
            notice={authNotice}
            canInstallPwa={!isStandalonePwa}
            onInstallPwa={handleInstallPwa}
          />
        </Suspense>

        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onClose={() => setAuthModalOpen(false)}
          onAuthSuccess={handleAuthSuccess}
        />

        {installGuideOpen ? (
          <div
            className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) setInstallGuideOpen(false);
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Install DevTracker app"
          >
            <div className="dt-modal-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
                    <Download className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">Install DevTracker</h2>
                    <p className="text-xs text-slate-500">Add DevTracker to your desktop or home screen.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInstallGuideOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-2.5 text-xs text-slate-600">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                  <p className="font-semibold text-slate-900">Chrome / Edge (Desktop)</p>
                  <p>Click the install icon in the right side of the address bar, or open menu → Save and share → Install DevTracker.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                  <p className="font-semibold text-slate-900">Android (Chrome)</p>
                  <p>Tap the three-dot menu → Install app or Add to Home screen.</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                  <p className="font-semibold text-slate-900">iPhone / iPad (Safari)</p>
                  <p>Tap the Share button → Add to Home Screen → Add.</p>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setInstallGuideOpen(false)}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] bg-slate-50 text-slate-900">
      <div className="min-h-[100dvh] flex flex-col bg-slate-50 text-slate-900">
        <Navbar
          section={section}
          onChangeSection={setSection}
          counts={{
            today: todayActiveCount,
            tasks: tasks.length,
            habits: adoptCount + loseCount,
          }}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          activeTimer={activeTimer}
          activeTaskTitle={activeTaskTitle}
          onStopTimer={handleStopTimer}
          user={user}
          onOpenAuth={handleOpenAuth}
          onOpenAccount={handleOpenSettings}
          onOpenAdmin={handleOpenAdmin}
          onLogout={handleLogout}
          onOpenCommandPalette={() => setCommandOpen(true)}
          canInstallPwa={!isStandalonePwa}
          onInstallPwa={handleInstallPwa}
        />

      <main className="dt-main-shell flex-1 mx-auto w-full max-w-7xl 2xl:max-w-[1440px] pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 py-5 sm:py-8 lg:py-10 space-y-6 sm:space-y-8 min-w-0">
        {/* Contextual Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
          <div className="space-y-1 sm:space-y-1.5 min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-900">
              {pageMeta.title}
            </h1>
            <p className="text-xs sm:text-sm md:text-[15px] text-slate-500 max-w-2xl">{pageMeta.subtitle}</p>
          </div>

          {section === 'tasks' ? (
            <button
              type="button"
              onClick={() => setSection('analytics')}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-600" />
              <span>Open Analytics</span>
            </button>
          ) : section === 'analytics' || section === 'settings' || section === 'admin' ? (
            <button
              type="button"
              onClick={() => setSection('dashboard')}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
            >
              <ListChecks className="h-3.5 w-3.5 text-blue-600" />
              <span>Back to Dashboard</span>
            </button>
          ) : null}
        </div>

        {/* Status Notice Banner */}
        {statusNotice ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 text-xs text-blue-800">
            <span>{statusNotice}</span>
            <button
              type="button"
              onClick={() => setStatusNotice('')}
              className="rounded-lg p-1 text-blue-500 hover:text-blue-800 cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {/* Background Push Prompt (only shown when user has armed reminders & push isn't registered yet) */}
        {user &&
        activeRemindersCount > 0 &&
        (user.pushSubscriptionsCount || 0) === 0 &&
        isBackgroundPushSupported() ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs text-blue-900">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-blue-600 shrink-0" />
              <span>
                Enable <strong>Background Push</strong> so your {activeRemindersCount} reminder(s)
                alert you even when the browser is closed.
              </span>
            </div>
            <button
              type="button"
              onClick={handleEnableBackgroundPushBanner}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shrink-0"
            >
              Enable Background Push
            </button>
          </div>
        ) : null}

        {/* Live Due Reminder Alert Banner */}
        {dueAlert ? (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-blue-700">
                  Reminder Triggered · {dueAlert.triggerLabel}
                </p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">
                  Time to complete: {dueAlert.task.title}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleComplete(dueAlert.task)}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Complete
              </button>
              <button
                type="button"
                onClick={() => handleSnoozeDueReminder(10)}
                className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                Snooze +10m
              </button>
              <button
                type="button"
                onClick={() => setDueAlert(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Dismiss reminder alert"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Summary KPI Cards: Dashboard & Habits only */}
        {section === 'dashboard' ? (
          <StatsBar summary={todaySummary} isDashboard loading={loading} />
        ) : section === 'habits' ? (
          <StatsBar
            loading={loading}
            summary={{
              ...summary,
              activeReminders: activeRemindersCount,
              failedTasks: failedTasksCount,
            }}
          />
        ) : null}

        {/* Error Banner */}
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadAll}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 font-semibold hover:bg-rose-100 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : null}

        {/* VIEW 0: DASHBOARD (DROPDOWN: TIMER TASKS | DAILY ROUTINE TASKS) */}
        {section === 'dashboard' ? (
          <DashboardView
            user={user}
            isAuthenticated={Boolean(user)}
            tasks={tasks}
            loading={loading}
            activeTimer={activeTimer}
            onToggleComplete={handleToggleComplete}
            onSetDateStatus={handleSetTaskDateStatus}
            onInspectHistory={(task) => setHistoryTaskId(task._id)}
            onMarkFailed={handleMarkFailed}
            onRestoreTask={handleRestoreTask}
            onAddMinutes={handleAddMinutes}
            onUpdateReminder={handleUpdateReminder}
            onStartTimer={handleStartTimer}
            onStopTimer={handleStopTimer}
            onDelete={handleDeleteTask}
            onOpenTasksTab={handleOpenTasksTab}
            onWorkspaceMutated={loadAll}
            onNavigate={handleSmartNavigate}
          />
        ) : null}

        {/* VIEW 1: TASKS TAB -> Top Switcher: Create Tasks | Create Schedule */}
        {section === 'tasks' ? (
          <div className="space-y-5">
            {/* Primary 2-Option Mode Switcher: Create Tasks | Create Schedule */}
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs w-full sm:max-w-md">
              <button
                type="button"
                onClick={() => setTasksMode('tasks')}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2 sm:py-2.5 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                  tasksMode === 'tasks'
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <PlusSquare className="h-4 w-4 shrink-0" />
                <span className="truncate">Create Tasks</span>
              </button>

              <button
                type="button"
                onClick={() => setTasksMode('schedule')}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl py-2 sm:py-2.5 px-2.5 sm:px-4 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                  tasksMode === 'schedule'
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <CalendarRange className="h-4 w-4 shrink-0" />
                <span className="truncate">Create Schedule</span>
              </button>
            </div>

            {tasksMode === 'schedule' ? (
              <Suspense fallback={<SectionSkeleton />}>
                <ScheduleWorkspace
                  tasks={tasks}
                  submitting={submitting}
                  existingCategories={existingCategories}
                  preferences={user?.preferences}
                  onAddTask={handleAddTask}
                  onToggleComplete={handleToggleComplete}
                  onDelete={handleDeleteTask}
                />
              </Suspense>
            ) : (
              <>
                <TaskForm
                  onAddTask={handleAddTask}
                  submitting={submitting}
                  existingCategories={existingCategories}
                  taskTypeSeed={taskFormTypeSeed}
                  defaultFocusMinutes={user?.preferences?.defaultFocusMinutes || 30}
                  timeFormat={user?.preferences?.timeFormat || '12h'}
                />

                {/* Clean Filter & Search Toolbar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 min-w-0">
                  <div className="flex flex-nowrap overflow-x-auto no-scrollbar max-w-full sm:inline-flex sm:flex-wrap rounded-xl border border-slate-200 bg-white p-1 self-stretch sm:self-start gap-0.5">
                    {[
                      { id: 'all', label: `All (${tasks.length - dailyTasksCount})` },
                      { id: 'timed', label: `Timer (${timedTasksCount})` },
                      { id: 'daily', label: `Daily (${dailyTasksCount})` },
                      { id: 'reminder', label: `Reminder (${reminderTypeTasksCount})` },
                      { id: 'task', label: `Todo (${simpleTasksCount})` },
                      { id: 'active', label: `Active (${activeTasksCount})` },
                      { id: 'completed', label: `Completed (${completedTasksCount})` },
                      { id: 'failed', label: `Failed (${failedTasksCount})`, danger: true },
                      { id: 'reminders', label: `Armed (${activeRemindersCount})` },
                    ].map((tab) => {
                      const isActive = filter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setFilter(tab.id)}
                          className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                            isActive
                              ? tab.danger
                                ? 'bg-rose-600 text-white'
                                : 'bg-blue-600 text-white'
                              : tab.danger && failedTasksCount > 0
                              ? 'text-rose-600 hover:bg-rose-50'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-col min-[420px]:flex-row items-stretch min-[420px]:items-center gap-2 w-full lg:w-auto">
                    <select
                      value={priorityFilter}
                      onChange={(e) => setPriorityFilter(e.target.value)}
                      aria-label="Filter by priority"
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none min-w-0"
                    >
                      <option value="all">All Priorities</option>
                      <option value="high">High Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="low">Low Priority</option>
                    </select>

                    <div className="relative flex-1 sm:w-56 min-w-0">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search tasks..."
                        className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {loading ? (
                  <div className="space-y-3" aria-label="Loading tasks">
                    {[0, 1, 2].map((n) => (
                      <div key={n} className="rounded-2xl card-clean p-5 space-y-3">
                        <div className="flex items-center justify-between gap-4">
                          <div className="h-4 w-56 rounded dt-skeleton" />
                          <div className="h-7 w-24 rounded-lg dt-skeleton" />
                        </div>
                        <div className="h-2 w-full rounded-full dt-skeleton" />
                      </div>
                    ))}
                  </div>
                ) : filter === 'daily' ? (
                  <DailyRoutineSection
                    dailyTasks={visibleTasks}
                    onSetDateStatus={handleSetTaskDateStatus}
                    onInspectHistory={(task) => setHistoryTaskId(task._id)}
                    onDelete={handleDeleteTask}
                  />
                ) : visibleTasks.length === 0 ? (
                  <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
                    {filter === 'failed'
                      ? 'No failed tasks. Keep up the consistency!'
                      : filter === 'completed'
                      ? 'No completed tasks yet. Finish a task on the Dashboard to see it here.'
                      : 'No tasks match this filter. Add a task above or clear your search.'}
                  </div>
                ) : (
                  <section className="space-y-3">
                    {visibleTasks.map((task) => {
                      const running = activeTimer?.taskId === task._id;
                      return (
                        <TaskItem
                          key={task._id}
                          task={task}
                          timeFormat={user?.preferences?.timeFormat || '12h'}
                          isRunning={running}
                          elapsedSeconds={running ? activeTimer.elapsedSeconds : 0}
                          onToggleComplete={handleToggleComplete}
                          onMarkFailed={handleMarkFailed}
                          onRestoreTask={handleRestoreTask}
                          onAddMinutes={handleAddMinutes}
                          onUpdateReminder={handleUpdateReminder}
                          onStartTimer={handleStartTimer}
                          onStopTimer={handleStopTimer}
                          onDelete={handleDeleteTask}
                        />
                      );
                    })}
                  </section>
                )}
              </>
            )}
          </div>
        ) : null}

        {/* VIEW 2: ANALYTICS & DATE-BASED RECORDS (Lazy-loaded) */}
        {section === 'analytics' ? (
          <Suspense fallback={<SectionSkeleton />}>
            <AnalyticsView
              tasks={tasks}
              habits={habits}
              refreshKey={calendarRefreshKey}
              initialScope={analyticsScopeJump}
              weekStartsOn={user?.preferences?.weekStartsOn || 'monday'}
              userName={user?.name || ''}
              onToggleTaskDate={handleToggleTaskDate}
              onToggleHabitDate={handleToggleHabitCheckin}
            />
          </Suspense>
        ) : null}

        {/* VIEW 3: UNIFIED HABITS (ADOPT | LOSE) */}
        {section === 'habits' ? (
          <HabitSection
            mode={habitsMode}
            onChangeMode={setHabitsMode}
            habits={habits}
            loading={loading}
            submitting={submitting}
            onAddHabit={handleAddHabit}
            onToggleCheckin={handleToggleHabitCheckin}
            onLogSlip={handleLogHabitSlip}
            onDeleteHabit={handleDeleteHabit}
          />
        ) : null}

        {/* VIEW 4: ROLE HUB — DEVELOPER (Compiler | Tools | Tips & Tricks | Live News) */}
        {section === 'developer' ? (
          <Suspense fallback={<SectionSkeleton />}>
            <DeveloperHub
              initialTab={developerTab}
              initialLanguage={compilerLangJump}
              isAuthenticated={Boolean(user)}
              rememberDrafts={user?.preferences?.rememberCompilerDrafts !== false}
              onRequestAuth={handleOpenAuth}
            />
          </Suspense>
        ) : null}

        {/* VIEW 5: FULL-SCREEN PRIVACY, SETTINGS, SUPPORT, REPORT & LEGAL (Under Header) */}
        {section === 'settings' && user ? (
          <Suspense fallback={<SectionSkeleton />}>
            <SettingsWorkspace
              user={user}
              theme={theme}
              initialSection={settingsSection}
              onToggleTheme={handleToggleTheme}
              onProfileUpdated={handleProfileUpdated}
              onSwitchAccount={() => handleOpenAuth('login')}
              onAccountClosed={handleAccountClosed}
            />
          </Suspense>
        ) : null}

        {/* VIEW 6: OWNER ADMIN PANEL (Protected: user.isAdmin only) */}
        {section === 'admin' && user?.isAdmin ? (
          <Suspense fallback={<SectionSkeleton />}>
            <AdminWorkspace currentUser={user} />
          </Suspense>
        ) : null}
      </main>

      <Footer onOpenInfo={handleOpenInfo} onOpenSettings={() => handleOpenSettings('profile')} />
      </div>

      {/* Switch Account Modal when already signed in */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Full History Modal Since Task Creation (Lazy-loaded) */}
      {historyTask ? (
        <Suspense fallback={null}>
          <DailyTaskHistoryModal
            task={historyTask}
            onClose={() => setHistoryTaskId(null)}
            onSetDateStatus={handleSetTaskDateStatus}
          />
        </Suspense>
      ) : null}

      {/* Delete Task Analytics Warning Confirmation Modal (Yes / No) */}
      <DeleteTaskModal
        task={pendingDeleteTask}
        deleting={deletingTask}
        onCancel={() => setPendingDeleteTaskId(null)}
        onConfirm={handleConfirmDeleteTask}
      />

      {/* Developer Command Palette (Ctrl+K, Lazy-loaded) */}
      {commandOpen && user ? (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={commandOpen}
            onClose={() => setCommandOpen(false)}
            theme={theme}
            tasks={tasks}
            habits={habits}
            onNavigate={handleSmartNavigate}
            onToggleTheme={handleToggleTheme}
            onOpenAccount={handleOpenSettings}
            onOpenAdmin={handleOpenAdmin}
            isAdmin={Boolean(user?.isAdmin)}
            onRefresh={loadAll}
          />
        </Suspense>
      ) : null}

      {/* PWA Install Guide Modal (shown when browser did not emit native prompt yet) */}
      {installGuideOpen ? (
        <div
          className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInstallGuideOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label="Install DevTracker app"
        >
          <div className="dt-modal-in w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
                  <Download className="h-4.5 w-4.5" />
                </span>
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Install DevTracker
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add DevTracker to your desktop or home screen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInstallGuideOpen(false)}
                aria-label="Close install guide"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <p className="font-semibold text-slate-900">Chrome / Edge (Desktop)</p>
                <p>Click the install icon in the right side of the address bar, or open menu → Save and share → Install DevTracker.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <p className="font-semibold text-slate-900">Android (Chrome)</p>
                <p>Tap the three-dot menu → Install app or Add to Home screen.</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <p className="font-semibold text-slate-900">iPhone / iPad (Safari)</p>
                <p>Tap the Share button → Add to Home Screen → Add.</p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInstallGuideOpen(false)}
                className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
