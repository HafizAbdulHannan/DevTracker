export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Mon-first ordering for clean UI weekday pills
export const WEEKDAYS = [
  { id: 1, short: 'Mon', full: 'Monday', letter: 'M' },
  { id: 2, short: 'Tue', full: 'Tuesday', letter: 'T' },
  { id: 3, short: 'Wed', full: 'Wednesday', letter: 'W' },
  { id: 4, short: 'Thu', full: 'Thursday', letter: 'T' },
  { id: 5, short: 'Fri', full: 'Friday', letter: 'F' },
  { id: 6, short: 'Sat', full: 'Saturday', letter: 'S' },
  { id: 0, short: 'Sun', full: 'Sunday', letter: 'S' },
];

export const WEEK_ORDINALS = [
  { value: 1, label: '1st' },
  { value: 2, label: '2nd' },
  { value: 3, label: '3rd' },
  { value: 4, label: '4th' },
  { value: -1, label: 'Last' },
];

export const CUSTOM_SCHEDULE_MODES = [
  { id: 'daily_fixed', label: 'Daily — Fixed Timing' },
  { id: 'daily_per_day', label: 'Daily — Different Timing per Day' },
  { id: 'every_n_days', label: 'Every N Days' },
  { id: 'monthly_date', label: 'Every Nth Date of Month' },
  { id: 'every_n_weeks', label: 'Every N Weeks (Selected Days)' },
  { id: 'nth_weekday_of_month', label: "Every Nth Week's Day (e.g. 2nd Wed)" },
  { id: 'every_n_months_date', label: 'Every Nth Date of Every N Months' },
  { id: 'weekdays', label: 'Specific Days of Week' },
];

export const INTERVAL_HOURS_OPTIONS = [1, 2, 3, 4, 6, 8, 12];

export const DEFAULT_CATEGORIES = ['Coding', 'Study', 'Habit', 'Work', 'Personal'];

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

function formatOrdinal(n) {
  const num = Number(n);
  if (num === -1) return 'Last';
  const mod100 = num % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${num}th`;
  switch (num % 10) {
    case 1:
      return `${num}st`;
    case 2:
      return `${num}nd`;
    case 3:
      return `${num}rd`;
    default:
      return `${num}th`;
  }
}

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

function defaultDayTimes(time = '09:00') {
  return {
    0: time,
    1: time,
    2: time,
    3: time,
    4: time,
    5: time,
    6: time,
  };
}

export function getNormalizedReminder(task) {
  const r = task?.reminder;
  const fallbackTime = r?.time || task?.reminderTime || '09:00';
  const today = formatLocalDateISO();

  if (r && typeof r === 'object') {
    const dayTimes = {
      ...defaultDayTimes(fallbackTime),
      ...(r.dayTimes && typeof r.dayTimes === 'object' ? r.dayTimes : {}),
    };
    return {
      enabled: Boolean(r.enabled),
      type: r.type || 'daily',
      time: fallbackTime,
      intervalHours: Number(r.intervalHours) || 2,
      daysOfWeek: Array.isArray(r.daysOfWeek) && r.daysOfWeek.length > 0 ? r.daysOfWeek : [1],
      sound: r.sound !== false,
      customMode: r.customMode || 'weekdays',
      dayTimes,
      intervalDays: Math.max(1, Number(r.intervalDays) || 2),
      intervalWeeks: Math.max(1, Number(r.intervalWeeks) || 2),
      intervalMonths: Math.max(1, Number(r.intervalMonths) || 2),
      dayOfMonth: Math.max(1, Math.min(31, Number(r.dayOfMonth) || 1)),
      weekOfMonth: [1, 2, 3, 4, -1].includes(Number(r.weekOfMonth)) ? Number(r.weekOfMonth) : 2,
      nthWeekday: r.nthWeekday !== undefined ? Number(r.nthWeekday) : 3,
      startDate: r.startDate || task?.scheduledDate || today,
    };
  }
  return {
    enabled: Boolean(task?.reminderEnabled && task?.reminderTime),
    type: 'daily',
    time: fallbackTime,
    intervalHours: 2,
    daysOfWeek: [1, 2, 3, 4, 5],
    sound: true,
    customMode: 'daily_fixed',
    dayTimes: defaultDayTimes(fallbackTime),
    intervalDays: 2,
    intervalWeeks: 2,
    intervalMonths: 2,
    dayOfMonth: 1,
    weekOfMonth: 2,
    nthWeekday: 3,
    startDate: task?.scheduledDate || today,
  };
}

export function formatClockTime(hhmm = '09:00', timeFormat = '12h') {
  const [hStr, mStr] = String(hhmm || '09:00').split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return String(hhmm || '09:00');
  const mm = String(Math.max(0, Math.min(59, m))).padStart(2, '0');
  const hh = ((h % 24) + 24) % 24;
  if (timeFormat === '24h') return `${String(hh).padStart(2, '0')}:${mm}`;
  const suffix = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm} ${suffix}`;
}

