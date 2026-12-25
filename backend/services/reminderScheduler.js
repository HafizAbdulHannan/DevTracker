import User from '../models/User.js';
import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';
import {
  getLocalTasks,
  getLocalUsers,
  setLocalTasks,
  setLocalUsers,
} from '../utils/localStore.js';
import { formatLocalDateISO } from '../controllers/taskController.js';
import {
  isEmailConfigured,
  sendReminderEmail,
  sendWebPushNotifications,
} from './notificationService.js';

let schedulerTimer = null;
let isTickRunning = false;

function getTaskStatus(task) {
  if (task?.status === 'failed') return 'failed';
  if (task?.status === 'completed' || task?.completed) return 'completed';
  return 'active';
}

function getNormalizedReminder(task) {
  const rem = task?.reminder && typeof task.reminder === 'object' ? task.reminder : {};
  const type = rem.type || 'daily';
  const time = rem.time || task?.reminderTime || '09:00';
  const enabled = Boolean(
    rem.enabled !== undefined ? rem.enabled : task?.reminderEnabled && Boolean(time)
  );
  return {
    enabled,
    type,
    time,
    intervalHours: Math.max(1, Math.min(24, Number(rem.intervalHours) || 2)),
    daysOfWeek: Array.isArray(rem.daysOfWeek) && rem.daysOfWeek.length > 0 ? rem.daysOfWeek : [1],
  };
}

