import User from '../models/User.js';
import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';
import {
  getLocalTasks,
  getLocalUsers,
  setLocalTasks,
  setLocalUsers,
} from '../utils/localStore.js';
import {
  evaluateReminderOnDate,
  normalizeReminder,
} from '../utils/reminderRules.js';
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

function getNormalizedReminder(task, fallbackISO = '') {
  const rem = task?.reminder && typeof task.reminder === 'object' ? task.reminder : {};
  const enabled = Boolean(
    rem.enabled !== undefined ? rem.enabled : task?.reminderEnabled && Boolean(task?.reminderTime)
  );
  return normalizeReminder(
    {
      ...rem,
      enabled,
      time: rem.time || task?.reminderTime || '09:00',
    },
    {},
    task?.scheduledDate || fallbackISO
  );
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

const WEEKDAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * Computes exact local date, weekday, and clock minutes inside a user's IANA timezone
 * (e.g. 'Asia/Karachi'), so cloud servers running on UTC fire reminders at the user's exact local time.
 */
export function getZonedClockParts(date, timeZone = 'Asia/Karachi') {
  let tz = String(timeZone || 'Asia/Karachi').trim();
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    tz = 'UTC';
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  }

  const parts = formatter.formatToParts(date);
  const pick = (type) => parts.find((p) => p.type === type)?.value || '';
  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  const rawHour = Number(pick('hour')) || 0;
  const hours = rawHour === 24 ? 0 : rawHour;
  const minutes = Number(pick('minute')) || 0;
  const weekday = WEEKDAY_MAP[pick('weekday')] ?? date.getUTCDay();

  return {
    timeZone: tz,
    isoDate: `${year}-${month}-${day}`,
    hours,
    minutes,
    nowMin: hours * 60 + minutes,
    weekday,
  };
}

/**
 * Evaluates whether a task reminder should fire right now on the server in the owner's timezone.
 * Uses persisted lastReminderKey + lastReminderSentAt to guarantee exactly-once delivery per slot.
 */
function evaluateServerReminder(task, now, ownerTimeZone = 'Asia/Karachi') {
  if (getTaskStatus(task) !== 'active') return null;

  const zoned = getZonedClockParts(now, ownerTimeZone);
  const todayISO = zoned.isoDate;

  const rem = getNormalizedReminder(task, todayISO);
  if (!rem.enabled) return null;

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

  // 2) Calendar & Custom schedules (once, daily, weekdays, mon-to-mon, weekly, all 7 custom modes)
  const dateEval = evaluateReminderOnDate(task, rem, todayISO);
  if (!dateEval.matches) return null;

  const targetTime = dateEval.time || rem.time;
  const targetMin = parseMinutesOfDay(targetTime);
  if (targetMin === null) return null;

  const nowMin = zoned.nowMin;
  // Fire within [targetMin, targetMin + 2] window so a 30s tick never misses it
  if (nowMin < targetMin || nowMin > targetMin + 2) return null;

  const slotKey = `${rem.type}:${rem.customMode || ''}:${todayISO}:${targetTime}`;
  if (task.lastReminderKey === slotKey) return null;

  return { slotKey, triggerLabel: dateEval.triggerLabel || `Reminder (${targetTime})` };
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

      const hit = evaluateServerReminder(task, now, owner.timezone || 'Asia/Karachi');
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
