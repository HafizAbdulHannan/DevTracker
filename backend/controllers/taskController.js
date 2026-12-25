import crypto from 'crypto';
import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';
import { getLocalTasks, setLocalTasks } from '../utils/localStore.js';

export function formatLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

export async function getAllTasksRaw(ownerId) {
  if (!ownerId) return [];
  if (getDbStatus() === 'mongodb') {
    const docs = await Task.find({ userId: ownerId }).sort({ createdAt: -1 }).lean();
    return docs.map((d) => ({
      ...d,
      taskType: d.taskType === 'daily' ? 'daily' : 'timed',
      status: getTaskStatus(d),
    }));
  }
  return getLocalTasks()
    .filter((t) => String(t.userId) === String(ownerId))
    .map((t) => ({
      ...t,
      taskType: t.taskType === 'daily' ? 'daily' : 'timed',
      status: getTaskStatus(t),
    }));
}

export async function deleteAllTasksForUser(ownerId) {
  if (!ownerId) return;
  if (getDbStatus() === 'mongodb') {
    await Task.deleteMany({ userId: ownerId });
    return;
  }
  const remaining = getLocalTasks().filter((t) => String(t.userId) !== String(ownerId));
  setLocalTasks(remaining);
}

function computeSummary(tasks) {
  const timedTasks = tasks.filter((t) => t.taskType !== 'daily');
  const totalTasks = timedTasks.length;
  const completedTasks = timedTasks.filter((t) => getTaskStatus(t) === 'completed').length;
  const failedTasks = timedTasks.filter((t) => getTaskStatus(t) === 'failed').length;
  const activeTasks = timedTasks.filter((t) => getTaskStatus(t) === 'active').length;
  const activeReminders = tasks.filter(
    (t) => getTaskStatus(t) === 'active' && (t.reminder?.enabled || t.reminderEnabled)
  ).length;
  const totalMinutesSpent = timedTasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);
  const totalMinutesTarget = timedTasks.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);

  const completionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const timeRatio = totalMinutesTarget > 0 ? Math.min(1, totalMinutesSpent / totalMinutesTarget) : 0;
  const consistencyScore = Math.round((completionRatio * 0.6 + timeRatio * 0.4) * 100);

  return {
    totalTasks,
    activeTasks,
    completedTasks,
    failedTasks,
    dailyTasksCount: tasks.filter((t) => t.taskType === 'daily').length,
    activeReminders,
    totalMinutesSpent,
    totalMinutesTarget,
    consistencyScore,
  };
}

