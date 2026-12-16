export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Mon-first ordering for clean UI weekday pills
export const WEEKDAYS = [
  { id: 1, short: 'Mon', letter: 'M' },
  { id: 2, short: 'Tue', letter: 'T' },
  { id: 3, short: 'Wed', letter: 'W' },
  { id: 4, short: 'Thu', letter: 'T' },
  { id: 5, short: 'Fri', letter: 'F' },
  { id: 6, short: 'Sat', letter: 'S' },
  { id: 0, short: 'Sun', letter: 'S' },
];

export const INTERVAL_HOURS_OPTIONS = [1, 2, 3, 4, 6, 8, 12];

export const PRIORITY_STYLES = {
  high: {
    label: 'High',
    dot: 'bg-rose-500',
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-blue-500',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  low: {
    label: 'Low',
    dot: 'bg-slate-400',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function formatLocalDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDateISO(isoDate) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return new Date();
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatMonthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const today = formatLocalDateISO();
  if (isoDate === today) return 'Today';

  const tmr = new Date();
  tmr.setDate(tmr.getDate() + 1);
  if (isoDate === formatLocalDateISO(tmr)) return 'Tomorrow';

  const yst = new Date();
  yst.setDate(yst.getDate() - 1);
  if (isoDate === formatLocalDateISO(yst)) return 'Yesterday';

  const d = parseLocalDateISO(isoDate);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatLongDate(isoDate) {
  const d = parseLocalDateISO(isoDate);
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getNormalizedReminder(task) {
  const r = task?.reminder;
  if (r && typeof r === 'object') {
    return {
      enabled: Boolean(r.enabled),
      type: r.type || 'daily',
      time: r.time || task.reminderTime || '09:00',
      intervalHours: Number(r.intervalHours) || 2,
      daysOfWeek: Array.isArray(r.daysOfWeek) && r.daysOfWeek.length > 0 ? r.daysOfWeek : [1],
      sound: r.sound !== false,
    };
  }
  return {
    enabled: Boolean(task?.reminderEnabled && task?.reminderTime),
    type: 'daily',
    time: task?.reminderTime || '09:00',
    intervalHours: 2,
    daysOfWeek: [1, 2, 3, 4, 5],
    sound: true,
  };
}

export function formatReminderLabel(taskOrReminder, scheduledDate = '') {
  const rem =
    taskOrReminder && taskOrReminder.reminder !== undefined
      ? getNormalizedReminder(taskOrReminder)
      : taskOrReminder;

  if (!rem || !rem.enabled) return 'No reminder';

  const time = rem.time || '09:00';
  const days = (rem.daysOfWeek || [1])
    .slice()
    .sort((a, b) => (a === 0 ? 7 : a) - (b === 0 ? 7 : b))
    .map((d) => DAY_SHORT[d])
    .filter(Boolean);

  switch (rem.type) {
    case 'interval': {
      const hrs = Number(rem.intervalHours) || 2;
      return `Every ${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
    }
    case 'daily':
      return `Daily · ${time}`;
    case 'weekdays':
      return `Mon–Fri · ${time}`;
    case 'mon-to-mon':
      return `Mon → Mon · ${time}`;
    case 'weekly':
      return `Weekly (${days[0] || 'Mon'}) · ${time}`;
    case 'custom':
      return `${days.length ? days.join(', ') : 'Custom'} · ${time}`;
    case 'once': {
      const dateStr = scheduledDate ? ` ${formatShortDate(scheduledDate)}` : '';
      return `Once${dateStr} · ${time}`;
    }
    default:
      return `${time}`;
  }
}

export function createDefaultReminder(preset = 'off') {
  const todayDay = new Date().getDay();
  switch (preset) {
    case 'daily':
      return { enabled: true, type: 'daily', time: '09:00', intervalHours: 2, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
    case 'every-1h':
      return { enabled: true, type: 'interval', time: '09:00', intervalHours: 1, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
    case 'every-2h':
      return { enabled: true, type: 'interval', time: '09:00', intervalHours: 2, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
    case 'every-4h':
      return { enabled: true, type: 'interval', time: '09:00', intervalHours: 4, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
    case 'weekdays':
      return { enabled: true, type: 'weekdays', time: '09:00', intervalHours: 2, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
    case 'mon-to-mon':
      return { enabled: true, type: 'mon-to-mon', time: '09:00', intervalHours: 2, daysOfWeek: [1], sound: true };
    case 'weekly':
      return { enabled: true, type: 'weekly', time: '09:00', intervalHours: 2, daysOfWeek: [todayDay], sound: true };
    case 'custom':
      return { enabled: true, type: 'custom', time: '09:00', intervalHours: 2, daysOfWeek: [1, 3, 5], sound: true };
    case 'once':
      return { enabled: true, type: 'once', time: '18:00', intervalHours: 2, daysOfWeek: [todayDay], sound: true };
    default:
      return { enabled: false, type: 'daily', time: '09:00', intervalHours: 2, daysOfWeek: [1, 2, 3, 4, 5], sound: true };
  }
}

/**
 * Mirrors backend/routes/calendarRoutes.js so the Calendar side panel
 * always displays the exact tasks counted for any given calendar day.
 */
export function getTaskCreatedISO(task) {
  const candidates = [];
  if (task?.createdAt) {
    const parsed = new Date(task.createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      candidates.push(formatLocalDateISO(parsed));
    }
  }
  if (task?.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(task.scheduledDate)) {
    candidates.push(task.scheduledDate);
  }
  for (const d of task?.completedDates || []) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) candidates.push(d);
  }
  if (candidates.length === 0) return formatLocalDateISO();
  return candidates.sort()[0];
}

export function taskAppliesToDate(task, isoDate) {
  if (!task || !isoDate) return false;
  if (task.taskType === 'daily') {
    const createdISO = getTaskCreatedISO(task);
    return isoDate >= createdISO || (task.completedDates || []).includes(isoDate);
  }
  if (task.scheduledDate === isoDate) return true;
  if ((task.completedDates || []).includes(isoDate)) return true;
  if ((task.failedDates || []).includes(isoDate)) return true;

  const rem = getNormalizedReminder(task);
  if (!rem.enabled) return false;

  const weekday = parseLocalDateISO(isoDate).getDay();
  if (rem.type === 'daily' || rem.type === 'interval') return true;
  if (rem.type === 'weekdays') return weekday >= 1 && weekday <= 5;
  if (rem.type === 'mon-to-mon') return weekday === 1;
  if (rem.type === 'weekly' || rem.type === 'custom') {
    return (rem.daysOfWeek || []).includes(weekday);
  }
  return false;
}

/**
 * Evaluates whether an active task's reminder should trigger right now.
 * Supports clock-time schedules (once, daily, weekdays, mon-to-mon, weekly, custom)
 * and true interval schedules (every N hours).
 */
export function getTaskStatus(task) {
  if (task?.status === 'failed') return 'failed';
  if (task?.status === 'completed' || task?.completed) return 'completed';
  return 'active';
}

export function formatRemainingTime(remainingSeconds, showSeconds = false) {
  const secs = Math.max(0, Math.floor(Number(remainingSeconds) || 0));
  if (secs <= 0) return 'Goal reached';

  const hours = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  const remSecs = secs % 60;

  if (showSeconds) {
    if (hours > 0) {
      return `${hours}h ${String(mins).padStart(2, '0')}m ${String(remSecs).padStart(2, '0')}s left`;
    }
    return `${mins}m ${String(remSecs).padStart(2, '0')}s left`;
  }

  const totalMins = Math.ceil(secs / 60);
  if (totalMins < 60) return `${totalMins}m left`;
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return m === 0 ? `${h}h left` : `${h}h ${m}m left`;
}

export function evaluateDueReminder(task, now, firedKeysSet, intervalLastFiredMap, sessionStartMs) {
  if (!task || getTaskStatus(task) !== 'active') return null;
  const rem = getNormalizedReminder(task);
  if (!rem.enabled) return null;

  if (rem.type === 'interval') {
    const intervalMs = Math.max(1, Number(rem.intervalHours) || 2) * 3600 * 1000;
    const lastFired = intervalLastFiredMap.get(task._id) ?? sessionStartMs;
    if (now.getTime() - lastFired >= intervalMs) {
      intervalLastFiredMap.set(task._id, now.getTime());
      return {
        task,
        reminder: rem,
        triggerLabel: formatReminderLabel(rem, task.scheduledDate),
      };
    }
    return null;
  }

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;
  if (rem.time !== currentHHMM) return null;

  const todayISO = formatLocalDateISO(now);
  const weekday = now.getDay();

  let dayMatches = false;
  if (rem.type === 'daily') dayMatches = true;
  else if (rem.type === 'once') dayMatches = !task.scheduledDate || task.scheduledDate === todayISO;
  else if (rem.type === 'weekdays') dayMatches = weekday >= 1 && weekday <= 5;
  else if (rem.type === 'mon-to-mon') dayMatches = weekday === 1;
  else if (rem.type === 'weekly' || rem.type === 'custom') {
    dayMatches = (rem.daysOfWeek || []).includes(weekday);
  }

  if (!dayMatches) return null;

  const key = `${task._id}@${todayISO}@${currentHHMM}`;
  if (firedKeysSet.has(key)) return null;

  firedKeysSet.add(key);
  return {
    task,
    reminder: rem,
    triggerLabel: formatReminderLabel(rem, task.scheduledDate),
  };
}
