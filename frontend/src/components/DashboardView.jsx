import { useMemo, useState } from 'react';
import {
  Bell,
  CalendarCheck2,
  ChevronDown,
  Clock,
  ListTodo,
  Plus,
  Repeat,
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
  onWorkspaceMutated,
  onNavigate,
}) {
  const todayISO = formatLocalDateISO();

  // All 4 collapsible groups stay closed by default
  const [timerOpen, setTimerOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [reminderOpen, setReminderOpen] = useState(false);
  const [simpleOpen, setSimpleOpen] = useState(false);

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

  const todayNonDailyTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.taskType !== 'daily' &&
          (taskAppliesToDate(t, todayISO) || (t.failedDates || []).includes(todayISO))
      ),
    [tasks, todayISO]
  );

  const todayTimedTasks = useMemo(
    () => todayNonDailyTasks.filter((t) => !t.taskType || t.taskType === 'timed'),
    [todayNonDailyTasks]
  );

  const todayReminderTasks = useMemo(
    () => todayNonDailyTasks.filter((t) => t.taskType === 'reminder'),
    [todayNonDailyTasks]
  );

  const todaySimpleTasks = useMemo(
    () => todayNonDailyTasks.filter((t) => t.taskType === 'task'),
    [todayNonDailyTasks]
  );

  const todayActiveTimed = useMemo(() => {
    const active = todayTimedTasks.filter((t) => getTaskStatus(t) === 'active');
    if (!activeTimer) return active;
    return active.slice().sort((a, b) => {
      if (a._id === activeTimer.taskId) return -1;
      if (b._id === activeTimer.taskId) return 1;
      return 0;
    });
  }, [todayTimedTasks, activeTimer]);

  const todayActiveReminders = useMemo(
    () => todayReminderTasks.filter((t) => getTaskStatus(t) === 'active'),
    [todayReminderTasks]
  );

  const todayActiveSimple = useMemo(
    () => todaySimpleTasks.filter((t) => getTaskStatus(t) === 'active'),
    [todaySimpleTasks]
  );

  const todayCompletedCount = useMemo(
    () => todayNonDailyTasks.filter((t) => getTaskStatus(t) === 'completed').length,
    [todayNonDailyTasks]
  );

  const todayFailedCount = useMemo(
    () => todayNonDailyTasks.filter((t) => getTaskStatus(t) === 'failed').length,
    [todayNonDailyTasks]
  );

  const combinedTotal = todayNonDailyTasks.length + dailyTasks.length;
  const combinedToDo =
    todayActiveTimed.length +
    todayActiveReminders.length +
    todayActiveSimple.length +
    dailyPendingToday;
  const combinedCompleted = todayCompletedCount + dailyDoneToday;
  const combinedFailed = todayFailedCount + dailyCrossedToday;

  const todayProgressPct = useMemo(() => {
    if (combinedTotal === 0) return 0;
    const nonDailyPoints = todayNonDailyTasks.reduce((sum, t) => {
      const st = getTaskStatus(t);
      if (st === 'completed') return sum + 100;
      if (st === 'failed') return sum;
      if (t.taskType && t.taskType !== 'timed') return sum;
      const targetSec = Math.max(60, (Number(t.targetMinutes) || 30) * 60);
      const liveExtra = activeTimer?.taskId === t._id ? activeTimer.elapsedSeconds : 0;
      const spentSec = (Number(t.spentMinutes) || 0) * 60 + liveExtra;
      return sum + Math.min(99, Math.round((spentSec / targetSec) * 100));
    }, 0);
    const dailyPoints = dailyDoneToday * 100;
    return Math.round((nonDailyPoints + dailyPoints) / combinedTotal);
  }, [todayNonDailyTasks, dailyDoneToday, combinedTotal, activeTimer]);

  const renderTaskList = (list, emptyTitle, emptySubtitle, targetFilter) => {
    if (loading) {
      return (
        <div className="space-y-2.5" aria-label="Loading tasks">
          {[0, 1].map((n) => (
            <div key={n} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
              <div className="h-3.5 w-44 rounded dt-skeleton" />
              <div className="h-2 w-full rounded-full dt-skeleton" />
            </div>
          ))}
        </div>
      );
    }
    if (list.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-2.5">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-800">{emptyTitle}</p>
            <p className="text-xs text-slate-500">{emptySubtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => onOpenTasksTab(targetFilter)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Create in Tasks</span>
          </button>
        </div>
      );
    }
    return list.map((task) => {
      const running = activeTimer?.taskId === task._id;
      return (
        <TaskItem
          key={task._id}
          task={task}
          compact
          timeFormat={user?.preferences?.timeFormat || '12h'}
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
    });
  };

  const groups = [
    {
      id: 'timer',
      label: 'Timer',
      countText: String(todayActiveTimed.length),
      icon: Clock,
      open: timerOpen,
      toggle: () => setTimerOpen((o) => !o),
      content: (
        <div className="p-3 sm:p-4 space-y-2.5 bg-white">
          {renderTaskList(
            todayActiveTimed,
            todayTimedTasks.length === 0
              ? 'No timed focus blocks today'
              : 'All timed focus blocks finished',
            'Schedule a timed block to track live elapsed and remaining time.',
            'timed'
          )}
        </div>
      ),
    },
    {
      id: 'daily',
      label: 'Daily Routine',
      countText: `${dailyDoneToday}/${dailyTasks.length}`,
      icon: Repeat,
      open: dailyOpen,
      toggle: () => setDailyOpen((o) => !o),
      content: (
        <div className="bg-white">
          <DailyRoutineSection
            embedded
            dailyTasks={dailyTasks}
            onSetDateStatus={onSetDateStatus}
            onInspectHistory={onInspectHistory}
            onDelete={onDelete}
            onCreateInTasks={() => onOpenTasksTab('daily')}
          />
        </div>
      ),
    },
    {
      id: 'reminders',
      label: 'Reminders',
      countText: String(todayActiveReminders.length),
      icon: Bell,
      open: reminderOpen,
      toggle: () => setReminderOpen((o) => !o),
      content: (
        <div className="p-3 sm:p-4 space-y-2.5 bg-white">
          {renderTaskList(
            todayActiveReminders,
            'No scheduled reminders today',
            'Set up Push and Email alerts for recurring bills, standups, or deadlines.',
            'reminder'
          )}
        </div>
      ),
    },
    {
      id: 'simple',
      label: 'To-Do',
      countText: String(todayActiveSimple.length),
      icon: ListTodo,
      open: simpleOpen,
      toggle: () => setSimpleOpen((o) => !o),
      content: (
        <div className="p-3 sm:p-4 space-y-2.5 bg-white">
          {renderTaskList(
            todayActiveSimple,
            'No untimed items today',
            'Add quick single-action items without a countdown timer.',
            'task'
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start dt-reveal">
      {/* Left Primary Column (lg:col-span-7): Today's Unified Queue */}
      <div className="lg:col-span-7 min-w-0">
        <div className="rounded-2xl card-clean overflow-hidden">
          {/* Card Header */}
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
                <CalendarCheck2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-blue-600 leading-tight truncate">
                  {formatLongDate(todayISO)}
                </p>
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 leading-tight mt-0.5 truncate">
                  {user ? `Today's Queue — ${user.name.split(' ')[0]}` : "Today's Queue"}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenTasksTab('all')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer shrink-0 shadow-xs shadow-blue-600/20"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Task</span>
            </button>
          </div>

          {/* 4 Collapsible Groups (Clean chevron feedback, zero filler Show/Hide pills) */}
          <div className="divide-y divide-slate-200/80">
            {groups.map((grp) => {
              const Icon = grp.icon;
              return (
                <div key={grp.id}>
                  <button
                    type="button"
                    onClick={grp.toggle}
                    aria-expanded={grp.open}
                    className="w-full px-4 sm:px-5 py-3 sm:py-3.5 bg-slate-50/60 hover:bg-slate-100/70 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="font-display text-sm sm:text-[15px] font-bold text-slate-900 truncate">
                        {grp.label}
                      </span>
                      <span className="font-mono-code text-xs font-semibold text-slate-500 shrink-0">
                        {grp.countText}
                      </span>
                    </div>

                    <ChevronDown
                      className={`h-4 w-4 text-slate-500 transition-transform duration-200 shrink-0 ${grp.open ? 'rotate-180 text-blue-600' : ''
                        }`}
                    />
                  </button>

                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${grp.open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                  >
                    <div className="overflow-hidden">{grp.content}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Completion Summary */}
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-t border-slate-200/80 bg-slate-50/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">Completion Progress</span>

              <div className="flex flex-wrap items-center gap-3 font-medium">
                <span className="text-slate-600">
                  <strong className="font-mono-code text-slate-900">{combinedToDo}</strong> to do
                </span>
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('completed')}
                  className="text-emerald-700 hover:underline cursor-pointer"
                >
                  <strong className="font-mono-code">{combinedCompleted}</strong> completed
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTasksTab('failed')}
                  className="text-rose-700 hover:underline cursor-pointer"
                >
                  <strong className="font-mono-code">{combinedFailed}</strong> failed
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-500 ease-out"
                  style={{ width: `${todayProgressPct}%` }}
                />
              </div>
              <span className="font-mono-code text-xs font-bold text-blue-600 w-9 text-right">
                {todayProgressPct}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right Column (lg:col-span-5): Quotes & Poetry + DevTracker AI Companion */}
      <aside className="lg:col-span-5 space-y-5 sm:space-y-6 min-w-0">
        <QuotesPoetryWidget
          isAuthenticated={isAuthenticated}
          cacheQuotes={user?.preferences?.cacheDailyQuotes !== false}
        />
        <AiCoachWidget
          key={user?.id || 'locked'}
          user={user}
          onWorkspaceMutated={onWorkspaceMutated}
          onNavigate={onNavigate}
        />
      </aside>
    </section>
  );
}
