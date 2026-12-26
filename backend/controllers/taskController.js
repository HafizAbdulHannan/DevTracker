import crypto from 'crypto';
import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';
import { getLocalTasks, setLocalTasks } from '../utils/localStore.js';
import {
  normalizeReminder,
  VALID_TASK_TYPES,
} from '../utils/reminderRules.js';

export function formatLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const VALID_STATUSES = ['active', 'completed', 'failed'];

function getTaskStatus(task) {
  if (task?.status && VALID_STATUSES.includes(task.status)) return task.status;
  return task?.completed ? 'completed' : 'active';
}

function normalizeTaskType(raw) {
  return VALID_TASK_TYPES.includes(raw) ? raw : 'timed';
}

const VALID_SCHEDULE_SCOPES = ['daily', 'weekly', 'monthly', 'yearly'];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function normalizeSchedule(input, fallback = {}, scheduledDateISO = '') {
  const src = input && typeof input === 'object' ? input : null;
  const fb = fallback && typeof fallback === 'object' ? fallback : {};

  if (!src && !fb.isScheduled) {
    return {
      isScheduled: false,
      scope: 'daily',
      color: '',
      startTime: '09:00',
      endTime: '10:00',
      endDate: '',
      daysOfWeek: [],
      dayOfMonth: 1,
      monthOfYear: 1,
      year: new Date().getFullYear(),
    };
  }

  const s = src || fb;
  const isScheduled = s.isScheduled !== undefined ? Boolean(s.isScheduled) : Boolean(fb.isScheduled);
  const scope = VALID_SCHEDULE_SCOPES.includes(s.scope)
    ? s.scope
    : VALID_SCHEDULE_SCOPES.includes(fb.scope)
    ? fb.scope
    : 'daily';

  const rawColor = String(s.color ?? fb.color ?? '').trim();
  const color = isScheduled
    ? HEX_COLOR_RE.test(rawColor)
      ? rawColor
      : '#2563EB'
    : '';

  const hhmm = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const rawStart = String(s.startTime ?? fb.startTime ?? '09:00').trim();
  const startTime = hhmm.test(rawStart) ? rawStart : '09:00';
  const rawEnd = String(s.endTime ?? fb.endTime ?? '10:00').trim();
  const endTime = hhmm.test(rawEnd) ? rawEnd : '10:00';

  const rawEndDate = String(s.endDate ?? fb.endDate ?? '').trim();
  const endDate = /^\d{4}-\d{2}-\d{2}$/.test(rawEndDate) ? rawEndDate : '';

  const daysOfWeek = Array.isArray(s.daysOfWeek)
    ? [...new Set(s.daysOfWeek.map(Number).filter((n) => n >= 0 && n <= 6))].sort()
    : Array.isArray(fb.daysOfWeek)
    ? fb.daysOfWeek
    : [];

  const dateParts = /^\d{4}-\d{2}-\d{2}$/.test(scheduledDateISO)
    ? scheduledDateISO.split('-').map(Number)
    : [new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate()];

  const dayOfMonth = Math.max(1, Math.min(31, Number(s.dayOfMonth ?? fb.dayOfMonth ?? dateParts[2]) || 1));
  const monthOfYear = Math.max(1, Math.min(12, Number(s.monthOfYear ?? fb.monthOfYear ?? dateParts[1]) || 1));
  const year = Math.max(2000, Math.min(2100, Number(s.year ?? fb.year ?? dateParts[0]) || new Date().getFullYear()));

  return {
    isScheduled,
    scope,
    color,
    startTime,
    endTime,
    endDate,
    daysOfWeek,
    dayOfMonth,
    monthOfYear,
    year,
  };
}

function normalizeCategory(raw) {
  const clean = String(raw || 'Coding').trim().slice(0, 40);
  return clean || 'Coding';
}