function parseMinutesOfDay(hhmm) {
  const parts = String(hhmm || '').split(':');
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

/**
 * Evaluates whether a task reminder should fire right now on the server.
 * Uses persisted lastReminderKey + lastReminderSentAt to guarantee exactly-once delivery per slot.
 */
function evaluateServerReminder(task, now) {
  if (getTaskStatus(task) !== 'active') return null;

  const rem = getNormalizedReminder(task);
  if (!rem.enabled) return null;

  const todayISO = formatLocalDateISO(now);
  const weekday = now.getDay();

  // For untimed daily tasks, skip reminding again if today is already completed/failed
  if (task.taskType === 'daily') {
    if ((task.completedDates || []).includes(todayISO) || (task.failedDates || []).includes(todayISO)) {
      return null;
    }
  }

  // 1) Interval reminders: every N hours
  if (rem.type === 'interval') {
    const intervalMs = rem.intervalHours * 60 * 60 * 1000;
    const baseline = task.lastReminderSentAt
      ? new Date(task.lastReminderSentAt).getTime()
      : task.createdAt
      ? new Date(task.createdAt).getTime()
      : now.getTime();
    if (Number.isNaN(baseline) || now.getTime() - baseline < intervalMs) {
      return null;
    }
    const slotKey = `interval:${Math.floor(now.getTime() / intervalMs)}`;
    if (task.lastReminderKey === slotKey) return null;
    return {
      slotKey,
      triggerLabel: `Every ${rem.intervalHours}h Reminder`,
    };
  }

  // 2) Clock-based schedules: once, daily, weekdays, mon-to-mon, weekly, custom
  const targetMin = parseMinutesOfDay(rem.time);
  if (targetMin === null) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  // Fire within [targetMin, targetMin + 2] window so a 30s tick never misses it
  if (nowMin < targetMin || nowMin > targetMin + 2) return null;

  let matchesDay = false;
  let triggerLabel = `Reminder (${rem.time})`;

  switch (rem.type) {
    case 'once':
      matchesDay = (task.scheduledDate || todayISO) === todayISO;
      triggerLabel = `Scheduled · ${rem.time}`;
      break;
    case 'daily':
      matchesDay = true;
      triggerLabel = `Daily · ${rem.time}`;
      break;
    case 'weekdays':
      matchesDay = weekday >= 1 && weekday <= 5;
      triggerLabel = `Weekdays · ${rem.time}`;
      break;
    case 'mon-to-mon':
      matchesDay = weekday === 1;
      triggerLabel = `Mon to Mon · ${rem.time}`;
      break;
    case 'weekly':
    case 'custom':
      matchesDay = rem.daysOfWeek.includes(weekday);
      triggerLabel = `Weekly · ${rem.time}`;
      break;
    default:
      matchesDay = false;
  }

  if (!matchesDay) return null;

  const slotKey = `${rem.type}:${todayISO}:${rem.time}`;
  if (task.lastReminderKey === slotKey) return null;

  return { slotKey, triggerLabel };
}

async function markTaskReminded(taskId, slotKey, now) {
  if (getDbStatus() === 'mongodb') {
    await Task.updateOne(
      { _id: taskId },
      { $set: { lastReminderKey: slotKey, lastReminderSentAt: now } }
    );
    return;
  }

  const allTasks = getLocalTasks();
  const idx = allTasks.findIndex((t) => String(t._id) === String(taskId));
  if (idx !== -1) {
    const next = [...allTasks];
    next[idx] = {
      ...next[idx],
      lastReminderKey: slotKey,
      lastReminderSentAt: now.toISOString(),
    };
    setLocalTasks(next);
  }
}

async function pruneExpiredSubscriptions(userId, expiredEndpoints) {
  if (!expiredEndpoints || expiredEndpoints.length === 0) return;
  const expiredSet = new Set(expiredEndpoints);

  if (getDbStatus() === 'mongodb') {
    await User.updateOne(
      { _id: userId },
      { $pull: { pushSubscriptions: { endpoint: { $in: expiredEndpoints } } } }
    );
    return;
  }

  const users = getLocalUsers();
  const idx = users.findIndex((u) => String(u._id) === String(userId));
  if (idx !== -1) {
    const next = [...users];
    next[idx] = {
      ...next[idx],
      pushSubscriptions: (next[idx].pushSubscriptions || []).filter(
        (s) => !expiredSet.has(s.endpoint)
      ),
    };
    setLocalUsers(next);
  }
}

async function runReminderTick() {
  if (isTickRunning) return;
  isTickRunning = true;

  try {
    const now = new Date();
    let users = [];
    let tasks = [];

    if (getDbStatus() === 'mongodb') {
      [users, tasks] = await Promise.all([
        User.find({ status: 'active' }).lean(),
        Task.find({
          status: 'active',
          $or: [{ 'reminder.enabled': true }, { reminderEnabled: true }],
        }).lean(),
      ]);
    } else {
      users = getLocalUsers().filter((u) => u.status === 'active');
      tasks = getLocalTasks().filter(
        (t) =>
          getTaskStatus(t) === 'active' &&
          (t.reminder?.enabled || t.reminderEnabled)
      );
    }

    if (users.length === 0 || tasks.length === 0) return;
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    for (const task of tasks) {
      const owner = userMap.get(String(task.userId));
      if (!owner) continue;

      const hit = evaluateServerReminder(task, now);
      if (!hit) continue;

      // Record slot immediately so concurrent ticks never duplicate
      await markTaskReminded(task._id, hit.slotKey, now);

      const pushSubs = owner.pushSubscriptions || [];
      if (pushSubs.length > 0) {
        const pushRes = await sendWebPushNotifications(pushSubs, {
          title: `DevTracker · ${hit.triggerLabel}`,
          body: `Time to complete: ${task.title}`,
          tag: `task-${task._id}-${hit.slotKey}`,
          url: '/',
          taskId: String(task._id),
        });
        if (pushRes.expiredEndpoints.length > 0) {
          await pruneExpiredSubscriptions(owner._id, pushRes.expiredEndpoints);
        }
      }

      if (owner.emailRemindersEnabled !== false && isEmailConfigured()) {
        await sendReminderEmail({
          to: owner.email,
          userName: owner.name,
          taskTitle: task.title,
          category: task.category || 'Task',
          priority: task.priority || 'medium',
          targetMinutes: Number(task.targetMinutes) || 0,
          triggerLabel: hit.triggerLabel,
        });
      }
    }
  } catch (err) {
    console.error('[ReminderScheduler Error]', err.message);
  } finally {
    isTickRunning = false;
  }
}

export function startReminderScheduler() {
  if (schedulerTimer) return;
  // Run initial check shortly after boot, then every 30 seconds
  setTimeout(() => void runReminderTick(), 4000);
  schedulerTimer = setInterval(() => void runReminderTick(), 30 * 1000);
  console.log(
    `[ReminderScheduler] Active (30s interval) · Background Push: Ready · SMTP Email: ${
      isEmailConfigured() ? 'Configured' : 'Awaiting SMTP credentials in backend/.env'
    }`
  );
}
