import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  ListChecks,
  Printer,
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

const ANALYTICS_TABS = [
  { id: 'tasks', label: 'Tasks', icon: ListChecks, desc: 'Single, timer, daily & reminder tasks' },
  { id: 'schedule', label: 'Schedule', icon: CalendarRange, desc: 'Daily, weekly, monthly & yearly schedules' },
  { id: 'adopt', label: 'Adopt', icon: Sparkles, desc: 'Positive habits you are building' },
  { id: 'lose', label: 'Lose', icon: ShieldBan, desc: 'Bad habits you are quitting' },
];

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function AnalyticsView({
  tasks,
  habits,
  refreshKey,
  initialScope = '',
  weekStartsOn = 'monday',
  userName = '',
  onToggleTaskDate,
  onToggleHabitDate,
}) {
  const todayISO = formatLocalDateISO();
  const initialDate = new Date();

  const [scope, setScope] = useState(() =>
    ['tasks', 'schedule', 'adopt', 'lose'].includes(initialScope) ? initialScope : 'tasks'
  );
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayISO);

  useEffect(() => {
    if (['tasks', 'schedule', 'adopt', 'lose'].includes(initialScope)) {
      setScope(initialScope);
    }
  }, [initialScope]);

  const [calendarData, setCalendarData] = useState(null);
  const [loadingCal, setLoadingCal] = useState(true);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);

  const monthKey = formatMonthKey(viewYear, viewMonth);

  useEffect(() => {
    let active = true;
    setLoadingAnalytics(true);
    fetchAnalytics(scope)
      .then((res) => {
        if (active) setAnalyticsData(res);
      })
      .catch(() => {
        // Fallback gracefully
      })
      .finally(() => {
        if (active) setLoadingAnalytics(false);
      });
    return () => {
      active = false;
    };
  }, [scope, refreshKey]);

  useEffect(() => {
    let active = true;
    setLoadingCal(true);
    fetchCalendar(monthKey, scope)
      .then((res) => {
        if (active) setCalendarData(res);
      })
      .catch(() => {
        // Selected-date metrics still compute locally
      })
      .finally(() => {
        if (active) setLoadingCal(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, scope, refreshKey]);

  // Scoped datasets for live counts & selected-date inspection
  const scopedDatasets = useMemo(() => {
    const regularTasks = tasks.filter((t) => !t.schedule?.isScheduled);
    const scheduledTasks = tasks.filter((t) => Boolean(t.schedule?.isScheduled));
    const adoptHabits = habits.filter((h) => h.mode === 'adopt');
    const loseHabits = habits.filter((h) => h.mode === 'lose');
    return {
      tasks: regularTasks,
      schedule: scheduledTasks,
      adopt: adoptHabits,
      lose: loseHabits,
    };
  }, [tasks, habits]);

  const monthTitle = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth]
  );

  const weekdaysHeader = useMemo(
    () =>
      weekStartsOn === 'sunday'
        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        : CALENDAR_WEEKDAYS,
    [weekStartsOn]
  );

  const gridCells = useMemo(() => {
    const firstDayJS = new Date(viewYear, viewMonth, 1).getDay();
    const leadingBlanks = weekStartsOn === 'sunday' ? firstDayJS : (firstDayJS + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ empty: true, key: `blank-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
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
  }, [viewYear, viewMonth, calendarData, weekStartsOn]);

  const monthStats = useMemo(() => {
    const dayValues = Object.values(calendarData?.days || {});
    const activeDays = dayValues.filter(
      (d) => (d.tasksDone || 0) + (d.habitsDone || 0) > 0
    ).length;
    const totalCompletions = dayValues.reduce(
      (acc, d) => acc + (d.tasksDone || 0) + (d.habitsDone || 0),
      0
    );
    const totalIssues = dayValues.reduce(
      (acc, d) => acc + (d.tasksFailed || 0) + (d.slips || 0),
      0
    );
    return { activeDays, totalCompletions, totalIssues };
  }, [calendarData]);

  const isHabitScope = scope === 'adopt' || scope === 'lose';
  const isScheduleScope = scope === 'schedule';

  // Scoped Daily Analytics for the Selected Date
  const dayAnalytics = useMemo(() => {
    if (isHabitScope) {
      const list = scope === 'adopt' ? scopedDatasets.adopt : scopedDatasets.lose;
      const doneList = list.filter((h) => (h.completedDates || []).includes(selectedDate));
      const slippedList =
        scope === 'lose'
          ? list.filter((h) => (h.slipDates || []).includes(selectedDate))
          : [];
      const pendingList = list.filter(
        (h) =>
          !(h.completedDates || []).includes(selectedDate) &&
          !(scope === 'lose' && (h.slipDates || []).includes(selectedDate))
      );

      const total = list.length;
      const completedCount = doneList.length;
      const failedCount = slippedList.length;
      const pendingCount = pendingList.length;
      const successRatio = total > 0 ? Math.round((completedCount / total) * 100) : 0;
      const failRatio = total > 0 ? Math.round((failedCount / total) * 100) : 0;
      const pendingRatio = total > 0 ? Math.max(0, 100 - successRatio - failRatio) : 0;

      return {
        items: list,
        total,
        completedCount,
        failedCount,
        pendingCount,
        successRatio,
        failRatio,
        pendingRatio,
        targetMinutes: 0,
        spentMinutes: 0,
      };
    }

    const pool = isScheduleScope ? scopedDatasets.schedule : scopedDatasets.tasks;
    const dayItems = pool.filter((t) => taskAppliesToDate(t, selectedDate));
    const completed = dayItems.filter((t) => (t.completedDates || []).includes(selectedDate));
    const failed = dayItems.filter(
      (t) =>
        !(t.completedDates || []).includes(selectedDate) &&
        (t.failedDates || []).includes(selectedDate)
    );
    const pending = dayItems.filter(
      (t) =>
        !(t.completedDates || []).includes(selectedDate) &&
        !(t.failedDates || []).includes(selectedDate)
    );

    const total = dayItems.length;
    const completedCount = completed.length;
    const failedCount = failed.length;
    const pendingCount = pending.length;

    const successRatio = total > 0 ? Math.round((completedCount / total) * 100) : 0;
    const failRatio = total > 0 ? Math.round((failedCount / total) * 100) : 0;
    const pendingRatio = total > 0 ? Math.max(0, 100 - successRatio - failRatio) : 0;

    const targetMinutes = dayItems.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);
    const spentMinutes =
      selectedDate === todayISO
        ? dayItems.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0)
        : completed.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);

    return {
      items: dayItems,
      total,
      completedCount,
      failedCount,
      pendingCount,
      successRatio,
      failRatio,
      pendingRatio,
      targetMinutes,
      spentMinutes,
    };
  }, [scope, isHabitScope, isScheduleScope, scopedDatasets, selectedDate, todayISO]);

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

  const activeTabMeta = ANALYTICS_TABS.find((t) => t.id === scope) || ANALYTICS_TABS[0];

  const handleExportCsv = () => {
    const rows = [];
    const sc = analyticsData?.scores || {};
    rows.push(['DevTracker Analytics Export', activeTabMeta.label, todayISO]);
    rows.push(['Overall Score', `${sc.overallPerformanceScore ?? 0}%`, `Grade: ${sc.grade || '-'}`]);
    rows.push([]);

    rows.push(['--- 14-Day Daily Trend ---']);
    rows.push(['Date', 'Weekday', 'Completed / Clean', 'Failed / Slips', 'Daily Score (%)']);
    for (const day of analyticsData?.dailyTrend || []) {
      rows.push([day.date, day.weekday, day.primaryDone ?? 0, day.failed ?? 0, day.score ?? 0]);
    }
    rows.push([]);

    if (isHabitScope) {
      rows.push([`--- ${activeTabMeta.label} Habits ---`]);
      rows.push(['Name', 'Mode', 'Current Streak', 'Best Streak', 'Target Days', 'Total Logged', 'Total Slips', 'Trigger', 'Replacement']);
      for (const h of scopedDatasets[scope] || []) {
        rows.push([
          h.name,
          h.mode,
          h.streakDays || 0,
          h.bestStreak || 0,
          h.targetDays || 21,
          (h.completedDates || []).length,
          Math.max(Number(h.slipCount) || 0, (h.slipDates || []).length),
          h.trigger || '',
          h.replacement || '',
        ]);
      }
    } else {
      rows.push([`--- ${activeTabMeta.label} Records ---`]);
      rows.push(['Title', 'Category', 'Type', 'Priority', 'Status', 'Scheduled Date', 'Target Mins', 'Spent Mins', 'Completed Days', 'Failed Days', 'Schedule Scope', 'Time Slot']);
      for (const t of scopedDatasets[scope] || []) {
        rows.push([
          t.title,
          t.category || '',
          t.taskType || 'timed',
          t.priority || 'medium',
          t.status || (t.completed ? 'completed' : 'active'),
          t.scheduledDate || '',
          t.targetMinutes || 0,
          t.spentMinutes || 0,
          (t.completedDates || []).length,
          (t.failedDates || []).length,
          t.schedule?.isScheduled ? t.schedule.scope : '',
          t.schedule?.isScheduled ? `${t.schedule.startTime || ''}-${t.schedule.endTime || ''}` : '',
        ]);
      }
    }

    const csvText = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devtracker-${scope}-analytics-${todayISO}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 sm:space-y-8 dt-reveal">
      {/* Executive PDF Print Header (only visible when printing / saving PDF) */}
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              DevTracker Analytics Report
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              {activeTabMeta.label} Performance Summary
            </h1>
          </div>
          <div className="text-right text-xs text-slate-600">
            {userName ? <p className="font-semibold text-slate-900">{userName}</p> : null}
            <p>{formatLongDate(todayISO)}</p>
          </div>
        </div>
      </div>

      {/* 4-OPTION ANALYTICS SWITCHER + EXPORT / PRINT ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Analytics views"
          className="grid grid-cols-2 sm:inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 w-full sm:w-auto"
        >
          {ANALYTICS_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = scope === tab.id;
            const count = scopedDatasets[tab.id]?.length ?? 0;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setScope(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                {count > 0 ? (
                  <span
                    className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] leading-none shrink-0 ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 no-print w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-600 cursor-pointer transition-colors"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* SCOPED EXECUTIVE SCORECARDS & GRAPHS */}
      <AnalyticsCharts scope={scope} data={analyticsData} loading={loadingAnalytics} />

      {/* SECTION DIVIDER FOR DATE-BY-DATE CALENDAR EXPLORER */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-2">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4.5 w-4.5 text-blue-600" />
          <h2 className="font-display text-lg font-bold text-slate-900">
            Date-by-Date Records
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Pick a calendar day to inspect or toggle {activeTabMeta.label.toLowerCase()} records.
        </p>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Scoped Date Selector Calendar */}
        <div className="lg:col-span-7 rounded-2xl card-clean p-3.5 sm:p-5 space-y-4 min-w-0">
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
                {scope === 'lose'
                  ? 'clean logs'
                  : scope === 'adopt'
                  ? 'check-ins'
                  : scope === 'schedule'
                  ? 'blocks done'
                  : 'completions'}
                {monthStats.totalIssues > 0 ? (
                  <>
                    {' · '}
                    <span className="font-mono-code font-semibold text-rose-600">
                      {monthStats.totalIssues} {scope === 'lose' ? 'slips' : 'failed'}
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

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {weekdaysHeader.map((day) => (
              <div
                key={day}
                className="py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-slate-400"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar Grid */}
          <div
            className={`grid grid-cols-7 gap-1 sm:gap-1.5 transition-opacity ${
              loadingCal ? 'opacity-65' : 'opacity-100'
            }`}
          >
            {gridCells.map((cell) => {
              if (cell.empty) {
                return <div key={cell.key} className="aspect-square rounded-lg sm:rounded-xl bg-slate-50/40" />;
              }

              const metrics = cell.metrics;
              const intensity = metrics?.intensity || 0;
              const isSelected = cell.iso === selectedDate;
              const isToday = cell.iso === todayISO;
              const totalDone = (metrics?.tasksDone || 0) + (metrics?.habitsDone || 0);
              const hasReminders = (metrics?.remindersCount || 0) > 0;
              const hasIssues = (metrics?.tasksFailed || 0) > 0 || (metrics?.slips || 0) > 0;
              const scheduleColors = metrics?.scheduleColors || [];
              const isStrongFill = intensity >= 4;

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso)}
                  className={`relative aspect-square rounded-lg sm:rounded-xl border p-1 sm:p-2 flex flex-col justify-between text-left cursor-pointer transition-all ${
                    INTENSITY_CLASSES[intensity]
                  } ${
                    isSelected
                      ? 'ring-2 ring-blue-600 ring-offset-1 z-10'
                      : isToday
                      ? 'ring-1 ring-blue-400'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-0.5 sm:gap-1">
                    <span
                      className={`font-mono-code text-[11px] sm:text-xs font-semibold leading-none ${
                        isToday && !isStrongFill ? 'text-blue-600' : ''
                      }`}
                    >
                      {cell.day}
                    </span>
                    {isToday ? (
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          isStrongFill ? 'bg-white' : 'bg-blue-600'
                        }`}
                        title="Today"
                      />
                    ) : null}
                  </div>

                  <div className="flex items-center justify-between gap-0.5 sm:gap-1">
                    <div className="flex items-center gap-0.5 sm:gap-1">
                      {totalDone > 0 ? (
                        <span
                          className={`font-mono-code text-[9px] sm:text-[10px] font-semibold leading-none ${
                            isStrongFill ? 'text-blue-100' : 'text-blue-700'
                          }`}
                        >
                          {totalDone}✓
                        </span>
                      ) : null}
                      {hasIssues ? (
                        <span
                          className="h-1.5 w-1.5 rounded-full bg-rose-500"
                          title={scope === 'lose' ? 'Slip logged' : 'Failed record'}
                        />
                      ) : null}
                    </div>

                    {isScheduleScope && scheduleColors.length > 0 ? (
                      <div className="flex items-center gap-0.5">
                        {scheduleColors.slice(0, 3).map((c) => (
                          <span
                            key={c}
                            className="h-2 w-2 rounded-full ring-1 ring-white/70"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    ) : hasReminders ? (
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
              {isScheduleScope ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-violet-500" /> Schedule colors
                </span>
              ) : !isHabitScope ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-blue-400" /> Reminder armed
                </span>
              ) : null}
              {scope !== 'adopt' ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />{' '}
                  {scope === 'lose' ? 'Slip' : 'Failed'}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* RIGHT: Selected Date Complete Records Panel for Current Scope */}
        <div className="lg:col-span-5 rounded-2xl card-clean p-4 sm:p-5 space-y-4 sm:space-y-5 min-w-0">
          {/* Date Header + Success Ratio Ring */}
          <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600 shrink-0" />
                <h3 className="font-display text-base font-bold text-slate-900 truncate">
                  {formatLongDate(selectedDate)}
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500 flex items-center gap-2">
                <span>{activeTabMeta.label} daily records</span>
                {selectedDate === todayISO ? (
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                    Today
                  </span>
                ) : null}
              </p>
            </div>

            <div className="relative h-12 w-12 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r={ringRadius}
                  fill="none"
                  className="stroke-slate-200"
                  strokeWidth="4"
                />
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

          {/* Daily Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3">
              <p className="text-[11px] font-medium text-emerald-800 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />{' '}
                {scope === 'lose' ? 'Clean Days' : scope === 'adopt' ? 'Checked' : 'Completed'}
              </p>
              <p className="mt-1 font-mono-code text-lg font-bold text-emerald-700">
                {dayAnalytics.completedCount}
                <span className="text-xs font-medium text-emerald-600/70">
                  /{dayAnalytics.total}
                </span>
              </p>
            </div>

            <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
              <p className="text-[11px] font-medium text-blue-800 flex items-center gap-1">
                <TrendingUp className="h-3 w-3" />{' '}
                {scope === 'lose' ? 'Clean Ratio' : 'Success Ratio'}
              </p>
              <p className="mt-1 font-mono-code text-lg font-bold text-blue-700">
                {dayAnalytics.successRatio}%
              </p>
            </div>

            {scope !== 'adopt' ? (
              <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3">
                <p className="text-[11px] font-medium text-rose-800 flex items-center gap-1">
                  <XCircle className="h-3 w-3" /> {scope === 'lose' ? 'Slips' : 'Failed'}
                </p>
                <p className="mt-1 font-mono-code text-lg font-bold text-rose-700">
                  {dayAnalytics.failedCount}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-medium text-slate-600">Remaining</p>
                <p className="mt-1 font-mono-code text-lg font-bold text-slate-800">
                  {dayAnalytics.pendingCount}
                </p>
              </div>
            )}

            {!isHabitScope ? (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-[11px] font-medium text-slate-600">Pending</p>
                  <p className="mt-1 font-mono-code text-lg font-bold text-slate-800">
                    {dayAnalytics.pendingCount}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 col-span-2">
                  <p className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
                    <Clock className="h-3 w-3 text-blue-600" /> Focus Time Logged / Goal
                  </p>
                  <p className="mt-1 font-mono-code text-base font-bold text-slate-900">
                    {formatMins(dayAnalytics.spentMinutes)}{' '}
                    <span className="text-xs font-normal text-slate-400">
                      / {formatMins(dayAnalytics.targetMinutes)}
                    </span>
                  </p>
                </div>
              </>
            ) : null}
          </div>

          {/* Stacked Outcome Breakdown Bar */}
          {dayAnalytics.total > 0 ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-medium text-slate-700">Daily Breakdown</span>
                <span className="font-mono-code">
                  {dayAnalytics.successRatio}% {scope === 'lose' ? 'clean' : 'done'}
                  {scope !== 'adopt' ? ` · ${dayAnalytics.failRatio}% ${scope === 'lose' ? 'slips' : 'failed'}` : ''}
                  {' · '}
                  {dayAnalytics.pendingRatio}% pending
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                {dayAnalytics.successRatio > 0 ? (
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${dayAnalytics.successRatio}%` }}
                  />
                ) : null}
                {dayAnalytics.failRatio > 0 ? (
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${dayAnalytics.failRatio}%` }}
                  />
                ) : null}
                {dayAnalytics.pendingRatio > 0 ? (
                  <div
                    className="h-full bg-blue-200 transition-all duration-300"
                    style={{ width: `${dayAnalytics.pendingRatio}%` }}
                  />
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Scoped Interactive Records List */}
          <div className="space-y-2 pt-1 border-t border-slate-100">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {activeTabMeta.label} Records ({dayAnalytics.total})
            </h4>

            {dayAnalytics.items.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-5 text-center text-xs text-slate-500">
                No {activeTabMeta.label.toLowerCase()} records found on this date.
              </p>
            ) : isHabitScope ? (
              <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                {dayAnalytics.items.map((habit) => {
                  const doneOnDay = (habit.completedDates || []).includes(selectedDate);
                  const slippedOnDay = (habit.slipDates || []).includes(selectedDate);
                  const isAdopt = scope === 'adopt';

                  return (
                    <button
                      key={habit._id}
                      type="button"
                      onClick={() => onToggleHabitDate(habit._id, selectedDate)}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        doneOnDay
                          ? 'border-blue-200 bg-blue-50/70'
                          : slippedOnDay
                          ? 'border-rose-200 bg-rose-50/50'
                          : 'border-slate-200 bg-white hover:border-blue-200'
                      }`}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {doneOnDay ? (
                          <CheckCircle2 className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                        ) : slippedOnDay ? (
                          <XCircle className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
                        ) : (
                          <Circle className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-semibold truncate ${
                              doneOnDay ? 'text-blue-900' : 'text-slate-800'
                            }`}
                          >
                            {habit.name}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono-code">
                            Streak: {habit.streakDays || 0}d / {habit.targetDays || 21}d
                            {!isAdopt && habit.replacement ? ` · Swap: ${habit.replacement}` : ''}
                          </p>
                        </div>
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
                            <Sparkles className="h-2.5 w-2.5" /> {doneOnDay ? 'Done' : 'Pending'}
                          </>
                        ) : (
                          <>
                            <ShieldBan className="h-2.5 w-2.5" /> {doneOnDay ? 'Clean' : 'Unlogged'}
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                {dayAnalytics.items.map((task) => {
                  const doneOnDay = (task.completedDates || []).includes(selectedDate);
                  const failedOnDay =
                    !doneOnDay && (task.failedDates || []).includes(selectedDate);
                  const rem = getNormalizedReminder(task);
                  const pStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;
                  const sch = task.schedule;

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
                            {isScheduleScope && sch?.color ? (
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: sch.color }}
                              />
                            ) : (
                              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${pStyle.dot}`} />
                            )}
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
                          {isScheduleScope && sch?.startTime ? (
                            <span className="font-mono-code font-medium text-blue-700">
                              {sch.startTime}
                              {sch.endTime ? `–${sch.endTime}` : ''} · {sch.scope}
                            </span>
                          ) : (
                            <span className="font-mono-code">{task.targetMinutes}m goal</span>
                          )}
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
        </div>
      </section>
    </div>
  );
}
