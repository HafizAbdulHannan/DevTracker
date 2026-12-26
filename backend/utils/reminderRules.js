export const VALID_TASK_TYPES = ['timed', 'daily', 'reminder', 'task'];

export const VALID_REMINDER_TYPES = [
  'once',
  'daily',
  'interval',
  'weekly',
  'weekdays',
  'mon-to-mon',
  'custom',
];

export const VALID_CUSTOM_MODES = [
  'weekdays',
  'daily_fixed',
  'daily_per_day',
  'every_n_days',
  'monthly_date',
  'every_n_weeks',
  'nth_weekday_of_month',
  'every_n_months_date',
];

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ORDINALS = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', '-1': 'Last' };

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function sanitizeDayTimes(input, fallbackTime = '09:00') {
  const out = {};
  if (input && typeof input === 'object') {
    for (let d = 0; d <= 6; d += 1) {
      const raw = input[String(d)] ?? input[d];
      if (raw && HHMM_RE.test(String(raw).trim())) {
        out[String(d)] = String(raw).trim();
      }
    }
  }
  if (Object.keys(out).length === 0) {
    for (let d = 0; d <= 6; d += 1) {
      out[String(d)] = HHMM_RE.test(fallbackTime) ? fallbackTime : '09:00';
    }
  }
  return out;
}

export function normalizeReminder(input, fallback = {}, defaultDateISO = '') {
  const src = input && typeof input === 'object' ? input : {};
  const fb = fallback && typeof fallback === 'object' ? fallback : {};

  const type = VALID_REMINDER_TYPES.includes(src.type)
    ? src.type
    : VALID_REMINDER_TYPES.includes(fb.type)
    ? fb.type
    : 'daily';

  const rawTime = src.time !== undefined ? String(src.time || '').trim() : fb.time || '09:00';
  const time = HHMM_RE.test(rawTime) ? rawTime : '09:00';

  const intervalHours = clampInt(src.intervalHours ?? fb.intervalHours, 1, 24, 2);

  const daysOfWeek = Array.isArray(src.daysOfWeek)
    ? [...new Set(src.daysOfWeek.map(Number).filter((n) => n >= 0 && n <= 6))].sort()
    : Array.isArray(fb.daysOfWeek)
    ? fb.daysOfWeek
    : type === 'mon-to-mon'
    ? [1]
    : [1, 2, 3, 4, 5];

  const customMode = VALID_CUSTOM_MODES.includes(src.customMode)
    ? src.customMode
    : VALID_CUSTOM_MODES.includes(fb.customMode)
    ? fb.customMode
    : 'daily_fixed';

  const dayTimes = sanitizeDayTimes(src.dayTimes ?? fb.dayTimes, time);
  const intervalDays = clampInt(src.intervalDays ?? fb.intervalDays, 1, 365, 2);
  const intervalWeeks = clampInt(src.intervalWeeks ?? fb.intervalWeeks, 1, 52, 2);
  const intervalMonths = clampInt(src.intervalMonths ?? fb.intervalMonths, 1, 12, 2);
  const dayOfMonth = clampInt(src.dayOfMonth ?? fb.dayOfMonth, 1, 31, 1);

  const rawWeekOfMonth = Number(src.weekOfMonth ?? fb.weekOfMonth ?? 1);
  const weekOfMonth = [1, 2, 3, 4, -1].includes(rawWeekOfMonth) ? rawWeekOfMonth : 1;

  const nthWeekday = clampInt(src.nthWeekday ?? fb.nthWeekday, 0, 6, 3);

  const rawStart = String(src.startDate ?? fb.startDate ?? defaultDateISO ?? '').trim();
  const startDate = ISO_DATE_RE.test(rawStart) ? rawStart : defaultDateISO || '';

  const enabled =
    src.enabled !== undefined
      ? Boolean(src.enabled)
      : fb.enabled !== undefined
      ? Boolean(fb.enabled)
      : false;

  const sound = src.sound !== undefined ? Boolean(src.sound) : fb.sound ?? true;

  return {
    enabled: enabled && (type === 'interval' || Boolean(time)),
    type,
    time,
    intervalHours,
    daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [1],
    sound,
    customMode,
    dayTimes,
    intervalDays,
    intervalWeeks,
    intervalMonths,
    dayOfMonth,
    weekOfMonth,
    nthWeekday,
    startDate,
  };
}