export function formatReminderLabel(taskOrReminder, scheduledDate = '', timeFormat = '12h') {
  const rem =
    taskOrReminder && taskOrReminder.reminder !== undefined
      ? getNormalizedReminder(taskOrReminder)
      : taskOrReminder;

  if (!rem || !rem.enabled) return 'No reminder';

  const rawTime = rem.time || '09:00';
  const time = formatClockTime(rawTime, timeFormat);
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
    case 'once': {
      const dateStr = scheduledDate ? ` ${formatShortDate(scheduledDate)}` : '';
      return `Once${dateStr} · ${time}`;
    }
    case 'custom': {
      const mode = rem.customMode || 'weekdays';
      if (mode === 'daily_fixed') return `Daily Fixed · ${time}`;
      if (mode === 'daily_per_day') {
        const count = (rem.daysOfWeek || []).length;
        if (count <= 2) {
          const summary = (rem.daysOfWeek || [])
            .map((d) => `${DAY_SHORT[d]} ${formatClockTime(rem.dayTimes?.[String(d)] || rawTime, timeFormat)}`)
            .join(', ');
          return summary || `Per-Day · ${time}`;
        }
        return `Per-Day (${count} days, custom times)`;
      }
      if (mode === 'every_n_days') {
        const n = Number(rem.intervalDays) || 2;
        return `Every ${n} ${n === 1 ? 'day' : 'days'} · ${time}`;
      }
      if (mode === 'monthly_date') {
        return `${formatOrdinal(rem.dayOfMonth || 1)} of month · ${time}`;
      }
      if (mode === 'every_n_weeks') {
        const w = Number(rem.intervalWeeks) || 2;
        return `Every ${w}w (${days.join(', ') || 'Mon'}) · ${time}`;
      }
      if (mode === 'nth_weekday_of_month') {
        const ord = formatOrdinal(rem.weekOfMonth ?? 2);
        const dayName = DAY_SHORT[rem.nthWeekday ?? 3] || 'Wed';
        return `${ord} ${dayName} of month · ${time}`;
      }
      if (mode === 'every_n_months_date') {
        const m = Number(rem.intervalMonths) || 2;
        return `${formatOrdinal(rem.dayOfMonth || 1)} every ${m}mo · ${time}`;
      }
      return `${days.length ? days.join(', ') : 'Custom'} · ${time}`;
    }
    default:
      return `${time}`;
  }
}

