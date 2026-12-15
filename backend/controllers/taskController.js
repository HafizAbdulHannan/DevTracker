import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';

export function formatLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function offsetDateISO(daysDelta) {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return formatLocalDateISO(d);
}

const VALID_REMINDER_TYPES = [
  'once',
  'daily',
  'interval',
  'weekly',
  'weekdays',
  'mon-to-mon',
  'custom',
];

const VALID_STATUSES = ['active', 'completed', 'failed'];

function getTaskStatus(task) {
  if (task?.status && VALID_STATUSES.includes(task.status)) return task.status;
  return task?.completed ? 'completed' : 'active';
}

function normalizeReminder(input, fallback = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const type = VALID_REMINDER_TYPES.includes(src.type)
    ? src.type
    : VALID_REMINDER_TYPES.includes(fallback.type)
    ? fallback.type
    : 'daily';

  const time =
    src.time !== undefined ? String(src.time || '').trim() : fallback.time || '09:00';
  const intervalHours = Math.max(
    1,
    Math.min(24, Number(src.intervalHours ?? fallback.intervalHours ?? 2) || 2)
  );
  const daysOfWeek = Array.isArray(src.daysOfWeek)
    ? [...new Set(src.daysOfWeek.map(Number).filter((n) => n >= 0 && n <= 6))].sort()
    : Array.isArray(fallback.daysOfWeek)
    ? fallback.daysOfWeek
    : type === 'mon-to-mon'
    ? [1]
    : [1, 2, 3, 4, 5];

  const enabled =
    src.enabled !== undefined
      ? Boolean(src.enabled)
      : fallback.enabled !== undefined
      ? Boolean(fallback.enabled)
      : false;

  const sound = src.sound !== undefined ? Boolean(src.sound) : fallback.sound ?? true;

  return {
    enabled: enabled && (type === 'interval' || Boolean(time)),
    type,
    time: time || '09:00',
    intervalHours,
    daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1],
    sound,
  };
}

function buildSeedTasks(ownerId, prefix) {
  const today = formatLocalDateISO();
  return [
    {
      _id: `${prefix}-1`,
      userId: ownerId,
      title: 'Build DevTracker REST API Endpoints',
      category: 'Coding',
      priority: 'high',
      scheduledDate: today,
      targetMinutes: 60,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [offsetDateISO(-2), offsetDateISO(-1)],
      failedDates: [],
      reminder: {
        enabled: true,
        type: 'daily',
        time: '10:00',
        intervalHours: 2,
        daysOfWeek: [1, 2, 3, 4, 5],
        sound: true,
      },
      reminderTime: '10:00',
      reminderEnabled: true,
      createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-2`,
      userId: ownerId,
      title: 'Practice DSA & Problem Solving',
      category: 'Study',
      priority: 'high',
      scheduledDate: today,
      targetMinutes: 45,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [offsetDateISO(-3), offsetDateISO(-1)],
      failedDates: [offsetDateISO(-5)],
      reminder: {
        enabled: true,
        type: 'interval',
        time: '19:30',
        intervalHours: 2,
        daysOfWeek: [1, 2, 3, 4, 5],
        sound: true,
      },
      reminderTime: '19:30',
      reminderEnabled: true,
      createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-3`,
      userId: ownerId,
      title: 'Review Pull Requests & Write Unit Tests',
      category: 'Work',
      priority: 'medium',
      scheduledDate: today,
      targetMinutes: 30,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [offsetDateISO(-1)],
      failedDates: [offsetDateISO(-3)],
      reminder: {
        enabled: true,
        type: 'weekdays',
        time: '15:00',
        intervalHours: 2,
        daysOfWeek: [1, 2, 3, 4, 5],
        sound: true,
      },
      reminderTime: '15:00',
      reminderEnabled: true,
      createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-4`,
      userId: ownerId,
      title: 'Daily 30-Minute Walk & Stretch',
      category: 'Habit',
      priority: 'medium',
      scheduledDate: today,
      targetMinutes: 30,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [offsetDateISO(-4), offsetDateISO(-2), offsetDateISO(-1)],
      failedDates: [],
      reminder: {
        enabled: true,
        type: 'daily',
        time: '18:00',
        intervalHours: 2,
        daysOfWeek: [1, 2, 3, 4, 5],
        sound: true,
      },
      reminderTime: '18:00',
      reminderEnabled: true,
      createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-5`,
      userId: ownerId,
      title: 'Weekly Sprint Review & Git Push',
      category: 'Work',
      priority: 'low',
      scheduledDate: offsetDateISO(1),
      targetMinutes: 30,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [offsetDateISO(-7)],
      failedDates: [],
      reminder: {
        enabled: true,
        type: 'mon-to-mon',
        time: '09:00',
        intervalHours: 2,
        daysOfWeek: [1],
        sound: true,
      },
      reminderTime: '09:00',
      reminderEnabled: true,
      createdAt: new Date(Date.now() - 3600 * 1000 * 6).toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
}

// Fallback in-memory store used ONLY when local MongoDB / Atlas is unreachable
let memoryTasks = [
  ...buildSeedTasks('guest', 'mem'),
  ...buildSeedTasks('user-demo-1', 'demo'),
];

export async function getAllTasksRaw(ownerId = 'guest') {
  if (getDbStatus() === 'mongodb') {
    const docs = await Task.find({ userId: ownerId }).sort({ createdAt: -1 }).lean();
    return docs.map((d) => ({ ...d, status: getTaskStatus(d) }));
  }
  return memoryTasks
    .filter((t) => (t.userId || 'guest') === ownerId)
    .map((t) => ({ ...t, status: getTaskStatus(t) }));
}

export async function deleteAllTasksForUser(ownerId) {
  if (getDbStatus() === 'mongodb') {
    await Task.deleteMany({ userId: ownerId });
    return;
  }
  memoryTasks = memoryTasks.filter((t) => (t.userId || 'guest') !== ownerId);
}

function computeSummary(tasks) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => getTaskStatus(t) === 'completed').length;
  const failedTasks = tasks.filter((t) => getTaskStatus(t) === 'failed').length;
  const activeTasks = tasks.filter((t) => getTaskStatus(t) === 'active').length;
  const activeReminders = tasks.filter(
    (t) => getTaskStatus(t) === 'active' && (t.reminder?.enabled || t.reminderEnabled)
  ).length;
  const totalMinutesSpent = tasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);
  const totalMinutesTarget = tasks.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);

  const completionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const timeRatio = totalMinutesTarget > 0 ? Math.min(1, totalMinutesSpent / totalMinutesTarget) : 0;
  const consistencyScore = Math.round((completionRatio * 0.6 + timeRatio * 0.4) * 100);

  return {
    totalTasks,
    activeTasks,
    completedTasks,
    failedTasks,
    activeReminders,
    totalMinutesSpent,
    totalMinutesTarget,
    consistencyScore,
  };
}

