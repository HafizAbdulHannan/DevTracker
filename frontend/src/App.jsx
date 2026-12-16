import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  CheckCircle2,
  ListChecks,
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
  toggleHabitCheckin,
  updateTask,
} from './services/api.js';
import { Navbar } from './components/Navbar.jsx';
import { StatsBar } from './components/StatsBar.jsx';
import { DashboardView } from './components/DashboardView.jsx';
import { TaskForm } from './components/TaskForm.jsx';
import { TaskItem } from './components/TaskItem.jsx';
import { HabitSection } from './components/HabitSection.jsx';
import { AnalyticsView } from './components/AnalyticsView.jsx';
import { DailyRoutineSection } from './components/DailyRoutineSection.jsx';
import { DailyTaskHistoryModal } from './components/DailyTaskHistoryModal.jsx';
import { AuthModal } from './components/AuthModal.jsx';
import { AccountModal } from './components/AccountModal.jsx';
import { Footer } from './components/Footer.jsx';
import { playReminderChime } from './utils/chime.js';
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
    subtitle: 'Stay consistent — track your daily focus and routines in one clean workspace.',
  },
  tasks: {
    title: 'All Tasks & Schedules',
    subtitle:
      'Browse active, completed, failed, and scheduled tasks with priorities and advanced recurring reminders.',
  },
  analytics: {
    title: 'Analytics & Daily Records',
    subtitle:
      'Review all-time task totals above, then select any date on the calendar to inspect Tasks Completed, Success Ratio, Failed Tasks, and Habit records.',
  },
  adopt: {
    title: 'Adopt Positive Habits',
    subtitle:
      'Build lasting routines with daily check-ins, streak targets, and 7-day & monthly calendar tracking.',
  },
  lose: {
    title: 'Lose Bad Habits',
    subtitle:
      'Log clean days, map your triggers to healthy replacements, and keep honest streak progress.',
  },
};