export function createDefaultReminder(preset = 'off') {
  const today = formatLocalDateISO();
  const todayDay = new Date().getDay();
  const base = {
    enabled: false,
    type: 'daily',
    time: '09:00',
    intervalHours: 2,
    daysOfWeek: [1, 2, 3, 4, 5],
    sound: true,
    customMode: 'daily_fixed',
    dayTimes: defaultDayTimes('09:00'),
    intervalDays: 2,
    intervalWeeks: 2,
    intervalMonths: 2,
    dayOfMonth: new Date().getDate(),
    weekOfMonth: 2,
    nthWeekday: 3,
    startDate: today,
  };

  switch (preset) {
    case 'daily':
      return { ...base, enabled: true, type: 'daily' };
    case 'every-1h':
      return { ...base, enabled: true, type: 'interval', intervalHours: 1 };
    case 'every-2h':
      return { ...base, enabled: true, type: 'interval', intervalHours: 2 };
    case 'every-4h':
      return { ...base, enabled: true, type: 'interval', intervalHours: 4 };
    case 'weekdays':
      return { ...base, enabled: true, type: 'weekdays', daysOfWeek: [1, 2, 3, 4, 5] };
    case 'mon-to-mon':
      return { ...base, enabled: true, type: 'mon-to-mon', daysOfWeek: [1] };
    case 'weekly':
      return { ...base, enabled: true, type: 'weekly', daysOfWeek: [todayDay] };
    case 'custom':
      return {
        ...base,
        enabled: true,
        type: 'custom',
        customMode: 'daily_per_day',
        daysOfWeek: [1, 2, 3, 4, 5],
      };
    case 'once':
      return { ...base, enabled: true, type: 'once', time: '18:00', daysOfWeek: [todayDay] };
    default:
      return base;
  }
}

function parseIsoUtc(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    year: y,
    month: m,
    day: d,
    weekday: dt.getUTCDay(),
    utcMs: dt.getTime(),
    daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
  };
}

function mondayUtcMs(parts) {
  const offset = (parts.weekday + 6) % 7;
  return parts.utcMs - offset * 86400000;
}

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

/**
 * Mirrors backend/utils/reminderRules.js so Frontend UI, Calendar, and Browser alerts
 * match the 30-second backend Push/Email scheduler 100%.
 */
function evaluateReminderDate(task, rem, isoDate) {
  if (!rem || !rem.enabled) return { matches: false, time: '' };
  const cur = parseIsoUtc(isoDate);
  if (!cur) return { matches: false, time: '' };

  const defaultTime = rem.time || '09:00';
  if (rem.type === 'interval' || rem.type === 'daily') {
    return { matches: true, time: defaultTime };
  }
  if (rem.type === 'once') {
    return { matches: !task?.scheduledDate || task.scheduledDate === isoDate, time: defaultTime };
  }
  if (rem.type === 'weekdays') {
    return { matches: cur.weekday >= 1 && cur.weekday <= 5, time: defaultTime };
  }
  if (rem.type === 'mon-to-mon') {
    return { matches: cur.weekday === 1, time: defaultTime };
  }
  if (rem.type === 'weekly') {
    return { matches: (rem.daysOfWeek || [1]).includes(cur.weekday), time: defaultTime };
  }
  if (rem.type === 'custom') {
    const mode = rem.customMode || 'weekdays';
    const anchorISO = rem.startDate || task?.scheduledDate || getTaskCreatedISO(task);
    const anchor = parseIsoUtc(anchorISO) || cur;

    switch (mode) {
      case 'daily_fixed':
        return { matches: true, time: defaultTime };
      case 'daily_per_day': {
        if (!(rem.daysOfWeek || []).includes(cur.weekday)) return { matches: false, time: '' };
        return {
          matches: true,
          time: rem.dayTimes?.[String(cur.weekday)] || defaultTime,
        };
      }
      case 'every_n_days': {
        const n = Math.max(1, Number(rem.intervalDays) || 2);
        const diff = Math.round((cur.utcMs - anchor.utcMs) / 86400000);
        return { matches: diff >= 0 && diff % n === 0, time: defaultTime };
      }
      case 'monthly_date': {
        const target = Math.min(Math.max(1, Number(rem.dayOfMonth) || 1), cur.daysInMonth);
        return { matches: cur.day === target, time: defaultTime };
      }
      case 'every_n_weeks': {
        const w = Math.max(1, Number(rem.intervalWeeks) || 2);
        const diffW = Math.round((mondayUtcMs(cur) - mondayUtcMs(anchor)) / (7 * 86400000));
        const days = rem.daysOfWeek?.length ? rem.daysOfWeek : [anchor.weekday];
        return { matches: diffW >= 0 && diffW % w === 0 && days.includes(cur.weekday), time: defaultTime };
      }
      case 'nth_weekday_of_month': {
        const targetWd = Number(rem.nthWeekday ?? 3);
        const wom = [1, 2, 3, 4, -1].includes(Number(rem.weekOfMonth)) ? Number(rem.weekOfMonth) : 2;
        if (cur.weekday !== targetWd) return { matches: false, time: '' };
        const matches =
          wom === -1 ? cur.day + 7 > cur.daysInMonth : Math.floor((cur.day - 1) / 7) + 1 === wom;
        return { matches, time: defaultTime };
      }
      case 'every_n_months_date': {
        const mInt = Math.max(1, Number(rem.intervalMonths) || 2);
        const diffM = (cur.year - anchor.year) * 12 + (cur.month - anchor.month);
        const target = Math.min(Math.max(1, Number(rem.dayOfMonth) || 1), cur.daysInMonth);
        return { matches: diffM >= 0 && diffM % mInt === 0 && cur.day === target, time: defaultTime };
      }
      case 'weekdays':
      default:
        return { matches: (rem.daysOfWeek || [1, 3, 5]).includes(cur.weekday), time: defaultTime };
    }
  }
  return { matches: false, time: '' };
}