export async function getTasks(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const dbMode = getDbStatus();
    const tasks = await getAllTasksRaw(ownerId);
    res.json({
      dbMode,
      summary: computeSummary(tasks),
      tasks,
    });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const {
      title,
      category = 'Coding',
      priority = 'medium',
      scheduledDate,
      targetMinutes = 30,
      reminder,
      reminderTime = '',
      reminderEnabled,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Task title is required.' });
    }

    const cleanTarget = Math.max(1, Math.min(600, Number(targetMinutes) || 30));
    const cleanDate =
      scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))
        ? String(scheduledDate)
        : formatLocalDateISO();

    const normalizedReminder = normalizeReminder(
      reminder || {
        enabled: reminderEnabled !== undefined ? Boolean(reminderEnabled) : Boolean(reminderTime),
        type: 'daily',
        time: reminderTime || '09:00',
      }
    );

    const payload = {
      userId: ownerId,
      title: String(title).trim(),
      category,
      priority: ['low', 'medium', 'high'].includes(priority) ? priority : 'medium',
      scheduledDate: cleanDate,
      targetMinutes: cleanTarget,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [],
      failedDates: [],
      reminder: normalizedReminder,
      reminderTime: normalizedReminder.time,
      reminderEnabled: normalizedReminder.enabled,
    };

    if (getDbStatus() === 'mongodb') {
      const created = await Task.create(payload);
      return res.status(201).json(created);
    }

    const created = {
      _id: `mem-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memoryTasks = [created, ...memoryTasks];
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

function applyStatusTransition(current, { status, completed, toggleDate, today }) {
  const completedSet = new Set(current.completedDates || []);
  const failedSet = new Set(current.failedDates || []);
  let nextStatus = getTaskStatus(current);
  let nextCompleted = nextStatus === 'completed';

  if (status && VALID_STATUSES.includes(status)) {
    const targetDay = toggleDate || today;
    nextStatus = status;
    nextCompleted = status === 'completed';
    if (status === 'completed') {
      completedSet.add(targetDay);
      failedSet.delete(targetDay);
    } else if (status === 'failed') {
      failedSet.add(targetDay);
      completedSet.delete(targetDay);
    } else {
      completedSet.delete(targetDay);
      failedSet.delete(targetDay);
    }
  } else if (completed !== undefined) {
    const targetDay = toggleDate || today;
    nextCompleted = Boolean(completed);
    nextStatus = nextCompleted ? 'completed' : 'active';
    if (nextCompleted) {
      completedSet.add(targetDay);
      failedSet.delete(targetDay);
    } else {
      completedSet.delete(targetDay);
      failedSet.delete(targetDay);
    }
  } else if (toggleDate) {
    if (completedSet.has(toggleDate)) {
      completedSet.delete(toggleDate);
      if (toggleDate === today) {
        nextCompleted = false;
        if (nextStatus === 'completed') nextStatus = 'active';
      }
    } else {
      completedSet.add(toggleDate);
      failedSet.delete(toggleDate);
      if (toggleDate === today) {
        nextCompleted = true;
        nextStatus = 'completed';
      }
    }
  }

  return {
    status: nextStatus,
    completed: nextCompleted,
    completedDates: Array.from(completedSet).sort(),
    failedDates: Array.from(failedSet).sort(),
  };
}

export async function updateTask(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const { id } = req.params;
    const {
      title,
      category,
      priority,
      scheduledDate,
      targetMinutes,
      spentMinutes,
      addMinutes,
      completed,
      status,
      toggleDate,
      reminder,
      reminderTime,
      reminderEnabled,
    } = req.body;

    const today = formatLocalDateISO();

    if (getDbStatus() === 'mongodb') {
      const existing = await Task.findOne({ _id: id, userId: ownerId });
      if (!existing) return res.status(404).json({ message: 'Task not found.' });

      if (title !== undefined) existing.title = String(title).trim();
      if (category !== undefined) existing.category = category;
      if (priority !== undefined && ['low', 'medium', 'high'].includes(priority)) {
        existing.priority = priority;
      }
      if (scheduledDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))) {
        existing.scheduledDate = String(scheduledDate);
      }
      if (targetMinutes !== undefined) existing.targetMinutes = Math.max(1, Number(targetMinutes) || 30);
      if (spentMinutes !== undefined) existing.spentMinutes = Math.max(0, Number(spentMinutes) || 0);
      if (addMinutes !== undefined) {
        existing.spentMinutes = Math.max(0, existing.spentMinutes + (Number(addMinutes) || 0));
      }

      if (status !== undefined || completed !== undefined || toggleDate !== undefined) {
        const nextState = applyStatusTransition(existing, { status, completed, toggleDate, today });
        existing.status = nextState.status;
        existing.completed = nextState.completed;
        existing.completedDates = nextState.completedDates;
        existing.failedDates = nextState.failedDates;
      }

      if (reminder !== undefined || reminderTime !== undefined || reminderEnabled !== undefined) {
        const nextRem = normalizeReminder(
          {
            ...(reminder || {}),
            ...(reminderTime !== undefined ? { time: reminderTime } : {}),
            ...(reminderEnabled !== undefined ? { enabled: reminderEnabled } : {}),
          },
          existing.reminder || {}
        );
        existing.reminder = nextRem;
        existing.reminderTime = nextRem.time;
        existing.reminderEnabled = nextRem.enabled;
      }

      const saved = await existing.save();
      return res.json(saved);
    }

    const idx = memoryTasks.findIndex((t) => t._id === id && (t.userId || 'guest') === ownerId);
    if (idx === -1) return res.status(404).json({ message: 'Task not found.' });

    const current = memoryTasks[idx];
    const nextSpent =
      addMinutes !== undefined
        ? Math.max(0, current.spentMinutes + (Number(addMinutes) || 0))
        : spentMinutes !== undefined
        ? Math.max(0, Number(spentMinutes) || 0)
        : current.spentMinutes;

    const nextState =
      status !== undefined || completed !== undefined || toggleDate !== undefined
        ? applyStatusTransition(current, { status, completed, toggleDate, today })
        : {
            status: getTaskStatus(current),
            completed: current.completed,
            completedDates: current.completedDates || [],
            failedDates: current.failedDates || [],
          };

    const nextRem =
      reminder !== undefined || reminderTime !== undefined || reminderEnabled !== undefined
        ? normalizeReminder(
            {
              ...(reminder || {}),
              ...(reminderTime !== undefined ? { time: reminderTime } : {}),
              ...(reminderEnabled !== undefined ? { enabled: reminderEnabled } : {}),
            },
            current.reminder || {}
          )
        : current.reminder;

    const updated = {
      ...current,
      title: title !== undefined ? String(title).trim() : current.title,
      category: category !== undefined ? category : current.category,
      priority:
        priority !== undefined && ['low', 'medium', 'high'].includes(priority)
          ? priority
          : current.priority,
      scheduledDate:
        scheduledDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))
          ? String(scheduledDate)
          : current.scheduledDate,
      targetMinutes:
        targetMinutes !== undefined
          ? Math.max(1, Number(targetMinutes) || 30)
          : current.targetMinutes,
      status: nextState.status,
      completed: nextState.completed,
      completedDates: nextState.completedDates,
      failedDates: nextState.failedDates,
      spentMinutes: nextSpent,
      reminder: nextRem,
      reminderTime: nextRem.time,
      reminderEnabled: nextRem.enabled,
      updatedAt: new Date().toISOString(),
    };

    memoryTasks[idx] = updated;
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      const deleted = await Task.findOneAndDelete({ _id: id, userId: ownerId });
      if (!deleted) return res.status(404).json({ message: 'Task not found.' });
      return res.json({ message: 'Task deleted.', id });
    }

    const before = memoryTasks.length;
    memoryTasks = memoryTasks.filter((t) => !(t._id === id && (t.userId || 'guest') === ownerId));
    if (memoryTasks.length === before) return res.status(404).json({ message: 'Task not found.' });
    return res.json({ message: 'Task deleted.', id });
  } catch (err) {
    next(err);
  }
}