export default function App() {
  const [section, setSection] = useState('dashboard'); // 'dashboard' | 'tasks' | 'calendar' | 'adopt' | 'lose'

  // Auth & Profile State
  const [user, setUser] = useState(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [historyTaskId, setHistoryTaskId] = useState(null);
  const [statusNotice, setStatusNotice] = useState('');

  const [tasks, setTasks] = useState([]);
  const [habits, setHabits] = useState([]);
  const [summary, setSummary] = useState({
    totalTasks: 0,
    activeTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
    activeReminders: 0,
    totalMinutesSpent: 0,
    totalMinutesTarget: 0,
    consistencyScore: 0,
  });
  const [dbMode, setDbMode] = useState('mongodb');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'completed' | 'failed' | 'reminders'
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
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  const loadAll = useCallback(async () => {
    try {
      setError('');
      const [tasksRes, habitsRes] = await Promise.all([fetchTasks(), fetchHabits()]);
      setTasks(tasksRes.tasks || []);
      if (tasksRes.summary) setSummary(tasksRes.summary);
      if (tasksRes.dbMode) setDbMode(tasksRes.dbMode);
      setHabits(habitsRes.habits || []);
      setCalendarRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err.message || 'Could not reach DevTracker Express API on port 5000.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Restore saved auth session on startup, then load user's scoped data
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      const token = getStoredToken();
      if (token) {
        try {
          const res = await fetchCurrentUser();
          if (mounted && res?.user) setUser(res.user);
        } catch {
          clearStoredToken();
          if (mounted) setUser(null);
        }
      }
      if (mounted) await loadAll();
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [loadAll]);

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
  }, [tasks]);

  // Auth Handlers
  const handleOpenAuth = (mode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = async ({ token, user: signedInUser }) => {
    setStoredToken(token);
    setUser(signedInUser);
    setActiveTimer(null);
    setDueAlert(null);
    setStatusNotice(`Signed in as ${signedInUser.name} (${signedInUser.email}).`);
    await loadAll();
  };

  const handleProfileUpdated = ({ token, user: updatedUser }) => {
    if (token) setStoredToken(token);
    setUser(updatedUser);
  };

  const handleLogout = async () => {
    clearStoredToken();
    setUser(null);
    setActiveTimer(null);
    setDueAlert(null);
    setStatusNotice('You have signed out. Switched to Guest Workspace.');
    await loadAll();
  };

  const handleAccountClosed = async (msg) => {
    clearStoredToken();
    setUser(null);
    setActiveTimer(null);
    setDueAlert(null);
    setStatusNotice(msg);
    await loadAll();
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') playReminderChime();
  };

  const handleOpenTasksTab = (targetFilter = 'all') => {
    setFilter(targetFilter);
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

  const handleDeleteTask = async (taskId) => {
    if (activeTimerRef.current?.taskId === taskId) {
      setActiveTimer(null);
    }
    if (dueAlert?.task?._id === taskId) {
      setDueAlert(null);
    }
    try {
      await deleteTask(taskId);
      await loadAll();
    } catch (err) {
      setError(err.message);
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

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const st = getTaskStatus(t);
      const rem = getNormalizedReminder(t);
      const isDaily = t.taskType === 'daily';
      if (filter === 'daily' && !isDaily) return false;
      if (filter === 'active' && (isDaily || st !== 'active')) return false;
      if (filter === 'completed' && (isDaily || st !== 'completed')) return false;
      if (filter === 'failed' && (isDaily || st !== 'failed')) return false;
      if (filter === 'reminders' && !(rem.enabled && st === 'active')) return false;
      if (filter === 'all' && isDaily) return false;
      if (priorityFilter !== 'all' && (t.priority || 'medium') !== priorityFilter) return false;
      if (q && !`${t.title} ${t.category} ${t.priority || ''} ${st}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tasks, filter, priorityFilter, search]);

  const historyTask = useMemo(
    () => (historyTaskId ? tasks.find((t) => t._id === historyTaskId) || null : null),
    [historyTaskId, tasks]
  );

  const adoptCount = useMemo(() => habits.filter((h) => h.mode === 'adopt').length, [habits]);
  const loseCount = useMemo(() => habits.filter((h) => h.mode === 'lose').length, [habits]);

  const activeTaskTitle = activeTimer
    ? tasks.find((t) => t._id === activeTimer.taskId)?.title
    : '';

  const pageMeta = SECTION_META[section] || SECTION_META.dashboard;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        section={section}
        onChangeSection={setSection}
        counts={{
          today: todayActiveCount,
          tasks: tasks.length,
          adopt: adoptCount,
          lose: loseCount,
        }}
        dbMode={dbMode}
        activeTimer={activeTimer}
        activeTaskTitle={activeTaskTitle}
        onStopTimer={handleStopTimer}
        activeRemindersCount={activeRemindersCount}
        notifPermission={notifPermission}
        onRequestNotifications={handleRequestNotifications}
        user={user}
        onOpenAuth={handleOpenAuth}
        onOpenAccount={() => setAccountModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Contextual Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              {pageMeta.title}
            </h1>
            <p className="text-sm text-slate-500 max-w-2xl">{pageMeta.subtitle}</p>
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
          ) : section === 'analytics' ? (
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

        {/* Summary KPI Cards: Today's Timer + Daily on Dashboard (with Yesterday's Consistency); All on Analytics & Habits; Hidden in Tasks */}
        {section === 'dashboard' ? (
          <StatsBar summary={todaySummary} isDashboard />
        ) : section !== 'tasks' ? (
          <StatsBar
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
          />
        ) : null}

        {/* VIEW 1: ALL TASKS (ACTIVE, COMPLETED, FAILED, REMINDERS) */}
        {section === 'tasks' ? (
          <div className="space-y-5">
            <TaskForm onAddTask={handleAddTask} submitting={submitting} />

            {/* Clean Filter & Search Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 self-start">
                {[
                  { id: 'all', label: `Timed (${tasks.length - dailyTasksCount})` },
                  { id: 'daily', label: `Daily (${dailyTasksCount})` },
                  { id: 'active', label: `Active (${activeTasksCount})` },
                  { id: 'completed', label: `Completed (${completedTasksCount})` },
                  { id: 'failed', label: `Failed (${failedTasksCount})`, danger: true },
                  { id: 'reminders', label: `Reminders (${activeRemindersCount})` },
                ].map((tab) => {
                  const isActive = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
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

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <select
                  value={priorityFilter}
                  onChange={(e) => setPriorityFilter(e.target.value)}
                  aria-label="Filter by priority"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All Priorities</option>
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>

                <div className="relative flex-1 sm:w-56">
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
              <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
                Loading tasks from Express API...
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
          </div>
        ) : null}

        {/* VIEW 2: ANALYTICS & DATE-BASED RECORDS */}
        {section === 'analytics' ? (
          <AnalyticsView
            tasks={tasks}
            habits={habits}
            refreshKey={calendarRefreshKey}
            onToggleTaskDate={handleToggleTaskDate}
            onToggleHabitDate={handleToggleHabitCheckin}
          />
        ) : null}

        {/* VIEW 3 & 4: ADOPT HABIT / LOSE HABIT */}
        {section === 'adopt' || section === 'lose' ? (
          <HabitSection
            mode={section}
            habits={habits}
            submitting={submitting}
            onAddHabit={handleAddHabit}
            onToggleCheckin={handleToggleHabitCheckin}
            onLogSlip={handleLogHabitSlip}
            onDeleteHabit={handleDeleteHabit}
          />
        ) : null}
      </main>

      <Footer />

      {/* Login / Sign Up Modal */}
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Full History Modal Since Task Creation (for Daily Tasks) */}
      <DailyTaskHistoryModal
        task={historyTask}
        onClose={() => setHistoryTaskId(null)}
        onSetDateStatus={handleSetTaskDateStatus}
      />

      {/* Profile, Password, Deactivate & Delete Account Modal */}
      <AccountModal
        isOpen={accountModalOpen}
        user={user}
        onClose={() => setAccountModalOpen(false)}
        onProfileUpdated={handleProfileUpdated}
        onSwitchAccount={() => handleOpenAuth('login')}
        onAccountClosed={handleAccountClosed}
      />
    </div>
  );
}
