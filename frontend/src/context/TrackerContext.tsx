import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CodeJournalEntry,
  ConsistencyMetrics,
  DailyTask,
  FeedbackSubmission,
  HabitItem,
  QuoteItem,
  ReminderItem,
  RoastEntry,
  ScheduleBlock,
  UserWorkspaceData,
} from '../types';
import { createSeedWorkspaceForUser, getTodayISO, INITIAL_FEEDBACK } from '../data/seedData';
import { computeConsistencyMetrics } from '../utils/consistency';
import { API_CONFIG } from '../services/apiConfig';
import { useAuth } from './AuthContext';
import { soundEngine } from '../utils/soundEngine';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'info' | 'success' | 'warning' | 'danger';
}

interface ActiveTaskTimer {
  taskId: string;
  startedAtMs: number;
  elapsedSeconds: number;
}

interface TrackerContextValue {
  workspace: UserWorkspaceData;
  metrics: ConsistencyMetrics;
  activeTimer: ActiveTaskTimer | null;
  toasts: ToastMessage[];
  feedbackList: FeedbackSubmission[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  // Tasks
  addTask: (task: Omit<DailyTask, 'id' | 'spentMinutes' | 'completed' | 'streakDays' | 'lastUpdated'>) => DailyTask;
  toggleTaskComplete: (taskId: string) => void;
  logTaskMinutes: (taskId: string, minutesDelta: number) => void;
  deleteTask: (taskId: string) => void;
  startTaskTimer: (taskId: string) => void;
  stopTaskTimer: () => void;
  // Habits
  addHabit: (habit: Omit<HabitItem, 'id' | 'streakDays' | 'bestStreak' | 'completedDates' | 'slips' | 'createdAt'>) => void;
  toggleHabitToday: (habitId: string) => void;
  logHabitSlip: (habitId: string, note: string) => void;
  deleteHabit: (habitId: string) => void;
  // Schedule
  addScheduleBlock: (block: Omit<ScheduleBlock, 'id' | 'completed'>) => void;
  toggleScheduleBlock: (blockId: string) => void;
  deleteScheduleBlock: (blockId: string) => void;
  // Reminders
  addReminder: (rem: Omit<ReminderItem, 'id' | 'enabled'>) => void;
  toggleReminder: (remId: string) => void;
  snoozeReminder: (remId: string, minutes: number) => void;
  deleteReminder: (remId: string) => void;
  testReminderAlert: (title: string) => void;
  // Roaster & Quotes
  addRoastEntry: (entry: Omit<RoastEntry, 'id' | 'createdAt'>) => void;
  toggleSaveQuote: (quoteId: string) => void;
  addCustomQuote: (quote: QuoteItem) => void;
  // Dev Lab
  addCodeJournalEntry: (entry: Omit<CodeJournalEntry, 'id' | 'createdAt'>) => void;
  deleteCodeJournalEntry: (entryId: string) => void;
  recordPomodoroCompletion: (taskId?: string, minutes?: number) => void;
  logBurnoutBreak: () => void;
  // Feedback
  submitFeedback: (item: Omit<FeedbackSubmission, 'id' | 'votes' | 'createdAt'>) => void;
  upvoteFeedback: (id: string) => void;
  // Export
  exportWorkspaceJSON: () => string;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

function loadAllWorkspaces(): Record<string, UserWorkspaceData> {
  try {
    const raw = localStorage.getItem(API_CONFIG.storageKeys.workspaces);
    if (raw) {
      return JSON.parse(raw) as Record<string, UserWorkspaceData>;
    }
  } catch {
    // ignore
  }
  return {};
}

function loadFeedback(): FeedbackSubmission[] {
  try {
    const raw = localStorage.getItem(API_CONFIG.storageKeys.feedback);
    if (raw) {
      const parsed = JSON.parse(raw) as FeedbackSubmission[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return INITIAL_FEEDBACK;
}

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAuth();
  const activeKey = currentUser?.id ?? 'guest-preview';

  const [workspacesMap, setWorkspacesMap] = useState<Record<string, UserWorkspaceData>>(() =>
    loadAllWorkspaces()
  );
  const [feedbackList, setFeedbackList] = useState<FeedbackSubmission[]>(() => loadFeedback());
  const [activeTimer, setActiveTimer] = useState<ActiveTaskTimer | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const activeTimerRef = useRef<ActiveTaskTimer | null>(null);

  useEffect(() => {
    activeTimerRef.current = activeTimer;
  }, [activeTimer]);

  // Ensure current user always has an initialized workspace
  const workspace = useMemo<UserWorkspaceData>(() => {
    return workspacesMap[activeKey] ?? createSeedWorkspaceForUser(activeKey);
  }, [workspacesMap, activeKey]);

  // Persist workspaces map
  useEffect(() => {
    try {
      localStorage.setItem(API_CONFIG.storageKeys.workspaces, JSON.stringify(workspacesMap));
    } catch {
      // ignore
    }
  }, [workspacesMap]);

  useEffect(() => {
    try {
      localStorage.setItem(API_CONFIG.storageKeys.feedback, JSON.stringify(feedbackList));
    } catch {
      // ignore
    }
  }, [feedbackList]);

  // Reset active timer when switching accounts
  useEffect(() => {
    setActiveTimer(null);
  }, [activeKey]);

  const updateCurrentWorkspace = useCallback(
    (updater: (prev: UserWorkspaceData) => UserWorkspaceData) => {
      setWorkspacesMap((prevMap) => {
        const current = prevMap[activeKey] ?? createSeedWorkspaceForUser(activeKey);
        const next = updater(current);
        return { ...prevMap, [activeKey]: next };
      });
    },
    [activeKey]
  );

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Derived consistency metrics — computed cleanly during render
  const metrics = useMemo(
    () => computeConsistencyMetrics(workspace.tasks, workspace.habits),
    [workspace.tasks, workspace.habits]
  );

  // Live ticking task stopwatch
  useEffect(() => {
    if (!activeTimer) return;
    const interval = window.setInterval(() => {
      setActiveTimer((prev) => {
        if (!prev) return null;
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [Boolean(activeTimer)]);

  // Background reminder check every 20s
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHHMM = `${hh}:${mm}`;
      const today = getTodayISO();

      const due = workspace.reminders.filter(
        (r) =>
          r.enabled &&
          !r.triggeredToday &&
          r.time === currentHHMM &&
          (r.recurring !== 'none' || r.date === today)
      );

      if (due.length === 0) return;

      due.forEach((r) => {
        if (r.channel === 'sound' || r.channel === 'both') {
          soundEngine.playReminderChime();
        }
        if (
          (r.channel === 'browser' || r.channel === 'both') &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification('DevTracker Reminder', { body: r.title });
        }
        pushToast({
          title: 'Reminder Triggered',
          description: r.title,
          tone: 'warning',
        });
      });

      const dueIds = new Set(due.map((d) => d.id));
      updateCurrentWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          dueIds.has(r.id) ? { ...r, triggeredToday: true } : r
        ),
      }));
    };

    const id = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(id);
  }, [workspace.reminders, pushToast, updateCurrentWorkspace]);

  // Task actions
  const addTask = useCallback(
    (
      taskInput: Omit<DailyTask, 'id' | 'spentMinutes' | 'completed' | 'streakDays' | 'lastUpdated'>
    ): DailyTask => {
      const created: DailyTask = {
        ...taskInput,
        id: `t-${Date.now()}`,
        spentMinutes: 0,
        completed: false,
        streakDays: 0,
        lastUpdated: getTodayISO(),
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        tasks: [created, ...prev.tasks],
      }));
      pushToast({ title: 'Task added', description: created.title, tone: 'success' });
      return created;
    },
    [updateCurrentWorkspace, pushToast]
  );