function parseIsoParts(iso) {
  if (!ISO_DATE_RE.test(String(iso || ''))) return null;
  const [y, m, d] = String(iso).split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, m - 1, d));
  return {
    year: y,
    month: m,
    day: d,
    weekday: utcDate.getUTCDay(),
    utcMs: utcDate.getTime(),
    daysInMonth: new Date(Date.UTC(y, m, 0)).getUTCDate(),
  };
}

function mondayUtcMs(parts) {
  // Monday-based week anchor so "every 2 weeks" counts calendar weeks cleanly
  const offsetFromMonday = (parts.weekday + 6) % 7;
  return parts.utcMs - offsetFromMonday * 86400000;
}

function getAnchorISO(task, rem, fallbackISO) {
  if (ISO_DATE_RE.test(String(rem?.startDate || ''))) return rem.startDate;
  if (ISO_DATE_RE.test(String(task?.scheduledDate || ''))) return task.scheduledDate;
  if (task?.createdAt) {
    const sliced = String(task.createdAt).slice(0, 10);
    if (ISO_DATE_RE.test(sliced)) return sliced;
  }
  return fallbackISO;
}

/**
 * Evaluates whether a reminder applies to a specific calendar date (YYYY-MM-DD),
 * returning { matches: boolean, time: 'HH:mm', triggerLabel: string }.
 */
export function evaluateReminderOnDate(task, rem, isoDate) {
  if (!rem || !rem.enabled) return { matches: false, time: '', triggerLabel: '' };
  const dateParts = parseIsoParts(isoDate);
  if (!dateParts) return { matches: false, time: '', triggerLabel: '' };

  const { year, month, day, weekday, daysInMonth } = dateParts;
  const defaultTime = rem.time || '09:00';

  if (rem.type === 'interval') {
    return {
      matches: true,
      time: defaultTime,
      triggerLabel: `Every ${rem.intervalHours || 2}h Reminder`,
    };
  }

  if (rem.type === 'once') {
    const target = task?.scheduledDate || isoDate;
    return {
      matches: target === isoDate,
      time: defaultTime,
      triggerLabel: `Scheduled · ${defaultTime}`,
    };
  }

  if (rem.type === 'daily') {
    return { matches: true, time: defaultTime, triggerLabel: `Daily · ${defaultTime}` };
  }

  if (rem.type === 'weekdays') {
    return {
      matches: weekday >= 1 && weekday <= 5,
      time: defaultTime,
      triggerLabel: `Mon–Fri · ${defaultTime}`,
    };
  }

  if (rem.type === 'mon-to-mon') {
    return {
      matches: weekday === 1,
      time: defaultTime,
      triggerLabel: `Mon → Mon · ${defaultTime}`,
    };
  }

  if (rem.type === 'weekly') {
    const days = rem.daysOfWeek || [1];
    return {
      matches: days.includes(weekday),
      time: defaultTime,
      triggerLabel: `Weekly (${DAY_NAMES[weekday]}) · ${defaultTime}`,
    };
  }

  if (rem.type === 'custom') {
    const mode = rem.customMode || 'weekdays';
    const anchorISO = getAnchorISO(task, rem, isoDate);
    const anchor = parseIsoParts(anchorISO) || dateParts;

    switch (mode) {
      case 'daily_fixed':
        return {
          matches: true,
          time: defaultTime,
          triggerLabel: `Daily Fixed · ${defaultTime}`,
        };

      case 'daily_per_day': {
        const days = Array.isArray(rem.daysOfWeek) ? rem.daysOfWeek : [];
        if (!days.includes(weekday)) return { matches: false, time: '', triggerLabel: '' };
        const dayTime =
          (rem.dayTimes && rem.dayTimes[String(weekday)]) || defaultTime;
        return {
          matches: true,
          time: dayTime,
          triggerLabel: `${DAY_NAMES[weekday]} · ${dayTime}`,
        };
      }

      case 'every_n_days': {
        const n = Math.max(1, Number(rem.intervalDays) || 2);
        const diffDays = Math.round((dateParts.utcMs - anchor.utcMs) / 86400000);
        const matches = diffDays >= 0 && diffDays % n === 0;
        return {
          matches,
          time: defaultTime,
          triggerLabel: `Every ${n}d · ${defaultTime}`,
        };
      }

      case 'monthly_date': {
        const targetDay = Math.min(Math.max(1, Number(rem.dayOfMonth) || 1), daysInMonth);
        const matches = day === targetDay;
        return {
          matches,
          time: defaultTime,
          triggerLabel: `Monthly (${rem.dayOfMonth || 1}) · ${defaultTime}`,
        };
      }

      case 'every_n_weeks': {
        const n = Math.max(1, Number(rem.intervalWeeks) || 2);
        const days = Array.isArray(rem.daysOfWeek) && rem.daysOfWeek.length > 0 ? rem.daysOfWeek : [anchor.weekday];
        const diffWeeks = Math.round((mondayUtcMs(dateParts) - mondayUtcMs(anchor)) / (7 * 86400000));
        const matches = diffWeeks >= 0 && diffWeeks % n === 0 && days.includes(weekday);
        return {
          matches,
          time: defaultTime,
          triggerLabel: `Every ${n}w (${DAY_NAMES[weekday]}) · ${defaultTime}`,
        };
      }

      case 'nth_weekday_of_month': {
        const targetWd = clampInt(rem.nthWeekday, 0, 6, 3);
        const wom = [1, 2, 3, 4, -1].includes(Number(rem.weekOfMonth)) ? Number(rem.weekOfMonth) : 1;
        if (weekday !== targetWd) return { matches: false, time: '', triggerLabel: '' };
        const matches =
          wom === -1
            ? day + 7 > daysInMonth
            : Math.floor((day - 1) / 7) + 1 === wom;
        return {
          matches,
          time: defaultTime,
          triggerLabel: `${ORDINALS[wom] || `${wom}th`} ${DAY_NAMES[targetWd]} · ${defaultTime}`,
        };
      }

      case 'every_n_months_date': {
        const mInterval = Math.max(1, Number(rem.intervalMonths) || 2);
        const diffMonths = (year - anchor.year) * 12 + (month - anchor.month);
        const targetDay = Math.min(Math.max(1, Number(rem.dayOfMonth) || 1), daysInMonth);
        const matches = diffMonths >= 0 && diffMonths % mInterval === 0 && day === targetDay;
        return {
          matches,
          time: defaultTime,
          triggerLabel: `Day ${rem.dayOfMonth || 1} every ${mInterval}mo · ${defaultTime}`,
        };
      }

      case 'weekdays':
      default: {
        const days = Array.isArray(rem.daysOfWeek) ? rem.daysOfWeek : [1, 3, 5];
        return {
          matches: days.includes(weekday),
          time: defaultTime,
          triggerLabel: `Custom (${DAY_NAMES[weekday]}) · ${defaultTime}`,
        };
      }
    }
  }

  return { matches: false, time: '', triggerLabel: '' };
}

