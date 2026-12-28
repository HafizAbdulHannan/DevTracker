import { useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Flag,
  Grid3X3,
  Loader2,
  Palette,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  WEEKDAYS,
  createDefaultReminder,
  formatClockTime,
  formatLocalDateISO,
  formatLongDate,
  formatReminderLabel,
  getTaskStatus,
  parseLocalDateISO,
  scheduleMatchesDate,
} from '../utils/reminders.js';
import { buildGoogleCalendarUrl, exportScheduleToIcs } from '../utils/calendarExport.js';
import { ReminderControls } from './ReminderControls.jsx';

const SCHEDULE_SCOPES = [
  { id: 'daily', label: 'Daily Schedule', icon: Clock },
  { id: 'weekly', label: 'Weekly Schedule', icon: CalendarRange },
  { id: 'monthly', label: 'Monthly Schedule', icon: CalendarDays },
  { id: 'yearly', label: 'Yearly Schedule', icon: Grid3X3 },
];

const COLOR_PALETTE = [
  { hex: '#2563EB', name: 'Royal Blue' },
  { hex: '#10B981', name: 'Emerald' },
  { hex: '#8B5CF6', name: 'Violet' },
  { hex: '#F59E0B', name: 'Amber' },
  { hex: '#EF4444', name: 'Rose' },
  { hex: '#06B6D4', name: 'Cyan' },
  { hex: '#EC4899', name: 'Pink' },
  { hex: '#F97316', name: 'Orange' },
];

const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const HOURS_DAY = Array.from({ length: 24 }, (_, i) => i);
const HOURS_WEEK = Array.from({ length: 18 }, (_, i) => i + 6); // 06:00..23:00

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatHourLabel(h, timeFormat = '12h') {
  const hr = h % 24;
  if (timeFormat === '24h') return `${pad2(hr)}:00`;
  if (hr === 0) return '12:00 AM';
  if (hr < 12) return `${hr}:00 AM`;
  if (hr === 12) return '12:00 PM';
  return `${hr - 12}:00 PM`;
}

function parseMinutes(hhmm = '09:00') {
  const [h, m] = String(hhmm || '09:00').split(':').map(Number);
  return (Number.isFinite(h) ? h : 9) * 60 + (Number.isFinite(m) ? m : 0);
}

function addHoursHHMM(hhmm = '09:00', add = 1) {
  const total = Math.min(23 * 60 + 59, parseMinutes(hhmm) + add * 60);
  return `${pad2(Math.floor(total / 60))}:${pad2(total % 60)}`;
}

