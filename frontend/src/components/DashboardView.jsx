import { useMemo } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  XCircle,
} from 'lucide-react';
import {
  formatLocalDateISO,
  formatLongDate,
  getTaskStatus,
  taskAppliesToDate,
} from '../utils/reminders.js';
import { TaskItem } from './TaskItem.jsx';

export function DashboardView({
  user,
  tasks,
  loading,
  activeTimer,
  onToggleComplete,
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

  // All tasks belonging to today (scheduled today, recurring today, or acted on today)
  const todayAllTasks = useMemo(
    () =>
      tasks.filter(
        (t) => taskAppliesToDate(t, todayISO) || (t.failedDates || []).includes(todayISO)
      ),
    [tasks, todayISO]
  );

  // Only active/in-progress today tasks remain on the Dashboard;
  // completed tasks shift to Tasks -> Completed, and failed tasks shift to Tasks -> Failed.
  const todayActiveTasks = useMemo(() => {
    const active = todayAllTasks.filter((t) => getTaskStatus(t) === 'active');
    if (!activeTimer) return active;
    // Float the task currently being timed to the very top of Dashboard
    return active.slice().sort((a, b) => {
      if (a._id === activeTimer.taskId) return -1;
      if (b._id === activeTimer.taskId) return 1;
      return 0;
    });
  }, [todayAllTasks, activeTimer]);

  const todayCompletedCount = useMemo(
    () => todayAllTasks.filter((t) => getTaskStatus(t) === 'completed').length,
    [todayAllTasks]
  );

  const todayFailedCount = useMemo(
    () => todayAllTasks.filter((t) => getTaskStatus(t) === 'failed').length,
    [todayAllTasks]
  );

  const todayProgressPct = useMemo(() => {
    if (todayAllTasks.length === 0) return 0;
    const totalPoints = todayAllTasks.reduce((sum, t) => {
      const st = getTaskStatus(t);
      if (st === 'completed') return sum + 100;
      if (st === 'failed') return sum;
      const targetSec = Math.max(60, (Number(t.targetMinutes) || 30) * 60);
      const liveExtra = activeTimer?.taskId === t._id ? activeTimer.elapsedSeconds : 0;
      const spentSec = (Number(t.spentMinutes) || 0) * 60 + liveExtra;
      return sum + Math.min(99, Math.round((spentSec / targetSec) * 100));
    }, 0);
    return Math.round(totalPoints / todayAllTasks.length);
  }, [todayAllTasks, activeTimer]);

  const otherScheduledCount = useMemo(
    () => Math.max(0, tasks.length - todayAllTasks.length),
    [tasks.length, todayAllTasks.length]
  );

  return (
    <section className="space-y-5">
      {/* Today's Focus Banner Card */}
      <div className="rounded-2xl card-clean p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
              <CalendarCheck2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-semibold text-blue-600">{formatLongDate(todayISO)}</p>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {user ? `Today's Queue — ${user.name.split(' ')[0]}` : "Today's Tasks Queue"}
              </h2>
            </div>
          </div>

          {/* Live Status Shift Counters (clickable shortcuts into Tasks sections) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 font-semibold text-blue-700">
              <Clock className="h-3.5 w-3.5" />
              <span className="font-mono-code">{todayActiveTasks.length}</span>
              <span>To Do</span>
            </span>

            <button
              type="button"
              onClick={() => onOpenTasksTab('completed')}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer transition-colors"
              title="View completed tasks in Tasks → Completed"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span className="font-mono-code">{todayCompletedCount}</span>
              <span>Completed</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenTasksTab('failed')}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer transition-colors"
              title="View failed tasks in Tasks → Failed"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span className="font-mono-code">{todayFailedCount}</span>
              <span>Failed</span>
            </button>
          </div>
        </div>

        {/* Today's Overall Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Today&apos;s Completion Progress ({todayCompletedCount} of {todayAllTasks.length} tasks done)
            </span>
            <span className="font-mono-code font-bold text-blue-600">{todayProgressPct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${todayProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Today's Active / In-Progress Tasks ONLY */}
      {loading ? (
        <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
          Loading today&apos;s tasks...
        </div>
      ) : todayActiveTasks.length === 0 ? (
        <div className="rounded-2xl card-clean p-10 text-center space-y-3">
          <p className="font-display text-base font-bold text-slate-900">
            {todayAllTasks.length === 0
              ? 'No tasks scheduled for today yet'
              : "Today's active queue is clear"}
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {todayAllTasks.length === 0
              ? 'Open the Tasks tab to create and schedule tasks for today.'
              : `You completed ${todayCompletedCount} and marked ${todayFailedCount} failed today. All completed and failed tasks are archived inside the Tasks tab.`}
          </p>

          {todayCompletedCount > 0 || todayFailedCount > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {todayCompletedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('completed')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>View Completed ({todayCompletedCount})</span>
                </button>
              ) : null}

              {todayFailedCount > 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('failed')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>View Failed ({todayFailedCount})</span>
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          {todayActiveTasks.map((task) => {
            const running = activeTimer?.taskId === task._id;
            return (
              <TaskItem
                key={task._id}
                task={task}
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
          })}
        </div>
      )}

      {/* Subtle Footer Pointer to Shifted / Upcoming Tasks */}
      {todayCompletedCount > 0 || todayFailedCount > 0 || otherScheduledCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
          <span>
            Completed ({todayCompletedCount}) &amp; Failed ({todayFailedCount}) tasks move
            automatically to <strong className="font-semibold text-slate-700">Tasks</strong>
            {otherScheduledCount > 0
              ? ` · ${otherScheduledCount} upcoming scheduled for other dates`
              : ''}
            .
          </span>
          <button
            type="button"
            onClick={() => onOpenTasksTab('all')}
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 cursor-pointer shrink-0"
          >
            <span>Open Tasks</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
