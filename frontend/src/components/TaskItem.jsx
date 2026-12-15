import { CheckCircle2, Circle, Clock, Play, Square, Trash2 } from 'lucide-react';

export function TaskItem({
  task,
  isRunning,
  onToggleComplete,
  onAddMinutes,
  onStartTimer,
  onStopTimer,
  onDelete,
}) {
  const pct = Math.min(
    100,
    task.targetMinutes > 0 ? Math.round((task.spentMinutes / task.targetMinutes) * 100) : 0
  );
  const lowTime = !task.completed && pct < 45;

  return (
    <div className="rounded-2xl card-clean p-4 sm:p-5 space-y-3 transition-colors hover:border-blue-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onToggleComplete(task)}
            className="mt-0.5 shrink-0 cursor-pointer"
            aria-label={`Mark ${task.title} as ${task.completed ? 'incomplete' : 'complete'}`}
          >
            {task.completed ? (
              <CheckCircle2 className="h-5 w-5 text-blue-600" />
            ) : (
              <Circle className="h-5 w-5 text-slate-400 hover:text-blue-600" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`text-sm sm:text-base font-semibold ${
                  task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                }`}
              >
                {task.title}
              </p>
              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                {task.category}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono-code text-slate-700">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                {task.spentMinutes}m / {task.targetMinutes}m ({pct}%)
              </span>
              {lowTime ? (
                <span className="text-rose-600 font-medium">
                  · Only {task.spentMinutes}m spent so far
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => (isRunning ? onStopTimer() : onStartTimer(task._id))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              isRunning
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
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
            onClick={() => onAddMinutes(task._id, 15)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-code text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            +15m
          </button>

          <button
            type="button"
            onClick={() => onDelete(task._id)}
            className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
            aria-label={`Delete ${task.title}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-blue-600 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