export function scheduleMatchesDate(task, isoDate) {
  const sch = task?.schedule;
  if (!sch?.isScheduled || !isoDate) return false;
  const cur = parseIsoUtc(isoDate);
  if (!cur) return false;

  // Daily schedule applies on its scheduledDate (or within start..endDate span)
  if (sch.scope === 'daily') {
    const startISO = task.scheduledDate || isoDate;
    if (sch.endDate && /^\d{4}-\d{2}-\d{2}$/.test(sch.endDate)) {
      return isoDate >= startISO && isoDate <= sch.endDate;
    }
    if (task.taskType === 'daily') return isoDate >= startISO;
    return task.scheduledDate === isoDate;
  }

  // Weekly schedule applies on chosen days of week starting from scheduledDate
  if (sch.scope === 'weekly') {
    const startISO = task.scheduledDate || isoDate;
    if (isoDate < startISO) return false;
    if (sch.endDate && /^\d{4}-\d{2}-\d{2}$/.test(sch.endDate) && isoDate > sch.endDate) {
      return false;
    }
    const days = Array.isArray(sch.daysOfWeek) && sch.daysOfWeek.length > 0
      ? sch.daysOfWeek
      : [parseIsoUtc(startISO)?.weekday ?? cur.weekday];
    return days.includes(cur.weekday);
  }

  // Monthly schedule applies on dayOfMonth of every month starting from scheduledDate
  if (sch.scope === 'monthly') {
    const startISO = task.scheduledDate || isoDate;
    if (isoDate < startISO) return false;
    if (sch.endDate && /^\d{4}-\d{2}-\d{2}$/.test(sch.endDate) && isoDate > sch.endDate) {
      return false;
    }
    const targetDay = Math.min(Math.max(1, Number(sch.dayOfMonth) || 1), cur.daysInMonth);
    return cur.day === targetDay;
  }

  // Yearly schedule applies on monthOfYear + dayOfMonth in the target year (or annually if reminder repeats)
  if (sch.scope === 'yearly') {
    const targetYear = Number(sch.year) || cur.year;
    const targetMonth = Math.max(1, Math.min(12, Number(sch.monthOfYear) || 1));
    const targetDay = Math.min(Math.max(1, Number(sch.dayOfMonth) || 1), cur.daysInMonth);
    return cur.year === targetYear && cur.month === targetMonth && cur.day === targetDay;
  }

  return false;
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
  if (scheduleMatchesDate(task, isoDate)) return true;

  const rem = getNormalizedReminder(task);
  if (!rem.enabled) return false;
  return evaluateReminderDate(task, rem, isoDate).matches;
}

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

  const todayISO = formatLocalDateISO(now);
  const evalRes = evaluateReminderDate(task, rem, todayISO);
  if (!evalRes.matches) return null;

  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;
  const targetHHMM = evalRes.time || rem.time;
  if (targetHHMM !== currentHHMM) return null;

  const key = `${task._id}@${todayISO}@${currentHHMM}`;
  if (firedKeysSet.has(key)) return null;

  firedKeysSet.add(key);
  return {
    task,
    reminder: rem,
    triggerLabel: formatReminderLabel(rem, task.scheduledDate),
  };
}
