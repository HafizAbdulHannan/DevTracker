import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  ShieldBan,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { fetchAnalytics, fetchCalendar } from '../services/api.js';
import { AnalyticsCharts } from './AnalyticsCharts.jsx';
import {
  PRIORITY_STYLES,
  formatLocalDateISO,
  formatLongDate,
  formatMonthKey,
  formatReminderLabel,
  getNormalizedReminder,
  taskAppliesToDate,
} from '../utils/reminders.js';

const CALENDAR_WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const INTENSITY_CLASSES = [
  'bg-white text-slate-700 hover:bg-slate-50 border-slate-200/80',
  'bg-blue-50/80 text-slate-900 hover:bg-blue-100/70 border-blue-100',
  'bg-blue-100/80 text-blue-950 hover:bg-blue-200/70 border-blue-200',
  'bg-blue-200/80 text-blue-950 hover:bg-blue-300/70 border-blue-300',
  'bg-blue-600 text-white hover:bg-blue-700 border-blue-600',
];

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function AnalyticsView({
  tasks,
  habits,
  refreshKey,
  onToggleTaskDate,
  onToggleHabitDate,
}) {
  const todayISO = formatLocalDateISO();
  const initialDate = new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth()); // 0..11
  const [selectedDate, setSelectedDate] = useState(todayISO);

  const [calendarData, setCalendarData] = useState(null);
  const [loadingCal, setLoadingCal] = useState(true);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  const monthKey = formatMonthKey(viewYear, viewMonth);

  useEffect(() => {
    let active = true;
    setLoadingAnalytics(true);
    fetchAnalytics()
      .then((res) => {
        if (active) setAnalyticsData(res);
      })
      .catch(() => {
        // Ignore gracefully; calendar still loads
      })
      .finally(() => {
        if (active) setLoadingAnalytics(false);
      });
    return () => {
      active = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    let active = true;
    setLoadingCal(true);
    fetchCalendar(monthKey)
      .then((res) => {
        if (active) setCalendarData(res);
      })
      .catch(() => {
        // Fallback smoothly; selected-date analytics still compute from tasks & habits
      })
      .finally(() => {
        if (active) setLoadingCal(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, refreshKey]);

  const monthTitle = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth]
  );

  // Build Mon-first calendar grid cells
  const gridCells = useMemo(() => {
    const firstDayJS = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const leadingBlanks = (firstDayJS + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < leadingBlanks; i++) {
      cells.push({ empty: true, key: `blank-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({
        empty: false,
        key: iso,
        day,
        iso,
        metrics: calendarData?.days?.[iso] || null,
      });
    }
    return cells;
  }, [viewYear, viewMonth, calendarData]);

  const monthStats = useMemo(() => {
    const dayValues = Object.values(calendarData?.days || {});
    const activeDays = dayValues.filter((d) => d.tasksDone + d.habitsDone > 0).length;
    const totalCompletions = dayValues.reduce(
      (acc, d) => acc + (d.tasksDone || 0) + (d.habitsDone || 0),
      0
    );
    const totalFailed = dayValues.reduce((acc, d) => acc + (d.tasksFailed || 0), 0);
    return { activeDays, totalCompletions, totalFailed };
  }, [calendarData]);

  // Detailed Daily Analytics for Selected Date
  const dayAnalytics = useMemo(() => {
    const dayTasks = tasks.filter((t) => taskAppliesToDate(t, selectedDate));
    const completed = dayTasks.filter((t) => (t.completedDates || []).includes(selectedDate));
    const failed = dayTasks.filter(
      (t) =>
        !(t.completedDates || []).includes(selectedDate) &&
        (t.failedDates || []).includes(selectedDate)
    );
    const pending = dayTasks.filter(
      (t) =>
        !(t.completedDates || []).includes(selectedDate) &&
        !(t.failedDates || []).includes(selectedDate)
    );

    const totalTasks = dayTasks.length;
    const completedCount = completed.length;
    const failedCount = failed.length;
    const pendingCount = pending.length;

    const successRatio = totalTasks > 0 ? Math.round((completedCount / totalTasks) * 100) : 0;
    const failRatio = totalTasks > 0 ? Math.round((failedCount / totalTasks) * 100) : 0;
    const pendingRatio = totalTasks > 0 ? Math.max(0, 100 - successRatio - failRatio) : 0;

    const targetMinutes = dayTasks.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);
    const spentMinutes =
      selectedDate === todayISO
        ? dayTasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0)
        : completed.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);

    const habitsDone = habits.filter((h) => (h.completedDates || []).includes(selectedDate)).length;
    const habitSlips = habits.filter((h) => (h.slipDates || []).includes(selectedDate)).length;
    const habitRate = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;

    return {
      dayTasks,
      totalTasks,
      completedCount,
      failedCount,
      pendingCount,
      successRatio,
      failRatio,
      pendingRatio,
      targetMinutes,
      spentMinutes,
      habitsDone,
      habitSlips,
      habitRate,
    };
  }, [tasks, habits, selectedDate, todayISO]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(formatLocalDateISO(now));
  };

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (dayAnalytics.successRatio / 100) * ringCircumference;

  return (
    <div className="space-y-6">
      {/* Macro Scorecards, Line/Area Graphs, Bar Charts, Donut & Permanent Task Scores */}
      <AnalyticsCharts data={analyticsData} loading={loadingAnalytics} />

      {/* Section Divider for Date-by-Date Explorer */}
      <div className="flex items-center gap-2 pt-2">
        <CalendarDays className="h-4 w-4 text-blue-600" />
        <h2 className="font-display text-base font-bold text-slate-900">
          Calendar &amp; Date-by-Date Records
        </h2>
        <span className="text-xs text-slate-400">
          — Select any date on the left to inspect its full daily report
        </span>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT: Date Selector Calendar */}
      <div className="lg:col-span-7 rounded-2xl card-clean p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">{monthTitle}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              <span className="font-mono-code font-semibold text-blue-600">
                {monthStats.activeDays}
              </span>{' '}
              active days ·{' '}
              <span className="font-mono-code font-semibold text-slate-700">
                {monthStats.totalCompletions}
              </span>{' '}
              completions
              {monthStats.totalFailed > 0 ? (
                <>
                  {' · '}
                  <span className="font-mono-code font-semibold text-rose-600">
                    {monthStats.totalFailed} failed
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
            >
              Today
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Weekday Column Labels */}
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {CALENDAR_WEEKDAYS.map((day) => (
            <div
              key={day}
              className="py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Interactive Calendar Grid */}
        <div
          className={`grid grid-cols-7 gap-1.5 transition-opacity ${
            loadingCal ? 'opacity-65' : 'opacity-100'
          }`}
        >
          {gridCells.map((cell) => {
            if (cell.empty) {
              return <div key={cell.key} className="aspect-square rounded-xl bg-slate-50/40" />;
            }

            const metrics = cell.metrics;
            const intensity = metrics?.intensity || 0;
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayISO;
            const totalDone = (metrics?.tasksDone || 0) + (metrics?.habitsDone || 0);
            const hasReminders = (metrics?.remindersCount || 0) > 0;
            const hasIssues = (metrics?.tasksFailed || 0) > 0 || (metrics?.slips || 0) > 0;
            const isStrongFill = intensity >= 4;

            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedDate(cell.iso)}
                className={`relative aspect-square rounded-xl border p-1.5 sm:p-2 flex flex-col justify-between text-left cursor-pointer transition-all ${
                  INTENSITY_CLASSES[intensity]
                } ${
                  isSelected
                    ? 'ring-2 ring-blue-600 ring-offset-1 z-10'
                    : isToday
                    ? 'ring-1 ring-blue-400'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono-code text-xs font-semibold leading-none ${
                      isToday && !isStrongFill ? 'text-blue-600' : ''
                    }`}
                  >
                    {cell.day}
                  </span>
                  {isToday ? (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isStrongFill ? 'bg-white' : 'bg-blue-600'
                      }`}
                      title="Today"
                    />
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    {totalDone > 0 ? (
                      <span
                        className={`font-mono-code text-[10px] font-semibold leading-none ${
                          isStrongFill ? 'text-blue-100' : 'text-blue-700'
                        }`}
                      >
                        {totalDone}✓
                      </span>
                    ) : null}
                    {hasIssues ? (
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-rose-500"
                        title="Failed task or habit slip logged"
                      />
                    ) : null}
                  </div>

                  {hasReminders ? (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isStrongFill ? 'bg-blue-200' : 'bg-blue-400'
                      }`}
                      title={`${metrics.remindersCount} scheduled reminder(s)`}
                    />
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <span>Less</span>
            <span className="h-3.5 w-3.5 rounded bg-white border border-slate-200" />
            <span className="h-3.5 w-3.5 rounded bg-blue-50 border border-blue-100" />
            <span className="h-3.5 w-3.5 rounded bg-blue-100 border border-blue-200" />
            <span className="h-3.5 w-3.5 rounded bg-blue-200 border border-blue-300" />
            <span className="h-3.5 w-3.5 rounded bg-blue-600" />
            <span>More</span>
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-blue-400" /> Scheduled reminder
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Failed / Slip
            </span>
          </div>
        </div>
      </div>

      {/* RIGHT: Selected Date Complete Records & Analytics Panel */}
      <div className="lg:col-span-5 rounded-2xl card-clean p-5 space-y-5">
        {/* Selected Date Header + Success Ratio Ring */}
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-blue-600 shrink-0" />
              <h3 className="font-display text-base font-bold text-slate-900 truncate">
                {formatLongDate(selectedDate)}
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 flex items-center gap-2">
              <span>Daily performance &amp; records</span>
              {selectedDate === todayISO ? (
                <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                  Today
                </span>
              ) : null}
            </p>
          </div>

          <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90" aria-hidden="true">
              <circle cx="22" cy="22" r={ringRadius} fill="none" stroke="#e2e8f0" strokeWidth="4" />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#2563eb"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute font-mono-code text-[11px] font-bold text-blue-700">
              {dayAnalytics.successRatio}%
            </span>
          </div>
        </div>

        {/* Daily Metrics Grid (Tasks Completed, Success Ratio, Failed Tasks, Pending, Focus Time, Habits) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3">
            <p className="text-[11px] font-medium text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> Completed
            </p>
            <p className="mt-1 font-mono-code text-lg font-bold text-emerald-700">
              {dayAnalytics.completedCount}
              <span className="text-xs font-medium text-emerald-600/70">
                /{dayAnalytics.totalTasks}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
            <p className="text-[11px] font-medium text-blue-800 flex items-center gap-1">
              <TrendingUp className="h-3 w-3" /> Success Ratio
            </p>
            <p className="mt-1 font-mono-code text-lg font-bold text-blue-700">
              {dayAnalytics.successRatio}%
            </p>
          </div>

          <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3">
            <p className="text-[11px] font-medium text-rose-800 flex items-center gap-1">
              <XCircle className="h-3 w-3" /> Failed Tasks
            </p>
            <p className="mt-1 font-mono-code text-lg font-bold text-rose-700">
              {dayAnalytics.failedCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-600">Pending</p>
            <p className="mt-1 font-mono-code text-lg font-bold text-slate-800">
              {dayAnalytics.pendingCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
              <Clock className="h-3 w-3 text-blue-600" /> Focus Time
            </p>
            <p className="mt-1 font-mono-code text-sm font-bold text-slate-900">
              {formatMins(dayAnalytics.spentMinutes)}
              <span className="block text-[10px] font-normal text-slate-400">
                Goal {formatMins(dayAnalytics.targetMinutes)}
              </span>
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <p className="text-[11px] font-medium text-slate-600">Habits</p>
            <p className="mt-1 font-mono-code text-sm font-bold text-slate-900">
              {dayAnalytics.habitsDone}/{habits.length}
              <span className="block text-[10px] font-normal text-slate-400">
                {dayAnalytics.habitSlips > 0
                  ? `${dayAnalytics.habitSlips} slip(s)`
                  : `${dayAnalytics.habitRate}% checked`}
              </span>
            </p>
          </div>
        </div>

        {/* Stacked Outcome Breakdown Bar */}
        {dayAnalytics.totalTasks > 0 ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-medium text-slate-700">Task Outcome Breakdown</span>
              <span className="font-mono-code">
                {dayAnalytics.successRatio}% won · {dayAnalytics.failRatio}% failed ·{' '}
                {dayAnalytics.pendingRatio}% pending
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
              {dayAnalytics.successRatio > 0 ? (
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${dayAnalytics.successRatio}%` }}
                  title={`Completed: ${dayAnalytics.completedCount}`}
                />
              ) : null}
              {dayAnalytics.failRatio > 0 ? (
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${dayAnalytics.failRatio}%` }}
                  title={`Failed: ${dayAnalytics.failedCount}`}
                />
              ) : null}
              {dayAnalytics.pendingRatio > 0 ? (
                <div
                  className="h-full bg-blue-200 transition-all duration-300"
                  style={{ width: `${dayAnalytics.pendingRatio}%` }}
                  title={`Pending: ${dayAnalytics.pendingCount}`}
                />
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Task Records for Selected Date */}
        <div className="space-y-2 pt-1 border-t border-slate-100">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Task Records ({dayAnalytics.totalTasks})
          </h4>

          {dayAnalytics.dayTasks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-4 text-center text-xs text-slate-500">
              No task records found on this date.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
              {dayAnalytics.dayTasks.map((task) => {
                const doneOnDay = (task.completedDates || []).includes(selectedDate);
                const failedOnDay =
                  !doneOnDay && (task.failedDates || []).includes(selectedDate);
                const rem = getNormalizedReminder(task);
                const pStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;

                return (
                  <button
                    key={task._id}
                    type="button"
                    onClick={() => onToggleTaskDate(task._id, selectedDate)}
                    title="Click to toggle completion record for this date"
                    className={`w-full rounded-xl border p-3 text-left flex items-start gap-2.5 cursor-pointer transition-colors ${
                      doneOnDay
                        ? 'border-emerald-200 bg-emerald-50/50'
                        : failedOnDay
                        ? 'border-rose-200 bg-rose-50/50'
                        : 'border-slate-200 bg-white hover:border-blue-200'
                    }`}
                  >
                    {doneOnDay ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                    ) : failedOnDay ? (
                      <XCircle className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
                    ) : (
                      <Circle className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${pStyle.dot}`} />
                          <p
                            className={`text-xs font-semibold truncate ${
                              doneOnDay ? 'line-through text-slate-500' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                        </div>

                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${
                            doneOnDay
                              ? 'bg-emerald-100 text-emerald-700'
                              : failedOnDay
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {doneOnDay ? 'Completed' : failedOnDay ? 'Failed' : 'Pending'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>{task.category}</span>
                        <span className="font-mono-code">{task.targetMinutes}m goal</span>
                        {rem.enabled ? (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                            <Bell className="h-3 w-3" />
                            {formatReminderLabel(rem, task.scheduledDate)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Habit Records for Selected Date */}
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Habit Records ({dayAnalytics.habitsDone}/{habits.length})
          </h4>

          {habits.length === 0 ? (
            <p className="text-xs text-slate-500">No habits tracked yet.</p>
          ) : (
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
              {habits.map((habit) => {
                const doneOnDay = (habit.completedDates || []).includes(selectedDate);
                const slippedOnDay = (habit.slipDates || []).includes(selectedDate);
                const isAdopt = habit.mode === 'adopt';

                return (
                  <button
                    key={habit._id}
                    type="button"
                    onClick={() => onToggleHabitDate(habit._id, selectedDate)}
                    className={`w-full rounded-xl border px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      doneOnDay
                        ? 'border-blue-200 bg-blue-50/70'
                        : slippedOnDay
                        ? 'border-rose-200 bg-rose-50/50'
                        : 'border-slate-200 bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {doneOnDay ? (
                        <CheckCircle2 className="h-4 w-4 text-blue-600 shrink-0" />
                      ) : slippedOnDay ? (
                        <XCircle className="h-4 w-4 text-rose-500 shrink-0" />
                      ) : (
                        <Circle className="h-4 w-4 text-slate-300 shrink-0" />
                      )}
                      <span
                        className={`text-xs font-medium truncate ${
                          doneOnDay ? 'text-blue-900' : 'text-slate-700'
                        }`}
                      >
                        {habit.name}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                        slippedOnDay
                          ? 'bg-rose-100 text-rose-700'
                          : doneOnDay
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {slippedOnDay ? (
                        'Slipped'
                      ) : isAdopt ? (
                        <>
                          <Sparkles className="h-2.5 w-2.5" /> {doneOnDay ? 'Done' : 'Adopt'}
                        </>
                      ) : (
                        <>
                          <ShieldBan className="h-2.5 w-2.5" /> {doneOnDay ? 'Clean' : 'Lose'}
                        </>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
      </section>
    </div>
  );
}