function getStartOfWeek(dateObj, weekStartsOn = 'monday') {
  const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
  const offset = weekStartsOn === 'sunday' ? d.getDay() : (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return d;
}

function buildMonthGridCells(year, monthIndex, weekStartsOn = 'monday') {
  const firstDay = new Date(year, monthIndex, 1);
  const startOffset =
    weekStartsOn === 'sunday' ? firstDay.getDay() : (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push({
      day: d,
      iso: `${year}-${pad2(monthIndex + 1)}-${pad2(d)}`,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function getContrastText(hex = '#2563EB') {
  const clean = String(hex || '#2563EB').replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#0f172a' : '#ffffff';
}

function slotCoversHour(task, hour) {
  const startMin = parseMinutes(task.schedule?.startTime || '09:00');
  const rawEnd = parseMinutes(task.schedule?.endTime || addHoursHHMM(task.schedule?.startTime || '09:00', 1));
  const endMin = rawEnd > startMin ? rawEnd : startMin + 60;
  const hourStart = hour * 60;
  const hourEnd = (hour + 1) * 60;
  return startMin < hourEnd && endMin > hourStart;
}

export function ScheduleWorkspace({
  tasks,
  submitting,
  existingCategories = [],
  preferences = {},
  onAddTask,
  onToggleComplete,
  onDelete,
}) {
  const weekStartsOn = preferences?.weekStartsOn === 'sunday' ? 'sunday' : 'monday';
  const timeFormat = preferences?.timeFormat === '24h' ? '24h' : '12h';
  const defaultFocus = Math.max(5, Math.min(240, Number(preferences?.defaultFocusMinutes) || 60));
  const orderedWeekdays = useMemo(
    () => (weekStartsOn === 'sunday' ? [WEEKDAYS[6], ...WEEKDAYS.slice(0, 6)] : WEEKDAYS),
    [weekStartsOn]
  );

  const todayISO = formatLocalDateISO();
  const todayDate = useMemo(() => parseLocalDateISO(todayISO), [todayISO]);

  // Active schedule scope tab: 'daily' | 'weekly' | 'monthly' | 'yearly'
  const [scope, setScope] = useState('daily');

  // Calendar navigation cursors
  const [selectedDateISO, setSelectedDateISO] = useState(todayISO);
  const [viewMonth, setViewMonth] = useState({
    year: todayDate.getFullYear(),
    monthIndex: todayDate.getMonth(),
  });
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [showEarlyHours, setShowEarlyHours] = useState(false);

  // Schedule Task Builder state (mirrors TaskForm + Schedule Color & Timetable slots)
  const [taskType, setTaskType] = useState('timed'); // 'timed' | 'daily' | 'reminder' | 'task'
  const [title, setTitle] = useState('');
  const [categorySelect, setCategorySelect] = useState('Coding');
  const [customCategory, setCustomCategory] = useState('');
  const [priority, setPriority] = useState('medium');
  const [targetMinutes, setTargetMinutes] = useState(defaultFocus);
  const [color, setColor] = useState('#2563EB');

  // Schedule date / time / recurrence fields
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [endDate, setEndDate] = useState('');
  const [weeklyDays, setWeeklyDays] = useState(() => [todayDate.getDay()]);
  const [monthlyDay, setMonthlyDay] = useState(() => todayDate.getDate());
  const [yearlyMonth, setYearlyMonth] = useState(() => todayDate.getMonth() + 1);
  const [yearlyDay, setYearlyDay] = useState(() => todayDate.getDate());
  const [yearlyYear, setYearlyYear] = useState(() => todayDate.getFullYear());

  const [reminder, setReminder] = useState(() => createDefaultReminder('off'));
  const [showReminderBuilder, setShowReminderBuilder] = useState(false);

  const isTimed = taskType === 'timed';
  const isDailyType = taskType === 'daily';
  const isCustomCat = categorySelect === '__custom__';

  const savedCategories = useMemo(() => {
    const merged = [...DEFAULT_CATEGORIES];
    for (const c of existingCategories) {
      const clean = String(c || '').trim();
      if (clean && !merged.some((m) => m.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    }
    return merged;
  }, [existingCategories]);

  // All scheduled tasks (tasks created inside Create Schedule with a color)
  const scheduledTasks = useMemo(
    () => tasks.filter((t) => Boolean(t.schedule?.isScheduled)),
    [tasks]
  );

  const getItemsForDate = (iso) =>
    scheduledTasks
      .filter((t) => scheduleMatchesDate(t, iso))
      .sort((a, b) => parseMinutes(a.schedule?.startTime) - parseMinutes(b.schedule?.startTime));

  const handleToggleWeeklyDay = (dayId) => {
    setWeeklyDays((prev) => {
      const set = new Set(prev);
      if (set.has(dayId)) {
        if (set.size === 1) return prev;
        set.delete(dayId);
      } else {
        set.add(dayId);
      }
      return Array.from(set).sort();
    });
  };

  const handleStartTimeChange = (nextStart) => {
    setStartTime(nextStart);
    if (parseMinutes(endTime) <= parseMinutes(nextStart)) {
      setEndTime(addHoursHHMM(nextStart, 1));
    }
    const diff = Math.max(15, parseMinutes(endTime) - parseMinutes(nextStart));
    if (isTimed && diff > 0 && diff <= 600) {
      setTargetMinutes(diff);
    }
  };

  const handleEndTimeChange = (nextEnd) => {
    setEndTime(nextEnd);
    const diff = parseMinutes(nextEnd) - parseMinutes(startTime);
    if (isTimed && diff >= 5 && diff <= 600) {
      setTargetMinutes(diff);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;

    const finalCategory = isCustomCat ? customCategory.trim() || 'Personal' : categorySelect;

    let anchorDateISO = selectedDateISO;
    if (scope === 'monthly') {
      const dim = new Date(viewMonth.year, viewMonth.monthIndex + 1, 0).getDate();
      const clampedDay = Math.min(Math.max(1, Number(monthlyDay) || 1), dim);
      anchorDateISO = `${viewMonth.year}-${pad2(viewMonth.monthIndex + 1)}-${pad2(clampedDay)}`;
    } else if (scope === 'yearly') {
      const m = Math.max(1, Math.min(12, Number(yearlyMonth) || 1));
      const y = Math.max(2000, Math.min(2100, Number(yearlyYear) || viewYear));
      const dim = new Date(y, m, 0).getDate();
      const clampedDay = Math.min(Math.max(1, Number(yearlyDay) || 1), dim);
      anchorDateISO = `${y}-${pad2(m)}-${pad2(clampedDay)}`;
    }

    const finalEndTime =
      parseMinutes(endTime) > parseMinutes(startTime) ? endTime : addHoursHHMM(startTime, 1);
    const computedDuration = Math.max(
      1,
      Math.min(600, Number(targetMinutes) || parseMinutes(finalEndTime) - parseMinutes(startTime) || 60)
    );

    const finalReminder =
      taskType === 'reminder' && !reminder.enabled
        ? {
            ...createDefaultReminder('once'),
            enabled: true,
            time: startTime,
          }
        : reminder;

    await onAddTask({
      title: title.trim(),
      category: finalCategory,
      taskType,
      priority,
      scheduledDate: anchorDateISO,
      targetMinutes: isTimed ? computedDuration : 0,
      reminder: isDailyType ? createDefaultReminder('off') : finalReminder,
      schedule: {
        isScheduled: true,
        scope,
        color,
        startTime,
        endTime: finalEndTime,
        endDate: endDate || '',
        daysOfWeek: scope === 'weekly' ? weeklyDays : [],
        dayOfMonth: scope === 'monthly' ? Number(monthlyDay) || 1 : Number(yearlyDay) || 1,
        monthOfYear: Number(yearlyMonth) || 1,
        year: Number(yearlyYear) || viewYear,
      },
    });

    setTitle('');
    if (isCustomCat && customCategory.trim()) {
      setCategorySelect(customCategory.trim());
      setCustomCategory('');
    }
    setReminder(createDefaultReminder('off'));
    setShowReminderBuilder(false);
  };

  // --- Navigation helpers ---
  const shiftSelectedDay = (delta) => {
    const d = parseLocalDateISO(selectedDateISO);
    d.setDate(d.getDate() + delta);
    const nextISO = formatLocalDateISO(d);
    setSelectedDateISO(nextISO);
    setViewMonth({ year: d.getFullYear(), monthIndex: d.getMonth() });
    setViewYear(d.getFullYear());
  };

  const shiftMonth = (delta) => {
    setViewMonth((prev) => {
      const d = new Date(prev.year, prev.monthIndex + delta, 1);
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    });
  };

  const jumpToToday = () => {
    setSelectedDateISO(todayISO);
    setViewMonth({ year: todayDate.getFullYear(), monthIndex: todayDate.getMonth() });
    setViewYear(todayDate.getFullYear());
    setMonthlyDay(todayDate.getDate());
    setYearlyMonth(todayDate.getMonth() + 1);
    setYearlyDay(todayDate.getDate());
    setYearlyYear(todayDate.getFullYear());
  };

  // --- Derived calendar grids ---
  const weekDaysInfo = useMemo(() => {
    const startDay = getStartOfWeek(parseLocalDateISO(selectedDateISO), weekStartsOn);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + i);
      return {
        iso: formatLocalDateISO(d),
        weekday: d.getDay(),
        shortName: orderedWeekdays[i].short,
        dayNum: d.getDate(),
        monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
      };
    });
  }, [selectedDateISO, weekStartsOn, orderedWeekdays]);

  const monthCells = useMemo(
    () => buildMonthGridCells(viewMonth.year, viewMonth.monthIndex, weekStartsOn),
    [viewMonth, weekStartsOn]
  );

  const selectedDayItems = useMemo(
    () => getItemsForDate(selectedDateISO),
    [scheduledTasks, selectedDateISO]
  );

  const dailyHours = showEarlyHours ? HOURS_DAY : HOURS_DAY.slice(6);

  return (
    <div className="space-y-5">
      {/* 1. Schedule Scope Switcher: Daily | Weekly | Monthly | Yearly */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {SCHEDULE_SCOPES.map((item) => {
          const Icon = item.icon;
          const active = scope === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setScope(item.id)}
              className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl border px-2.5 sm:px-3 py-2 sm:py-2.5 text-[11px] sm:text-xs font-semibold cursor-pointer transition-all ${
                active
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. Full Schedule Task Builder (with Task Types, Custom Category, Custom Reminders + Color Picker) */}
      <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
            <span>Type:</span>
            <select
              value={taskType}
              onChange={(e) => {
                const next = e.target.value;
                setTaskType(next);
                if (next === 'reminder') {
                  setShowReminderBuilder(true);
                  if (!reminder.enabled) {
                    setReminder({ ...createDefaultReminder('once'), time: startTime });
                  }
                }
              }}
              aria-label="Scheduled task type"
              className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
            >
              <option value="timed">Timer</option>
              <option value="daily">Daily Routine</option>
              <option value="reminder">Reminder</option>
              <option value="task">Todo</option>
            </select>
          </label>

          <p className="text-xs text-slate-500">
            Select any time slot or date below to pre-fill.
          </p>
        </div>

        {/* Title + Reminder + Submit */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`Add task to ${SCHEDULE_SCOPES.find((s) => s.id === scope)?.label} (e.g. Deep Work Sprint, Gym, Monthly Review)...`}
            className="flex-1 min-w-0 rounded-xl input-clean px-3.5 sm:px-4 py-2.5 text-sm placeholder:text-slate-400"
          />

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            {!isDailyType ? (
              <button
                type="button"
                onClick={() => setShowReminderBuilder((v) => !v)}
                className={`flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer transition-colors min-w-0 ${
                  reminder.enabled || showReminderBuilder
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                }`}
              >
                <Bell className="h-3.5 w-3.5 shrink-0" />
                <span className="max-w-[140px] truncate">
                  {reminder.enabled ? formatReminderLabel(reminder, selectedDateISO) : 'Reminder'}
                </span>
                {showReminderBuilder ? (
                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                )}
              </button>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 sm:px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer transition-colors disabled:opacity-60 shadow-xs shadow-blue-600/20 whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span
                  className="h-2.5 w-2.5 rounded-full ring-1 ring-white/70 shrink-0"
                  style={{ backgroundColor: color }}
                />
              )}
              <span>{submitting ? 'Saving...' : 'Add to Schedule'}</span>
            </button>
          </div>
        </div>

        {/* Category + Custom Category + Priority + Timer Goal */}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-3">
          <select
            value={categorySelect}
            onChange={(e) => setCategorySelect(e.target.value)}
            aria-label="Category"
            className={`${isTimed ? 'sm:col-span-4' : 'sm:col-span-6'} min-w-0 w-full rounded-xl input-clean px-3 py-2 text-xs font-medium text-slate-800`}
          >
            {savedCategories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
            <option value="__custom__">+ Custom Category...</option>
          </select>

          <div className={`${isTimed ? 'sm:col-span-4' : 'sm:col-span-6'} relative min-w-0`}>
            <Flag className="pointer-events-none h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              aria-label="Priority"
              className="w-full min-w-0 rounded-xl input-clean pl-8 pr-3 py-2 text-xs font-medium text-slate-800"
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>

          {isTimed ? (
            <div className="min-[420px]:col-span-2 sm:col-span-4 relative min-w-0">
              <input
                type="number"
                min={1}
                max={600}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(e.target.value)}
                aria-label="Target minutes"
                className="w-full rounded-xl input-clean pl-3 pr-16 py-2 text-xs font-mono-code text-slate-800"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                min goal
              </span>
            </div>
          ) : null}
        </div>

        {isCustomCat ? (
          <div className="relative">
            <Tag className="pointer-events-none h-3.5 w-3.5 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              maxLength={40}
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Enter custom category name..."
              className="w-full rounded-xl input-clean pl-9 pr-3 py-2 text-xs"
            />
          </div>
        ) : null}

        {/* Contextual Schedule Slot Pickers (Date / Time / Days / Month / Year) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-700">
            {scope === 'daily' ? (
              <label className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-blue-600" />
                <span>Date:</span>
                <input
                  type="date"
                  value={selectedDateISO}
                  onChange={(e) => {
                    setSelectedDateISO(e.target.value);
                    const d = parseLocalDateISO(e.target.value);
                    setViewMonth({ year: d.getFullYear(), monthIndex: d.getMonth() });
                    setViewYear(d.getFullYear());
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono-code text-xs text-slate-800"
                />
              </label>
            ) : null}

            {scope === 'monthly' ? (
              <>
                <label className="inline-flex items-center gap-1.5">
                  <span>Day of Month (1–31):</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={monthlyDay}
                    onChange={(e) =>
                      setMonthlyDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                    }
                    className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>Until (optional):</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
                  />
                </label>
              </>
            ) : null}

            {scope === 'yearly' ? (
              <>
                <label className="inline-flex items-center gap-1.5">
                  <span>Year:</span>
                  <input
                    type="number"
                    min={2024}
                    max={2050}
                    value={yearlyYear}
                    onChange={(e) => {
                      const y = Math.max(2024, Math.min(2050, Number(e.target.value) || viewYear));
                      setYearlyYear(y);
                      setViewYear(y);
                    }}
                    className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
                  />
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>Month:</span>
                  <select
                    value={yearlyMonth}
                    onChange={(e) => setYearlyMonth(Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800"
                  >
                    {MONTHS_FULL.map((mName, idx) => (
                      <option key={mName} value={idx + 1}>
                        {mName}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <span>Date:</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={yearlyDay}
                    onChange={(e) =>
                      setYearlyDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                    }
                    className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
                  />
                </label>
              </>
            ) : null}

            {/* Start Time & End Time (shared across all 4 schedules) */}
            <label className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-blue-600" />
              <span>From:</span>
              <input
                type="time"
                value={startTime}
                onChange={(e) => handleStartTimeChange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
              />
            </label>

            <label className="inline-flex items-center gap-1.5">
              <span>To:</span>
              <input
                type="time"
                value={endTime}
                onChange={(e) => handleEndTimeChange(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
              />
            </label>

            {scope === 'weekly' ? (
              <label className="inline-flex items-center gap-1.5">
                <span>From Date:</span>
                <input
                  type="date"
                  value={selectedDateISO}
                  onChange={(e) => setSelectedDateISO(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800"
                />
              </label>
            ) : null}
          </div>

          {/* Weekly Days Selector */}
          {scope === 'weekly' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-600 mr-1">Repeat Days:</span>
              {WEEKDAYS.map((d) => {
                const picked = weeklyDays.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => handleToggleWeeklyDay(d.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      picked
                        ? 'text-white shadow-2xs'
                        : 'border border-slate-200 bg-white text-slate-600 hover:border-blue-300'
                    }`}
                    style={
                      picked ? { backgroundColor: color, color: getContrastText(color) } : undefined
                    }
                  >
                    {d.short}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Schedule Color Picker (EXCLUSIVE to Create Schedule — never shown in single Create Tasks) */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
              <Palette className="h-3.5 w-3.5 text-blue-600" />
              Schedule Color:
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {COLOR_PALETTE.map((swatch) => {
                const selected = color.toLowerCase() === swatch.hex.toLowerCase();
                return (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => setColor(swatch.hex)}
                    title={swatch.name}
                    aria-label={`Select ${swatch.name} color`}
                    className={`h-6 w-6 rounded-full flex items-center justify-center cursor-pointer transition-transform ${
                      selected ? 'ring-2 ring-offset-2 ring-blue-500 scale-110' : 'hover:scale-110'
                    }`}
                    style={{ backgroundColor: swatch.hex }}
                  >
                    {selected ? (
                      <Check
                        className="h-3.5 w-3.5 stroke-[3]"
                        style={{ color: getContrastText(swatch.hex) }}
                      />
                    ) : null}
                  </button>
                );
              })}

              <label
                title="Pick any custom hex color"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600 cursor-pointer hover:border-blue-300"
              >
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-4 w-4 rounded cursor-pointer border-0 bg-transparent p-0"
                />
                <span>Custom</span>
              </label>
            </div>
          </div>
        </div>

        {/* Optional Reminder Builder inside Schedule */}
        {!isDailyType && showReminderBuilder ? (
          <ReminderControls
            value={reminder}
            onChange={setReminder}
            scheduledDate={selectedDateISO}
          />
        ) : null}
      </form>

      {/* 3. COLOR-FILLED VISUAL SCHEDULE CALENDAR (Adapts to Daily / Weekly / Monthly / Yearly) */}
      <div className="rounded-2xl card-clean overflow-hidden">
        {/* Calendar Header Bar */}
        <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (scope === 'daily') shiftSelectedDay(-1);
                else if (scope === 'weekly') shiftSelectedDay(-7);
                else if (scope === 'monthly') shiftMonth(-1);
                else setViewYear((y) => y - 1);
              }}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
              aria-label="Previous period"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
            >
              Today
            </button>

            <button
              type="button"
              onClick={() => {
                if (scope === 'daily') shiftSelectedDay(1);
                else if (scope === 'weekly') shiftSelectedDay(7);
                else if (scope === 'monthly') shiftMonth(1);
                else setViewYear((y) => y + 1);
              }}
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer"
              aria-label="Next period"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 ml-1">
              {scope === 'daily'
                ? formatLongDate(selectedDateISO)
                : scope === 'weekly'
                ? `${weekDaysInfo[0].monthShort} ${weekDaysInfo[0].dayNum} – ${weekDaysInfo[6].monthShort} ${weekDaysInfo[6].dayNum}, ${parseLocalDateISO(selectedDateISO).getFullYear()}`
                : scope === 'monthly'
                ? `${MONTHS_FULL[viewMonth.monthIndex]} ${viewMonth.year}`
                : `Yearly Schedule — ${viewYear}`}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {scheduledTasks.length > 0 ? (
              <button
                type="button"
                onClick={() => exportScheduleToIcs(scheduledTasks)}
                title="Download .ics file for Google Calendar, Apple Calendar, or Outlook"
                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                <span>Export .ics</span>
              </button>
            ) : null}
            {scope === 'daily' ? (
              <button
                type="button"
                onClick={() => setShowEarlyHours((v) => !v)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-blue-300 cursor-pointer"
              >
                {showEarlyHours ? 'Hide Early Hours' : 'Show Full 24h'}
              </button>
            ) : null}
            <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 font-mono-code text-[11px] font-semibold text-blue-700">
              {scheduledTasks.length} scheduled
            </span>
          </div>
        </div>

        {/* === VIEW A: DAILY SCHEDULE (Hour-by-Hour Color-Filled Timetable) === */}
        {scope === 'daily' ? (
          <div className="divide-y divide-slate-100">
            {dailyHours.map((hour) => {
              const items = selectedDayItems.filter((t) => slotCoversHour(t, hour));
              const hh = `${pad2(hour)}:00`;
              return (
                <div
                  key={hour}
                  className="grid grid-cols-12 min-h-[54px] group transition-colors hover:bg-slate-50/50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setStartTime(hh);
                      setEndTime(addHoursHHMM(hh, 1));
                    }}
                    title={`Schedule at ${formatHourLabel(hour, timeFormat)}`}
                    className="col-span-4 sm:col-span-2 px-2 sm:px-3 py-2 text-right font-mono-code text-[10px] sm:text-[11px] font-semibold text-slate-500 border-r border-slate-100 cursor-pointer hover:text-blue-600 whitespace-nowrap"
                  >
                    {formatHourLabel(hour, timeFormat)}
                  </button>

                  <div
                    onClick={() => {
                      if (items.length === 0) {
                        setStartTime(hh);
                        setEndTime(addHoursHHMM(hh, 1));
                      }
                    }}
                    className="col-span-8 sm:col-span-10 p-1.5 flex flex-wrap gap-1.5 items-stretch cursor-pointer min-w-0"
                  >
                    {items.length > 0 ? (
                      items.map((item) => {
                        const bg = item.schedule?.color || '#2563EB';
                        const fg = getContrastText(bg);
                        const done = getTaskStatus(item) === 'completed';
                        return (
                          <div
                            key={item._id}
                            className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[180px] rounded-xl px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 shadow-xs transition-opacity"
                            style={{
                              backgroundColor: bg,
                              color: fg,
                              opacity: done ? 0.65 : 1,
                            }}
                          >
                            <div className="min-w-0">
                              <p
                                className={`text-xs font-bold truncate ${
                                  done ? 'line-through' : ''
                                }`}
                              >
                                {item.title}
                              </p>
                              <p className="text-[10px] opacity-90 font-mono-code">
                                {formatClockTime(item.schedule?.startTime, timeFormat)} –{' '}
                                {formatClockTime(item.schedule?.endTime, timeFormat)} ·{' '}
                                {item.category}
                              </p>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <a
                                href={buildGoogleCalendarUrl(item, selectedDateISO)}
                                target="_blank"
                                rel="noreferrer noopener"
                                onClick={(e) => e.stopPropagation()}
                                title="Add to Google Calendar"
                                className="rounded-lg bg-black/15 hover:bg-black/25 p-1"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleComplete(item);
                                }}
                                title={done ? 'Reopen task' : 'Mark completed'}
                                className="rounded-lg bg-black/15 hover:bg-black/25 p-1 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDelete(item._id);
                                }}
                                title="Delete scheduled task"
                                className="rounded-lg bg-black/15 hover:bg-black/30 p-1 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="w-full flex items-center px-2 text-[11px] text-slate-400 opacity-0 group-hover:opacity-100 transition-opacity">
                        + Click to schedule {formatHourLabel(hour, timeFormat)}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* === VIEW B: WEEKLY SCHEDULE (Mon–Sun × Hours Color-Filled Timetable) === */}
        {scope === 'weekly' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80">
                  <th className="sticky left-0 z-10 bg-slate-50 w-20 px-2 py-2.5 text-right text-[10px] font-bold uppercase text-slate-500 border-r border-slate-200">
                    Time
                  </th>
                  {weekDaysInfo.map((d) => {
                    const isToday = d.iso === todayISO;
                    return (
                      <th
                        key={d.iso}
                        className={`px-2 py-2.5 text-center border-r last:border-r-0 border-slate-100 ${
                          isToday ? 'bg-blue-50/70' : ''
                        }`}
                      >
                        <div className="text-[11px] font-bold text-slate-800">{d.shortName}</div>
                        <div
                          className={`font-mono-code text-[10px] ${
                            isToday ? 'font-bold text-blue-600' : 'text-slate-500'
                          }`}
                        >
                          {d.monthShort} {d.dayNum}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {HOURS_WEEK.map((hour) => {
                  const hh = `${pad2(hour)}:00`;
                  return (
                    <tr key={hour} className="h-12">
                      <td className="sticky left-0 z-10 bg-white px-2 py-1 text-right font-mono-code text-[10px] font-semibold text-slate-500 border-r border-slate-200 whitespace-nowrap">
                        {formatHourLabel(hour, timeFormat)}
                      </td>
                      {weekDaysInfo.map((d) => {
                        const cellItems = getItemsForDate(d.iso).filter((t) =>
                          slotCoversHour(t, hour)
                        );
                        return (
                          <td
                            key={`${d.iso}-${hour}`}
                            onClick={() => {
                              setSelectedDateISO(d.iso);
                              setWeeklyDays([d.weekday]);
                              setStartTime(hh);
                              setEndTime(addHoursHHMM(hh, 1));
                            }}
                            className="p-1 align-top border-r last:border-r-0 border-slate-100 cursor-pointer hover:bg-blue-50/30 transition-colors"
                          >
                            <div className="space-y-1">
                              {cellItems.map((item) => {
                                const bg = item.schedule?.color || '#2563EB';
                                const fg = getContrastText(bg);
                                return (
                                  <div
                                    key={item._id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedDateISO(d.iso);
                                    }}
                                    title={`${item.title} (${item.schedule?.startTime}–${item.schedule?.endTime}) · ${item.category}`}
                                    className="rounded-lg px-1.5 py-1 flex items-center justify-between gap-1 text-[10px] font-bold shadow-2xs"
                                    style={{ backgroundColor: bg, color: fg }}
                                  >
                                    <span className="truncate">{item.title}</span>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDelete(item._id);
                                      }}
                                      aria-label={`Delete ${item.title}`}
                                      className="rounded bg-black/15 hover:bg-black/30 p-0.5 shrink-0 cursor-pointer"
                                    >
                                      <Trash2 className="h-2.5 w-2.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}

        {/* === VIEW C: MONTHLY SCHEDULE (Full Month Calendar Grid Filled with Colors) === */}
        {scope === 'monthly' ? (
          <div className="p-3 sm:p-4 overflow-x-auto">
            <div className="min-w-[580px] space-y-3">
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {orderedWeekdays.map((d) => (
                <div key={d.id} className="text-[11px] font-bold text-slate-500 py-1">
                  {d.short}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {monthCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="min-h-[82px] rounded-xl bg-slate-50/40" />;
                }
                const dayItems = getItemsForDate(cell.iso);
                const isToday = cell.iso === todayISO;
                const isSelected = cell.iso === selectedDateISO;
                const primaryColor = dayItems[0]?.schedule?.color || '';

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => {
                      setSelectedDateISO(cell.iso);
                      setMonthlyDay(cell.day);
                    }}
                    className={`min-h-[84px] rounded-xl border p-1.5 text-left flex flex-col gap-1 cursor-pointer transition-all ${
                      isSelected
                        ? 'border-blue-600 ring-2 ring-blue-500/25'
                        : isToday
                        ? 'border-blue-400'
                        : 'border-slate-200 hover:border-blue-300'
                    }`}
                    style={
                      primaryColor
                        ? { backgroundColor: `${primaryColor}1A`, borderColor: `${primaryColor}66` }
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between w-full">
                      <span
                        className={`font-mono-code text-[11px] font-bold px-1.5 py-0.5 rounded-md ${
                          isToday ? 'bg-blue-600 text-white' : 'text-slate-700'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayItems.length > 0 ? (
                        <span className="font-mono-code text-[9px] font-semibold text-slate-500">
                          {dayItems.length}
                        </span>
                      ) : null}
                    </div>

                    <div className="space-y-1 w-full overflow-hidden">
                      {dayItems.slice(0, 3).map((item) => {
                        const bg = item.schedule?.color || '#2563EB';
                        return (
                          <div
                            key={item._id}
                            title={`${item.title} · ${item.schedule?.startTime}–${item.schedule?.endTime}`}
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold truncate"
                            style={{ backgroundColor: bg, color: getContrastText(bg) }}
                          >
                            {item.schedule?.startTime} {item.title}
                          </div>
                        );
                      })}
                      {dayItems.length > 3 ? (
                        <div className="text-[9px] font-semibold text-slate-500 px-1">
                          +{dayItems.length - 3} more
                        </div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
            </div>
          </div>
        ) : null}

        {/* === VIEW D: YEARLY SCHEDULE (Full 12-Month Color-Filled Year Calendar) === */}
        {scope === 'yearly' ? (
          <div className="p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5 sm:gap-4">
            {MONTHS_FULL.map((monthName, monthIdx) => {
              const cells = buildMonthGridCells(viewYear, monthIdx, weekStartsOn);
              return (
                <div
                  key={monthName}
                  className="rounded-xl border border-slate-200 bg-slate-50/40 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold text-slate-900">
                      {monthName} {viewYear}
                    </h4>
                  </div>

                  <div className="grid grid-cols-7 gap-0.5 text-center">
                    {orderedWeekdays.map((d) => (
                      <span key={d.id} className="text-[9px] font-semibold text-slate-400">
                        {d.letter}
                      </span>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((cell, idx) => {
                      if (!cell) return <span key={`y-empty-${idx}`} className="h-6" />;
                      const dayItems = getItemsForDate(cell.iso);
                      const primaryColor = dayItems[0]?.schedule?.color || '';
                      const isToday = cell.iso === todayISO;
                      const isSelected = cell.iso === selectedDateISO;
                      const tooltip =
                        dayItems.length > 0
                          ? dayItems
                              .map((it) => `${it.title} (${it.schedule?.startTime})`)
                              .join(' • ')
                          : `${monthName} ${cell.day}, ${viewYear}`;

                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          title={tooltip}
                          onClick={() => {
                            setSelectedDateISO(cell.iso);
                            setYearlyYear(viewYear);
                            setYearlyMonth(monthIdx + 1);
                            setYearlyDay(cell.day);
                          }}
                          className={`h-6 rounded-md font-mono-code text-[10px] font-semibold flex items-center justify-center cursor-pointer transition-transform hover:scale-110 ${
                            isSelected
                              ? 'ring-2 ring-blue-500 ring-offset-1'
                              : isToday && !primaryColor
                              ? 'border border-blue-500 text-blue-600'
                              : !primaryColor
                              ? 'text-slate-600 hover:bg-slate-200/70'
                              : ''
                          }`}
                          style={
                            primaryColor
                              ? {
                                  backgroundColor: primaryColor,
                                  color: getContrastText(primaryColor),
                                }
                              : undefined
                          }
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}

        {/* Selected Date Detail Footer (for Monthly / Yearly / Weekly inspection & deletion) */}
        {scope !== 'daily' ? (
          <div className="px-4 py-3.5 border-t border-slate-100 bg-slate-50/60 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800">
                Scheduled on {formatLongDate(selectedDateISO)} ({selectedDayItems.length})
              </p>
            </div>

            {selectedDayItems.length === 0 ? (
              <p className="text-xs text-slate-500">
                No scheduled tasks on this date yet — use the builder above to color-fill this date.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {selectedDayItems.map((item) => {
                  const bg = item.schedule?.color || '#2563EB';
                  const fg = getContrastText(bg);
                  const done = getTaskStatus(item) === 'completed';
                  return (
                    <div
                      key={item._id}
                      className="rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-xs"
                      style={{
                        backgroundColor: bg,
                        color: fg,
                        opacity: done ? 0.65 : 1,
                      }}
                    >
                      <div className="min-w-0">
                        <p className={`text-xs font-bold truncate ${done ? 'line-through' : ''}`}>
                          {item.title}
                        </p>
                        <p className="text-[10px] opacity-90 font-mono-code">
                          {formatClockTime(item.schedule?.startTime, timeFormat)} –{' '}
                          {formatClockTime(item.schedule?.endTime, timeFormat)} · {item.category} ·{' '}
                          {item.schedule?.scope}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={buildGoogleCalendarUrl(item, selectedDateISO)}
                          target="_blank"
                          rel="noreferrer noopener"
                          title="Add to Google Calendar"
                          className="rounded-lg bg-black/15 hover:bg-black/25 p-1"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onToggleComplete(item)}
                          title={done ? 'Reopen task' : 'Complete task'}
                          className="rounded-lg bg-black/15 hover:bg-black/25 p-1 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(item._id)}
                          title="Delete scheduled task"
                          className="rounded-lg bg-black/15 hover:bg-black/30 p-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