  const toggleTaskComplete = useCallback(
    (taskId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextCompleted = !t.completed;
          if (nextCompleted) soundEngine.playSuccessPop();
          return {
            ...t,
            completed: nextCompleted,
            streakDays: nextCompleted ? t.streakDays + 1 : Math.max(0, t.streakDays - 1),
            lastUpdated: getTodayISO(),
          };
        }),
      }));
    },
    [updateCurrentWorkspace]
  );

  const logTaskMinutes = useCallback(
    (taskId: string, minutesDelta: number) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === taskId
            ? {
                ...t,
                spentMinutes: Math.max(0, t.spentMinutes + minutesDelta),
                lastUpdated: getTodayISO(),
              }
            : t
        ),
      }));
    },
    [updateCurrentWorkspace]
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      if (activeTimerRef.current?.taskId === taskId) {
        setActiveTimer(null);
      }
      updateCurrentWorkspace((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      pushToast({ title: 'Task deleted', tone: 'info' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const stopTaskTimer = useCallback(() => {
    const current = activeTimerRef.current;
    if (!current) return;
    const minsEarned = Math.max(1, Math.round(current.elapsedSeconds / 60));
    logTaskMinutes(current.taskId, minsEarned);
    setActiveTimer(null);
    soundEngine.playSuccessPop();
    pushToast({
      title: 'Session logged',
      description: `Added +${minsEarned} min to your task timer.`,
      tone: 'success',
    });
  }, [logTaskMinutes, pushToast]);

  const startTaskTimer = useCallback(
    (taskId: string) => {
      if (activeTimerRef.current && activeTimerRef.current.taskId !== taskId) {
        stopTaskTimer();
      }
      setActiveTimer({
        taskId,
        startedAtMs: Date.now(),
        elapsedSeconds: 0,
      });
      const task = workspace.tasks.find((t) => t.id === taskId);
      pushToast({
        title: 'Live timer running',
        description: task ? `Tracking "${task.title}"` : 'Focus timer active.',
        tone: 'info',
      });
    },
    [stopTaskTimer, workspace.tasks, pushToast]
  );

  // Habit actions
  const addHabit = useCallback(
    (
      habitInput: Omit<
        HabitItem,
        'id' | 'streakDays' | 'bestStreak' | 'completedDates' | 'slips' | 'createdAt'
      >
    ) => {
      const created: HabitItem = {
        ...habitInput,
        id: `h-${Date.now()}`,
        streakDays: 0,
        bestStreak: 0,
        completedDates: [],
        slips: [],
        createdAt: getTodayISO(),
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        habits: [created, ...prev.habits],
      }));
      pushToast({
        title: created.type === 'make' ? 'Habit created' : 'Habit remover protocol armed',
        description: created.name,
        tone: 'success',
      });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const toggleHabitToday = useCallback(
    (habitId: string) => {
      const today = getTodayISO();
      updateCurrentWorkspace((prev) => ({
        ...prev,
        habits: prev.habits.map((h) => {
          if (h.id !== habitId) return h;
          const alreadyDone = h.completedDates.includes(today);
          const nextDates = alreadyDone
            ? h.completedDates.filter((d) => d !== today)
            : [today, ...h.completedDates];
          const nextStreak = alreadyDone ? Math.max(0, h.streakDays - 1) : h.streakDays + 1;
          if (!alreadyDone) soundEngine.playSuccessPop();
          return {
            ...h,
            completedDates: nextDates,
            streakDays: nextStreak,
            bestStreak: Math.max(h.bestStreak, nextStreak),
          };
        }),
      }));
    },
    [updateCurrentWorkspace]
  );

  const logHabitSlip = useCallback(
    (habitId: string, note: string) => {
      const today = getTodayISO();
      updateCurrentWorkspace((prev) => ({
        ...prev,
        habits: prev.habits.map((h) =>
          h.id === habitId
            ? {
                ...h,
                streakDays: 0,
                completedDates: h.completedDates.filter((d) => d !== today),
                slips: [{ date: today, note: note.trim() || 'Logged slip — resetting protocol' }, ...h.slips],
              }
            : h
        ),
      }));
      pushToast({
        title: 'Slip logged honestly',
        description: 'Streak reset to Day 0. Review your cue and bounce back stronger.',
        tone: 'warning',
      });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const deleteHabit = useCallback(
    (habitId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        habits: prev.habits.filter((h) => h.id !== habitId),
      }));
      pushToast({ title: 'Habit removed', tone: 'info' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  // Schedule actions
  const addScheduleBlock = useCallback(
    (block: Omit<ScheduleBlock, 'id' | 'completed'>) => {
      const created: ScheduleBlock = {
        ...block,
        id: `s-${Date.now()}`,
        completed: false,
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        schedule: [...prev.schedule, created],
      }));
      pushToast({ title: 'Time block scheduled', description: `${created.day} • ${created.startTime}`, tone: 'success' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const toggleScheduleBlock = useCallback(
    (blockId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        schedule: prev.schedule.map((s) =>
          s.id === blockId ? { ...s, completed: !s.completed } : s
        ),
      }));
    },
    [updateCurrentWorkspace]
  );

  const deleteScheduleBlock = useCallback(
    (blockId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        schedule: prev.schedule.filter((s) => s.id !== blockId),
      }));
    },
    [updateCurrentWorkspace]
  );

  // Reminder actions
  const addReminder = useCallback(
    (rem: Omit<ReminderItem, 'id' | 'enabled'>) => {
      const created: ReminderItem = {
        ...rem,
        id: `r-${Date.now()}`,
        enabled: true,
        triggeredToday: false,
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        reminders: [created, ...prev.reminders],
      }));
      pushToast({ title: 'Reminder armed', description: `${created.time} — ${created.title}`, tone: 'success' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const toggleReminder = useCallback(
    (remId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === remId ? { ...r, enabled: !r.enabled } : r
        ),
      }));
    },
    [updateCurrentWorkspace]
  );

  const snoozeReminder = useCallback(
    (remId: string, minutes: number) => {
      const target = new Date(Date.now() + minutes * 60000);
      const nextTime = `${String(target.getHours()).padStart(2, '0')}:${String(
        target.getMinutes()
      ).padStart(2, '0')}`;
      updateCurrentWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === remId ? { ...r, time: nextTime, triggeredToday: false, snoozedUntil: nextTime } : r
        ),
      }));
      pushToast({ title: `Snoozed +${minutes}m`, description: `Rescheduled for ${nextTime}`, tone: 'info' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const deleteReminder = useCallback(
    (remId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.filter((r) => r.id !== remId),
      }));
    },
    [updateCurrentWorkspace]
  );

  const testReminderAlert = useCallback(
    (title: string) => {
      soundEngine.playReminderChime();
      pushToast({ title: 'Test Reminder Chime', description: title, tone: 'warning' });
    },
    [pushToast]
  );

  // Roaster & Quotes
  const addRoastEntry = useCallback(
    (entry: Omit<RoastEntry, 'id' | 'createdAt'>) => {
      const created: RoastEntry = {
        ...entry,
        id: `roast-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        roastHistory: [created, ...prev.roastHistory].slice(0, 25),
      }));
    },
    [updateCurrentWorkspace]
  );

  const toggleSaveQuote = useCallback(
    (quoteId: string) => {
      updateCurrentWorkspace((prev) => {
        const exists = prev.savedQuoteIds.includes(quoteId);
        return {
          ...prev,
          savedQuoteIds: exists
            ? prev.savedQuoteIds.filter((id) => id !== quoteId)
            : [quoteId, ...prev.savedQuoteIds],
        };
      });
    },
    [updateCurrentWorkspace]
  );

  const addCustomQuote = useCallback(
    (quote: QuoteItem) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        customQuotes: [quote, ...prev.customQuotes].slice(0, 30),
      }));
    },
    [updateCurrentWorkspace]
  );

  // Dev Lab
  const addCodeJournalEntry = useCallback(
    (entry: Omit<CodeJournalEntry, 'id' | 'createdAt'>) => {
      const created: CodeJournalEntry = {
        ...entry,
        id: `cj-${Date.now()}`,
        createdAt: getTodayISO(),
      };
      updateCurrentWorkspace((prev) => ({
        ...prev,
        codeJournal: [created, ...prev.codeJournal],
      }));
      pushToast({ title: 'Saved to Code Journal', description: created.title, tone: 'success' });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const deleteCodeJournalEntry = useCallback(
    (entryId: string) => {
      updateCurrentWorkspace((prev) => ({
        ...prev,
        codeJournal: prev.codeJournal.filter((e) => e.id !== entryId),
      }));
    },
    [updateCurrentWorkspace]
  );

  const recordPomodoroCompletion = useCallback(
    (taskId?: string, minutes = 25) => {
      soundEngine.playReminderChime();
      updateCurrentWorkspace((prev) => ({
        ...prev,
        pomodoroSessionsCompleted: prev.pomodoroSessionsCompleted + 1,
        tasks: taskId
          ? prev.tasks.map((t) =>
              t.id === taskId ? { ...t, spentMinutes: t.spentMinutes + minutes } : t
            )
          : prev.tasks,
      }));
      pushToast({
        title: 'Focus Pomodoro complete',
        description: taskId
          ? `Logged +${minutes} deep-work minutes to your task.`
          : `Completed ${minutes}-minute focus sprint.`,
        tone: 'success',
      });
    },
    [updateCurrentWorkspace, pushToast]
  );

  const logBurnoutBreak = useCallback(() => {
    soundEngine.playSuccessPop();
    updateCurrentWorkspace((prev) => ({
      ...prev,
      burnoutSignals: {
        ...prev.burnoutSignals,
        breaksTakenToday: prev.burnoutSignals.breaksTakenToday + 1,
      },
    }));
    pushToast({ title: 'Recovery break logged', description: 'Burnout pressure reduced.', tone: 'success' });
  }, [updateCurrentWorkspace, pushToast]);

  // Feedback
  const submitFeedback = useCallback(
    (item: Omit<FeedbackSubmission, 'id' | 'votes' | 'createdAt'>) => {
      const created: FeedbackSubmission = {
        ...item,
        id: `fb-${Date.now()}`,
        votes: 1,
        createdAt: getTodayISO(),
      };
      setFeedbackList((prev) => [created, ...prev]);
      pushToast({ title: 'Feedback published', description: 'Thanks for helping shape DevTracker.', tone: 'success' });
    },
    [pushToast]
  );

  const upvoteFeedback = useCallback((id: string) => {
    setFeedbackList((prev) =>
      prev.map((f) => (f.id === id ? { ...f, votes: f.votes + 1 } : f))
    );
  }, []);

  const exportWorkspaceJSON = useCallback(() => {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        account: currentUser
          ? { name: currentUser.name, username: currentUser.username, role: currentUser.role }
          : null,
        metrics,
        workspace,
      },
      null,
      2
    );
  }, [currentUser, metrics, workspace]);

  const value = useMemo<TrackerContextValue>(
    () => ({
      workspace,
      metrics,
      activeTimer,
      toasts,
      feedbackList,
      pushToast,
      dismissToast,
      addTask,
      toggleTaskComplete,
      logTaskMinutes,
      deleteTask,
      startTaskTimer,
      stopTaskTimer,
      addHabit,
      toggleHabitToday,
      logHabitSlip,
      deleteHabit,
      addScheduleBlock,
      toggleScheduleBlock,
      deleteScheduleBlock,
      addReminder,
      toggleReminder,
      snoozeReminder,
      deleteReminder,
      testReminderAlert,
      addRoastEntry,
      toggleSaveQuote,
      addCustomQuote,
      addCodeJournalEntry,
      deleteCodeJournalEntry,
      recordPomodoroCompletion,
      logBurnoutBreak,
      submitFeedback,
      upvoteFeedback,
      exportWorkspaceJSON,
    }),
    [
      workspace,
      metrics,
      activeTimer,
      toasts,
      feedbackList,
      pushToast,
      dismissToast,
      addTask,
      toggleTaskComplete,
      logTaskMinutes,
      deleteTask,
      startTaskTimer,
      stopTaskTimer,
      addHabit,
      toggleHabitToday,
      logHabitSlip,
      deleteHabit,
      addScheduleBlock,
      toggleScheduleBlock,
      deleteScheduleBlock,
      addReminder,
      toggleReminder,
      snoozeReminder,
      deleteReminder,
      testReminderAlert,
      addRoastEntry,
      toggleSaveQuote,
      addCustomQuote,
      addCodeJournalEntry,
      deleteCodeJournalEntry,
      recordPomodoroCompletion,
      logBurnoutBreak,
      submitFeedback,
      upvoteFeedback,
      exportWorkspaceJSON,
    ]
  );

  return <TrackerContext.Provider value={value}>{children}</TrackerContext.Provider>;
}

export function useTracker(): TrackerContextValue {
  const ctx = useContext(TrackerContext);
  if (!ctx) throw new Error('useTracker must be used inside TrackerProvider');
  return ctx;
}