/**
 * Unified calendar/dashboard applicability check shared by Calendar, Analytics, and AI routes.
 */
export function taskAppliesToDayBackend(task, isoDate) {
  if (!task || !isoDate) return false;
  if (task.taskType === 'daily') {
    const createdISO = task.createdAt ? String(task.createdAt).slice(0, 10) : '';
    return !createdISO || isoDate >= createdISO || (task.completedDates || []).includes(isoDate);
  }
  if (task.scheduledDate === isoDate) return true;
  if ((task.completedDates || []).includes(isoDate)) return true;
  if ((task.failedDates || []).includes(isoDate)) return true;

  if (task.reminder?.enabled) {
    if (evaluateReminderOnDate(task, task.reminder, isoDate).matches) return true;
  }

  // Also honor multi-day / recurring visual schedule spans
  const sch = task.schedule;
  if (sch?.isScheduled) {
    const p = parseIsoParts(isoDate);
    if (!p) return false;
    if (sch.scope === 'weekly' && Array.isArray(sch.daysOfWeek) && sch.daysOfWeek.length > 0) {
      const startISO = task.scheduledDate || isoDate;
      if (isoDate >= startISO && (!sch.endDate || isoDate <= sch.endDate)) {
        if (sch.daysOfWeek.includes(p.weekday)) return true;
      }
    }
    if (sch.scope === 'monthly') {
      const startISO = task.scheduledDate || isoDate;
      if (isoDate >= startISO && (!sch.endDate || isoDate <= sch.endDate)) {
        const targetDay = Math.min(Math.max(1, Number(sch.dayOfMonth) || 1), p.daysInMonth);
        if (p.day === targetDay) return true;
      }
    }
    if (sch.scope === 'yearly') {
      const targetMonth = Math.max(1, Math.min(12, Number(sch.monthOfYear) || 1));
      const targetDay = Math.min(Math.max(1, Number(sch.dayOfMonth) || 1), p.daysInMonth);
      if (p.year === (Number(sch.year) || p.year) && p.month === targetMonth && p.day === targetDay) {
        return true;
      }
    }
  }
  return false;
}