export async function getAllTasksRaw(ownerId) {
  if (!ownerId) return [];
  if (getDbStatus() === 'mongodb') {
    const docs = await Task.find({ userId: ownerId }).sort({ createdAt: -1 }).lean();
    return docs.map((d) => ({
      ...d,
      taskType: normalizeTaskType(d.taskType),
      category: normalizeCategory(d.category),
      status: getTaskStatus(d),
    }));
  }
  return getLocalTasks()
    .filter((t) => String(t.userId) === String(ownerId))
    .map((t) => ({
      ...t,
      taskType: normalizeTaskType(t.taskType),
      category: normalizeCategory(t.category),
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
      schedule,
    } = req.body;

    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Task title is required.' });
    }

    const cleanType = normalizeTaskType(taskType);
    const cleanCategory = normalizeCategory(category);
    const cleanTarget =
      cleanType === 'timed' ? Math.max(1, Math.min(600, Number(targetMinutes) || 30)) : 0;
    const cleanDate =
      scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(String(scheduledDate))
        ? String(scheduledDate)
        : formatLocalDateISO();

    const normalizedReminder =
      cleanType === 'daily' && !reminder?.enabled && !reminderEnabled
        ? normalizeReminder({ enabled: false, type: 'daily', time: '20:00' }, {}, cleanDate)
        : normalizeReminder(
            reminder || {
              enabled:
                cleanType === 'reminder'
                  ? true
                  : reminderEnabled !== undefined
                  ? Boolean(reminderEnabled)
                  : Boolean(reminderTime),
              type: 'daily',
              time: reminderTime || '09:00',
            },
            {},
            cleanDate
          );

    const normalizedSchedule = normalizeSchedule(schedule, {}, cleanDate);

    const payload = {
      userId: ownerId,
      title: String(title).trim().slice(0, 140),
      category: cleanCategory,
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
      schedule: normalizedSchedule,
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
      schedule,
    } = req.body;

    const today = formatLocalDateISO();

    if (getDbStatus() === 'mongodb') {
      const existing = await Task.findOne({ _id: id, userId: ownerId });
      if (!existing) return res.status(404).json({ message: 'Task not found.' });

      if (title !== undefined) existing.title = String(title).trim().slice(0, 140);
      if (category !== undefined) existing.category = normalizeCategory(category);
      if (taskType !== undefined && VALID_TASK_TYPES.includes(taskType)) {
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
          existing.taskType === 'timed' ? Math.max(1, Number(targetMinutes) || 30) : 0;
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
          existing.reminder || {},
          existing.scheduledDate || today
        );
        existing.reminder = nextRem;
        existing.reminderTime = nextRem.time;
        existing.reminderEnabled = nextRem.enabled;
        existing.markModified('reminder');
      }

      if (schedule !== undefined) {
        existing.schedule = normalizeSchedule(schedule, existing.schedule || {}, existing.scheduledDate || today);
        existing.markModified('schedule');
      }

      const saved = await existing.save();
      return res.json(saved);
    }

    const tasks = getLocalTasks();
    const idx = tasks.findIndex((t) => t._id === id && String(t.userId) === String(ownerId));
    if (idx === -1) return res.status(404).json({ message: 'Task not found.' });

    const current = tasks[idx];
    const nextType =
      taskType !== undefined && VALID_TASK_TYPES.includes(taskType)
        ? taskType
        : normalizeTaskType(current.taskType);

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
            current.reminder || {},
            current.scheduledDate || today
          )
        : current.reminder;

    const nextSchedule =
      schedule !== undefined
        ? normalizeSchedule(schedule, current.schedule || {}, current.scheduledDate || today)
        : current.schedule;

    const updated = {
      ...current,
      title: title !== undefined ? String(title).trim().slice(0, 140) : current.title,
      category: category !== undefined ? normalizeCategory(category) : current.category,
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
          ? nextType === 'timed'
            ? Math.max(1, Number(targetMinutes) || 30)
            : 0
          : current.targetMinutes,
      status: nextState.status,
      completed: nextState.completed,
      completedDates: nextState.completedDates,
      failedDates: nextState.failedDates,
      spentMinutes: nextSpent,
      reminder: nextRem,
      reminderTime: nextRem.time,
      reminderEnabled: nextRem.enabled,
      schedule: nextSchedule,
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