export async function getTasks(req, res, next) {
  try {
    const ownerId = req.user.id;
    const tasks = await getAllTasksRaw(ownerId);
    res.json({
      summary: computeSummary(tasks),
      tasks,
    });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const ownerId = req.user.id;
    const {
      title,
      category = 'Coding',
      taskType = 'timed',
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

    const cleanType = taskType === 'daily' ? 'daily' : 'timed';
    const cleanTarget =
      cleanType === 'daily' ? 0 : Math.max(1, Math.min(600, Number(targetMinutes) || 30));
    const cleanDate =
      scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))
        ? String(scheduledDate)
        : formatLocalDateISO();

    const normalizedReminder =
      cleanType === 'daily' && !reminder?.enabled && !reminderEnabled
        ? {
            enabled: false,
            type: 'daily',
            time: '20:00',
            intervalHours: 2,
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            sound: true,
          }
        : normalizeReminder(
            reminder || {
              enabled:
                reminderEnabled !== undefined ? Boolean(reminderEnabled) : Boolean(reminderTime),
              type: 'daily',
              time: reminderTime || '09:00',
            }
          );

    const payload = {
      userId: ownerId,
      title: String(title).trim().slice(0, 140),
      category,
      taskType: cleanType,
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

    const nowISO = new Date().toISOString();
    const created = {
      _id: `${cleanType === 'daily' ? 'daily' : 'task'}_${crypto.randomBytes(8).toString('hex')}`,
      ...payload,
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    setLocalTasks([created, ...getLocalTasks()]);
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

function applyStatusTransition(current, { status, completed, toggleDate, dateStatus, today }) {
  const completedSet = new Set(current.completedDates || []);
  const failedSet = new Set(current.failedDates || []);
  const isUntimedDaily = current.taskType === 'daily';

  if (dateStatus && dateStatus.date && /^\d{4}-\d{2}-\d{2}$/.test(String(dateStatus.date))) {
    const targetDay = String(dateStatus.date);
    const state = dateStatus.state;

    if (state === 'completed') {
      completedSet.add(targetDay);
      failedSet.delete(targetDay);
    } else if (state === 'failed') {
      failedSet.add(targetDay);
      completedSet.delete(targetDay);
    } else {
      completedSet.delete(targetDay);
      failedSet.delete(targetDay);
    }

    if (isUntimedDaily) {
      return {
        status: 'active',
        completed: false,
        completedDates: Array.from(completedSet).sort(),
        failedDates: Array.from(failedSet).sort(),
      };
    }

    let nextStatus = getTaskStatus(current);
    let nextCompleted = nextStatus === 'completed';
    if (targetDay === today) {
      if (state === 'completed') {
        nextStatus = 'completed';
        nextCompleted = true;
      } else if (state === 'failed') {
        nextStatus = 'failed';
        nextCompleted = false;
      } else {
        nextStatus = 'active';
        nextCompleted = false;
      }
    }

    return {
      status: nextStatus,
      completed: nextCompleted,
      completedDates: Array.from(completedSet).sort(),
      failedDates: Array.from(failedSet).sort(),
    };
  }

  if (isUntimedDaily && toggleDate) {
    if (completedSet.has(toggleDate)) {
      completedSet.delete(toggleDate);
    } else {
      completedSet.add(toggleDate);
      failedSet.delete(toggleDate);
    }
    return {
      status: 'active',
      completed: false,
      completedDates: Array.from(completedSet).sort(),
      failedDates: Array.from(failedSet).sort(),
    };
  }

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
    const ownerId = req.user.id;
    const { id } = req.params;
    const {
      title,
      category,
      taskType,
      priority,
      scheduledDate,
      targetMinutes,
      spentMinutes,
      addMinutes,
      completed,
      status,
      toggleDate,
      dateStatus,
      reminder,
      reminderTime,
      reminderEnabled,
    } = req.body;

    const today = formatLocalDateISO();

    if (getDbStatus() === 'mongodb') {
      const existing = await Task.findOne({ _id: id, userId: ownerId });
      if (!existing) return res.status(404).json({ message: 'Task not found.' });

      if (title !== undefined) existing.title = String(title).trim().slice(0, 140);
      if (category !== undefined) existing.category = category;
      if (taskType !== undefined && ['timed', 'daily'].includes(taskType)) {
        existing.taskType = taskType;
      }
      if (priority !== undefined && ['low', 'medium', 'high'].includes(priority)) {
        existing.priority = priority;
      }
      if (scheduledDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))) {
        existing.scheduledDate = String(scheduledDate);
      }
      if (targetMinutes !== undefined) {
        existing.targetMinutes =
          existing.taskType === 'daily' ? 0 : Math.max(1, Number(targetMinutes) || 30);
      }
      if (spentMinutes !== undefined) existing.spentMinutes = Math.max(0, Number(spentMinutes) || 0);
      if (addMinutes !== undefined) {
        existing.spentMinutes = Math.max(0, existing.spentMinutes + (Number(addMinutes) || 0));
      }

      if (
        status !== undefined ||
        completed !== undefined ||
        toggleDate !== undefined ||
        dateStatus !== undefined
      ) {
        const nextState = applyStatusTransition(existing, {
          status,
          completed,
          toggleDate,
          dateStatus,
          today,
        });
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

    const tasks = getLocalTasks();
    const idx = tasks.findIndex((t) => t._id === id && String(t.userId) === String(ownerId));
    if (idx === -1) return res.status(404).json({ message: 'Task not found.' });

    const current = tasks[idx];
    const nextType =
      taskType !== undefined && ['timed', 'daily'].includes(taskType)
        ? taskType
        : current.taskType || 'timed';

    const nextSpent =
      addMinutes !== undefined
        ? Math.max(0, current.spentMinutes + (Number(addMinutes) || 0))
        : spentMinutes !== undefined
        ? Math.max(0, Number(spentMinutes) || 0)
        : current.spentMinutes;

    const nextState =
      status !== undefined ||
      completed !== undefined ||
      toggleDate !== undefined ||
      dateStatus !== undefined
        ? applyStatusTransition(
            { ...current, taskType: nextType },
            { status, completed, toggleDate, dateStatus, today }
          )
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
      title: title !== undefined ? String(title).trim().slice(0, 140) : current.title,
      category: category !== undefined ? category : current.category,
      taskType: nextType,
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
          ? nextType === 'daily'
            ? 0
            : Math.max(1, Number(targetMinutes) || 30)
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

    const nextTasks = [...tasks];
    nextTasks[idx] = updated;
    setLocalTasks(nextTasks);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const ownerId = req.user.id;
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      const deleted = await Task.findOneAndDelete({ _id: id, userId: ownerId });
      if (!deleted) return res.status(404).json({ message: 'Task not found.' });
      return res.json({ message: 'Task deleted.', id });
    }

    const tasks = getLocalTasks();
    const remaining = tasks.filter((t) => !(t._id === id && String(t.userId) === String(ownerId)));
    if (remaining.length === tasks.length) {
      return res.status(404).json({ message: 'Task not found.' });
    }
    setLocalTasks(remaining);
    return res.json({ message: 'Task deleted.', id });
  } catch (err) {
    next(err);
  }
}
