import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import { PriorityLevel, TaskCategory } from '../types';
import { formatMinutesHuman } from '../utils/consistency';

const CATEGORIES: TaskCategory[] = [
  'Coding',
  'DSA & Prep',
  'System Design',
  'Learning',
  'Health',
  'Deep Work',
  'Personal',
];

export function RoutinesPage() {
  const {
    workspace,
    metrics,
    activeTimer,
    addTask,
    toggleTaskComplete,
    logTaskMinutes,
    deleteTask,
    startTaskTimer,
    stopTaskTimer,
  } = useTracker();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('Coding');
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [targetMinutes, setTargetMinutes] = useState(45);
  const [scheduledSlot, setScheduledSlot] = useState('10:00');
  const [isRoutine, setIsRoutine] = useState(true);
  const [notes, setNotes] = useState('');
  const [filter, setFilter] = useState<'all' | 'routine' | 'under-invested' | 'pending' | 'done'>(
    'all'
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addTask({
      title: title.trim(),
      category,
      priority,
      targetMinutes: Math.max(5, Number(targetMinutes) || 30),
      isRoutine,
      scheduledSlot,
      notes: notes.trim() || undefined,
    });
    setTitle('');
    setNotes('');
  };

  const underIds = useMemo(
    () => new Set(metrics.underInvestedTasks.map((t) => t.id)),
    [metrics.underInvestedTasks]
  );

  const visibleTasks = useMemo(() => {
    return workspace.tasks.filter((t) => {
      if (filter === 'routine') return t.isRoutine;
      if (filter === 'under-invested') return underIds.has(t.id);
      if (filter === 'pending') return !t.completed;
      if (filter === 'done') return t.completed;
      return true;
    });
  }, [workspace.tasks, filter, underIds]);

  const activeTaskObj = activeTimer
    ? workspace.tasks.find((t) => t.id === activeTimer.taskId)
    : null;

  const formatHMS = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            Daily Routine &amp; Time Tracker
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Log honest minutes per task and see clearly where your planned focus is falling short.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-xl card-clean px-4 py-2.5">
            <span className="text-ink-muted">Today:</span>{' '}
            <strong className="font-mono-code text-ink">
              {formatMinutesHuman(metrics.totalMinutesSpent)} /{' '}
              {formatMinutesHuman(metrics.totalMinutesTarget)}
            </strong>
          </div>
          <div className="rounded-xl card-clean px-4 py-2.5">
            <span className="text-ink-muted">Time honesty:</span>{' '}
            <strong className="font-mono-code text-brand">{metrics.timeHonestyRate}%</strong>
          </div>
        </div>
      </div>

      {/* Live Stopwatch Bar */}
      {activeTimer && activeTaskObj ? (
        <div className="rounded-2xl border border-brand bg-brand-soft p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-brand">Focus timer running</p>
            <p className="font-display text-lg font-bold text-ink mt-0.5">{activeTaskObj.title}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-code text-2xl font-bold text-brand">
              {formatHMS(activeTimer.elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={stopTaskTimer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              <Square className="h-3.5 w-3.5 fill-current" /> Stop &amp; Save
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Add Task Form */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-4 rounded-2xl card-clean p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
            <Plus className="h-4 w-4 text-brand" /> Add Task or Routine
          </h2>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Solve 2 Graph problems"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TaskCategory)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Target mins</label>
              <input
                type="number"
                min={5}
                max={480}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm font-mono-code text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Time slot</label>
              <input
                type="time"
                value={scheduledSlot}
                onChange={(e) => setScheduledSlot(e.target.value)}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-sm font-mono-code text-ink"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={isRoutine}
              onChange={(e) => setIsRoutine(e.target.checked)}
              className="accent-blue-600"
            />
            Daily recurring routine
          </label>

          <button
            type="submit"
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Add task
          </button>
        </form>

        {/* Task List */}
        <div className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${workspace.tasks.length})` },
                { id: 'under-invested', label: `Low Time (${metrics.underInvestedTasks.length})` },
                { id: 'routine', label: 'Daily Routines' },
                { id: 'pending', label: 'Pending' },
                { id: 'done', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-surface border-subtle text-ink-secondary hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {visibleTasks.length === 0 ? (
              <div className="rounded-2xl card-clean p-10 text-center text-sm text-ink-muted">
                No tasks match this filter.
              </div>
            ) : (
              visibleTasks.map((task) => {
                const isUnder = underIds.has(task.id);
                const isRunning = activeTimer?.taskId === task.id;
                const pct = Math.min(
                  100,
                  task.targetMinutes > 0
                    ? Math.round((task.spentMinutes / task.targetMinutes) * 100)
                    : 0
                );

                return (
                  <div key={task.id} className="rounded-2xl card-clean p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTaskComplete(task.id)}
                          className="mt-0.5 cursor-pointer shrink-0"
                          aria-label={`Toggle ${task.title}`}
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-5 w-5 text-blue-600" />
                          ) : (
                            <Circle className="h-5 w-5 text-ink-muted hover:text-brand" />
                          )}
                        </button>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={`font-display text-base font-bold ${
                                task.completed ? 'line-through text-ink-muted' : 'text-ink'
                              }`}
                            >
                              {task.title}
                            </h3>
                            <span className="rounded-md bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                              {task.category}
                            </span>
                          </div>
                          {task.notes ? (
                            <p className="text-xs text-ink-muted">{task.notes}</p>
                          ) : null}
                          {isUnder ? (
                            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                              <AlertCircle className="h-3.5 w-3.5" />
                              Only {task.spentMinutes} min spent out of {task.targetMinutes} min target
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => (isRunning ? stopTaskTimer() : startTaskTimer(task.id))}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                            isRunning
                              ? 'bg-blue-600 text-white'
                              : 'bg-brand-soft text-brand hover:opacity-90'
                          }`}
                        >
                          {isRunning ? (
                            <>
                              <Square className="h-3 w-3 fill-current" /> Stop
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3 fill-current" /> Timer
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => logTaskMinutes(task.id, 15)}
                          className="rounded-lg border border-subtle bg-surface-raised px-2.5 py-1.5 font-mono-code text-xs font-medium text-ink hover:border-strong cursor-pointer"
                        >
                          +15m
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTask(task.id)}
                          className="rounded-lg p-1.5 text-ink-muted hover:text-rose-600 cursor-pointer"
                          aria-label={`Delete ${task.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1.5 font-mono-code text-ink-secondary">
                          <Clock className="h-3.5 w-3.5 text-brand" />
                          {task.spentMinutes}m / {task.targetMinutes}m ({pct}%)
                        </span>
                        <span className="font-mono-code">{task.streakDays}d streak</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
