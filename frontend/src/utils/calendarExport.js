import { formatLocalDateISO, parseLocalDateISO } from './reminders.js';

const ICS_BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function escapeIcsText(str = '') {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toLocalStamp(dateISO, hhmm = '09:00') {
  const [y, m, d] = String(dateISO || formatLocalDateISO()).split('-').map(Number);
  const [hh, mm] = String(hhmm || '09:00').split(':').map(Number);
  return `${y}${pad2(m)}${pad2(d)}T${pad2(Number.isFinite(hh) ? hh : 9)}${pad2(Number.isFinite(mm) ? mm : 0)}00`;
}

function toUtcCompactStamp(date = new Date()) {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

function buildRrule(task) {
  const sch = task?.schedule;
  if (!sch?.isScheduled) return '';
  const untilSuffix =
    sch.endDate && /^\d{4}-\d{2}-\d{2}$/.test(sch.endDate)
      ? `;UNTIL=${sch.endDate.replace(/-/g, '')}T235959Z`
      : '';

  if (sch.scope === 'weekly') {
    const days = Array.isArray(sch.daysOfWeek) && sch.daysOfWeek.length > 0
      ? sch.daysOfWeek.map((d) => ICS_BYDAY[d]).filter(Boolean)
      : [ICS_BYDAY[parseLocalDateISO(task.scheduledDate || formatLocalDateISO()).getDay()]];
    return `RRULE:FREQ=WEEKLY;BYDAY=${days.join(',')}${untilSuffix}`;
  }
  if (sch.scope === 'monthly') {
    const dom = Math.max(1, Math.min(31, Number(sch.dayOfMonth) || 1));
    return `RRULE:FREQ=MONTHLY;BYMONTHDAY=${dom}${untilSuffix}`;
  }
  if (sch.scope === 'yearly') {
    const dom = Math.max(1, Math.min(31, Number(sch.dayOfMonth) || 1));
    const moy = Math.max(1, Math.min(12, Number(sch.monthOfYear) || 1));
    return `RRULE:FREQ=YEARLY;BYMONTH=${moy};BYMONTHDAY=${dom}${untilSuffix}`;
  }
  return '';
}

/**
 * Generates and downloads an RFC-5545 .ics calendar file importable into
 * Google Calendar, Apple Calendar, and Microsoft Outlook.
 */
export function exportScheduleToIcs(scheduledTasks = []) {
  const items = Array.isArray(scheduledTasks)
    ? scheduledTasks.filter((t) => Boolean(t?.schedule?.isScheduled))
    : [];
  if (items.length === 0) return false;

  const dtStamp = toUtcCompactStamp();
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DevTracker//Schedule Export//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:DevTracker Schedule',
  ];

  for (const task of items) {
    const sch = task.schedule || {};
    const anchorISO = task.scheduledDate || formatLocalDateISO();
    const startHHMM = sch.startTime || '09:00';
    const endHHMM = sch.endTime || '10:00';
    const uid = `${task._id || Math.random().toString(36).slice(2)}@devtracker.app`;
    const rrule = buildRrule(task);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${uid}`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${toLocalStamp(anchorISO, startHHMM)}`);
    lines.push(`DTEND:${toLocalStamp(anchorISO, endHHMM)}`);
    if (rrule) lines.push(rrule);
    lines.push(`SUMMARY:${escapeIcsText(task.title)}`);
    lines.push(
      `DESCRIPTION:${escapeIcsText(`Category: ${task.category || 'General'} · Priority: ${task.priority || 'medium'} · Exported from DevTracker`)}`
    );
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-PT10M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(`Reminder: ${task.title}`)}`);
    lines.push('END:VALARM');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `devtracker-schedule-${formatLocalDateISO()}.ics`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}

/**
 * Builds a 1-click Google Calendar event creation URL for a single scheduled block.
 */
export function buildGoogleCalendarUrl(task, dateISO = '') {
  const sch = task?.schedule || {};
  const targetISO = dateISO || task?.scheduledDate || formatLocalDateISO();
  const start = toLocalStamp(targetISO, sch.startTime || '09:00');
  const end = toLocalStamp(targetISO, sch.endTime || '10:00');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: task?.title || 'DevTracker Block',
    dates: `${start}/${end}`,
    details: `Category: ${task?.category || 'General'} · Priority: ${task?.priority || 'medium'}\nScheduled in DevTracker.`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
