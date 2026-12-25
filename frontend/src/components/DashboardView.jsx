import { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Repeat,
  XCircle,
} from 'lucide-react';
import {
  formatLocalDateISO,
  formatLongDate,
  getTaskStatus,
  taskAppliesToDate,
} from '../utils/reminders.js';
import { TaskItem } from './TaskItem.jsx';
import { DailyRoutineSection } from './DailyRoutineSection.jsx';
import { QuotesPoetryWidget } from './QuotesPoetryWidget.jsx';
import { AiCoachWidget } from './AiCoachWidget.jsx';

export function DashboardView({
  user,
  isAuthenticated,
  tasks,
  loading,
  activeTimer,
  onToggleComplete,
  onSetDateStatus,
  onInspectHistory,
  onMarkFailed,
  onRestoreTask,
  onAddMinutes,
  onUpdateReminder,
  onStartTimer,
  onStopTimer,
  onDelete,
  onOpenTasksTab,
}) {
  const todayISO = formatLocalDateISO();

  // Independent collapsible dropdowns inside the unified Today's Tasks box (collapsed by default)
  const [timerOpen, setTimerOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);

  const dailyTasks = useMemo(() => tasks.filter((t) => t.taskType === 'daily'), [tasks]);

  const dailyDoneToday = useMemo(
    () => dailyTasks.filter((t) => (t.completedDates || []).includes(todayISO)).length,
    [dailyTasks, todayISO]
  );

  const dailyCrossedToday = useMemo(
    () =>
      dailyTasks.filter(
        (t) =>
          !(t.completedDates || []).includes(todayISO) &&
          (t.failedDates || []).includes(todayISO)
      ).length,
    [dailyTasks, todayISO]
  );

  const dailyPendingToday = Math.max(0, dailyTasks.length - dailyDoneToday - dailyCrossedToday);

  const todayTimedTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.taskType !== 'daily' &&
          (taskAppliesToDate(t, todayISO) || (t.failedDates || []).includes(todayISO))
      ),
    [tasks, todayISO]
  );

  const todayActiveTasks = useMemo(() => {
    const active = todayTimedTasks.filter((t) => getTaskStatus(t) === 'active');
    if (!activeTimer) return active;
    return active.slice().sort((a, b) => {
      if (a._id === activeTimer.taskId) return -1;
      if (b._id === activeTimer.taskId) return 1;
      return 0;
    });
  }, [todayTimedTasks, activeTimer]);

  const todayCompletedCount = useMemo(
    () => todayTimedTasks.filter((t) => getTaskStatus(t) === 'completed').length,
    [todayTimedTasks]
  );

  const todayFailedCount = useMemo(
    () => todayTimedTasks.filter((t) => getTaskStatus(t) === 'failed').length,
    [todayTimedTasks]
  );

  const combinedTotal = todayTimedTasks.length + dailyTasks.length;
  const combinedToDo = todayActiveTasks.length + dailyPendingToday;
  const combinedCompleted = todayCompletedCount + dailyDoneToday;
  const combinedFailed = todayFailedCount + dailyCrossedToday;

  const todayProgressPct = useMemo(() => {
    if (combinedTotal === 0) return 0;
    const timedPoints = todayTimedTasks.reduce((sum, t) => {
      const st = getTaskStatus(t);
      if (st === 'completed') return sum + 100;
      if (st === 'failed') return sum;
      const targetSec = Math.max(60, (Number(t.targetMinutes) || 30) * 60);
      const liveExtra = activeTimer?.taskId === t._id ? activeTimer.elapsedSeconds : 0;
      const spentSec = (Number(t.spentMinutes) || 0) * 60 + liveExtra;
      return sum + Math.min(99, Math.round((spentSec / targetSec) * 100));
    }, 0);
    const dailyPoints = dailyDoneToday * 100;
    return Math.round((timedPoints + dailyPoints) / combinedTotal);
  }, [todayTimedTasks, dailyDoneToday, combinedTotal, activeTimer]);

  return (
    /* Left-aligned 2-column Dashboard grid: Today's Tasks sits cleanly on the left (7 cols), leaving 5 cols on the right ready for future panels */
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-7 space-y-3">
        {/* SINGLE UNIFIED BOX: Today's Tasks -> Timer Tasks (dropdown) -> Daily Tasks (dropdown) -> Today's Completion Progress (bottom) */}
        <div className="rounded-2xl card-clean overflow-hidden">
          {/* 1. Card Top Heading: Today's Tasks */}
          <div className="px-4 py-3.5 border-b border-slate-100 flex flex-wrap items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <CalendarCheck2 className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-blue-600 leading-tight">
                {formatLongDate(todayISO)}
              </p>
              <h2 className="font-display text-lg font-bold text-slate-900 leading-tight">
                {user ? `Today's Tasks — ${user.name.split(' ')[0]}` : "Today's Tasks"}
              </h2>
            </div>
          </div>

          {/* 2. Collapsible Dropdown Section #1: Timer Tasks */}
          <div className="border-b border-slate-200/80">
            <button
              type="button"
              onClick={() => setTimerOpen((o) => !o)}
              aria-expanded={timerOpen}
              className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-100/70 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-600" />
                <span className="font-display text-sm font-bold text-slate-900">Timer Tasks</span>
                <span className="rounded-md bg-blue-100/80 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-blue-700">
                  {todayActiveTasks.length}
                </span>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">
                <span>{timerOpen ? 'Hide' : 'Show'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                    timerOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {timerOpen ? (
              <div className="p-3.5 space-y-2.5 bg-white">
                {loading ? (
                  <div className="py-6 text-center text-xs text-slate-500">
                    Loading today&apos;s timer tasks...
                  </div>
                ) : todayActiveTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      {todayTimedTasks.length === 0
                        ? 'No timer tasks scheduled for today'
                        : "Today's timer queue is clear"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {todayTimedTasks.length === 0
                        ? 'Add one in the Tasks tab to start timing.'
                        : `${todayCompletedCount} completed and ${todayFailedCount} failed moved to Tasks.`}
                    </p>
                  </div>
                ) : (
                  todayActiveTasks.map((task) => {
                    const running = activeTimer?.taskId === task._id;
                    return (
                      <TaskItem
                        key={task._id}
                        task={task}
                        compact
                        isRunning={running}
                        elapsedSeconds={running ? activeTimer.elapsedSeconds : 0}
                        onToggleComplete={onToggleComplete}
                        onMarkFailed={onMarkFailed}
                        onRestoreTask={onRestoreTask}
                        onAddMinutes={onAddMinutes}
                        onUpdateReminder={onUpdateReminder}
                        onStartTimer={onStartTimer}
                        onStopTimer={onStopTimer}
                        onDelete={onDelete}
                      />
                    );
                  })
                )}
              </div>
            ) : null}
          </div>

          {/* 3. Collapsible Dropdown Section #2: Daily Tasks (3 days before + Today + 2 days after) */}
          <div className="border-b border-slate-200/80">
            <button
              type="button"
              onClick={() => setDailyOpen((o) => !o)}
              aria-expanded={dailyOpen}
              className="w-full px-4 py-3 bg-slate-50/70 hover:bg-slate-100/70 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <Repeat className="h-4 w-4 text-blue-600" />
                <span className="font-display text-sm font-bold text-slate-900">Daily Tasks</span>
                <span className="rounded-md bg-blue-100/80 px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-blue-700">
                  {dailyDoneToday}/{dailyTasks.length}
                </span>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600">
                <span>{dailyOpen ? 'Hide' : 'Show'}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-500 transition-transform duration-200 ${
                    dailyOpen ? 'rotate-180' : ''
                  }`}
                />
              </span>
            </button>

            {dailyOpen ? (
              <div className="bg-white">
                <DailyRoutineSection
                  embedded
                  dailyTasks={dailyTasks}
                  onSetDateStatus={onSetDateStatus}
                  onInspectHistory={onInspectHistory}
                  onDelete={onDelete}
                />
              </div>
            ) : null}
          </div>

          {/* 4. Bottom Footer Inside Same Box: Today's Completion Progress (Timer + Daily) */}
          <div className="px-4 py-3.5 bg-slate-50/50 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-medium text-slate-600">
                Today&apos;s Completion Progress ({combinedCompleted}/{combinedTotal})
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  <span className="font-mono-code">{combinedToDo}</span> To Do
                </span>
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('completed')}
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span className="font-mono-code">{combinedCompleted}</span> Completed
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('failed')}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  <XCircle className="h-3 w-3" />
                  <span className="font-mono-code">{combinedFailed}</span> Failed
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${todayProgressPct}%` }}
                />
              </div>
              <span className="font-mono-code text-xs font-bold text-blue-600">
                {todayProgressPct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column (lg:col-span-5): Quotes & Poetry (top) + DevTracker AI Chat & Voice (bottom) */}
      <aside className="lg:col-span-5 space-y-5">
        <QuotesPoetryWidget isAuthenticated={isAuthenticated} />
        <AiCoachWidget key={user?.id || 'locked'} user={user} />
      </aside>
    </section>
  );
}
