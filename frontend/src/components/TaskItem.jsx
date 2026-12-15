import { useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Hourglass,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { playReminderChime } from '../utils/chime.js';
import {
  PRIORITY_STYLES,
  formatRemainingTime,
  formatReminderLabel,
  formatShortDate,
  getNormalizedReminder,
  getTaskStatus,
} from '../utils/reminders.js';
import { ReminderControls } from './ReminderControls.jsx';

export function TaskItem({
  task,
  isRunning,
  elapsedSeconds = 0,
  onToggleComplete,
  onMarkFailed,
  onRestoreTask,
  onAddMinutes,
  onUpdateReminder,
  onStartTimer,
  onStopTimer,
  onDelete,
}) {
  const reminder = getNormalizedReminder(task);
  const [editingReminder, setEditingReminder] = useState(false);
  const [draftReminder, setDraftReminder] = useState(reminder);

  const status = getTaskStatus(task);
  const isCompleted = status === 'completed';
  const isFailed = status === 'failed';
  const isActive = status === 'active';

  const targetMinutes = Math.max(1, Number(task.targetMinutes) || 30);
  const spentMinutes = Math.max(0, Number(task.spentMinutes) || 0);
  const liveExtraSeconds = isRunning ? Math.max(0, Number(elapsedSeconds) || 0) : 0;

  const targetSeconds = targetMinutes * 60;
  const totalSpentSeconds = spentMinutes * 60 + liveExtraSeconds;
  const remainingSeconds = Math.max(0, targetSeconds - totalSpentSeconds);
  const livePct = isCompleted
    ? 100
    : Math.min(100, Math.round((totalSpentSeconds / targetSeconds) * 100));

  const priorityStyle = PRIORITY_STYLES[task.priority] || PRIORITY_STYLES.medium;

  const formatSpentDisplay = () => {
    if (!isRunning || liveExtraSeconds === 0) {
      return `${spentMinutes}m / ${targetMinutes}m`;
    }
    const mins = Math.floor(totalSpentSeconds / 60);
    const secs = totalSpentSeconds % 60;
    return `${mins}m ${String(secs).padStart(2, '0')}s / ${targetMinutes}m`;
  };

  const openEditor = () => {
    setDraftReminder({
      ...reminder,
      enabled: reminder.enabled || true,
    });
    setEditingReminder(true);
  };

  const saveReminder = async (e) => {
    e.preventDefault();
    await onUpdateReminder(task._id, {
      reminder: draftReminder,
    });
    setEditingReminder(false);
  };

  const toggleReminder = async () => {
    await onUpdateReminder(task._id, {
      reminder: {
        ...reminder,
        enabled: !reminder.enabled,
      },
    });
  };

  const clearReminder = async () => {
    await onUpdateReminder(task._id, {
      reminder: {
        ...reminder,
        enabled: false,
      },
    });
    setEditingReminder(false);
  };

  return (
    <div
      className={`rounded-2xl p-4 sm:p-5 space-y-3.5 transition-all ${
        isRunning
          ? 'bg-white border-2 border-blue-500 shadow-md shadow-blue-600/10'
          : isFailed
          ? 'card-interactive border-rose-200/80 bg-rose-50/20'
          : 'card-interactive'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        {/* Left: Checkbox + Title + Status/Priority Badges */}
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onToggleComplete(task)}
            className="mt-0.5 shrink-0 cursor-pointer"
            title={isCompleted ? 'Move back to active' : 'Mark task complete'}
            aria-label={`Mark ${task.title} as ${isCompleted ? 'active' : 'complete'}`}
          >
            {isCompleted ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : isFailed ? (
              <XCircle className="h-5 w-5 text-rose-500 hover:text-emerald-600 transition-colors" />
            ) : (
              <Circle className="h-5 w-5 text-slate-300 hover:text-blue-600 transition-colors" />
            )}
          </button>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`text-sm sm:text-base font-semibold leading-snug ${
                  isCompleted
                    ? 'line-through text-slate-400'
                    : isFailed
                    ? 'text-slate-600'
                    : 'text-slate-900'
                }`}
              >
                {task.title}
              </p>

              {isRunning ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  In Progress
                </span>
              ) : null}

              {isCompleted ? (
                <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  Completed
                </span>
              ) : null}

              {isFailed ? (
                <span className="rounded-md bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                  Failed
                </span>
              ) : null}

              <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                {task.category}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${priorityStyle.badge}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${priorityStyle.dot}`} />
                {priorityStyle.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-mono-code text-slate-700">
                <Clock className="h-3.5 w-3.5 text-blue-600" />
                {formatSpentDisplay()}
              </span>

              {isActive ? (
                <span
                  className={`inline-flex items-center gap-1 font-mono-code font-semibold ${
                    isRunning ? 'text-blue-600' : 'text-slate-600'
                  }`}
                >
                  <Hourglass className="h-3.5 w-3.5" />
                  {formatRemainingTime(remainingSeconds, isRunning)}
                </span>
              ) : null}

              {task.scheduledDate ? (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>{formatShortDate(task.scheduledDate)}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {isActive ? (
            <>
              <button
                type="button"
                onClick={() => (isRunning ? onStopTimer() : onStartTimer(task._id))}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  isRunning
                    ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                    : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                }`}
              >
                {isRunning ? (
                  <>
                    <Square className="h-3 w-3 fill-current" /> Stop
                  </>
                ) : (
                  <>
                    <Play className="h-3 w-3 fill-current" /> Start
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onAddMinutes(task._id, 15)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono-code text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                title="Log +15 minutes"
              >
                +15m
              </button>

              <button
                type="button"
                onClick={() => onToggleComplete(task)}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer transition-colors"
                title="Complete task (moves to Tasks → Completed)"
              >
                <Check className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Done</span>
              </button>

              {onMarkFailed ? (
                <button
                  type="button"
                  onClick={() => onMarkFailed(task)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer transition-colors"
                  title="Mark task failed (moves to Tasks → Failed)"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Failed</span>
                </button>
              ) : null}
            </>
          ) : isFailed && onRestoreTask ? (
            <button
              type="button"
              onClick={() => onRestoreTask(task)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer transition-colors"
              title="Move back to Today's Dashboard to retry"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Today</span>
            </button>
          ) : isCompleted && onRestoreTask ? (
            <button
              type="button"
              onClick={() => onRestoreTask(task)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-200 hover:text-blue-600 cursor-pointer transition-colors"
              title="Reopen task back to Active"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reopen</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onDelete(task._id)}
            className="rounded-xl p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
            aria-label={`Delete ${task.title}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Progress Bar with Percentage & Remaining Time */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-mono-code">
          <span
            className={
              isRunning
                ? 'font-semibold text-blue-700'
                : isFailed
                ? 'text-rose-600'
                : isCompleted
                ? 'text-emerald-700'
                : 'text-slate-500'
            }
          >
            Progress: {livePct}%
          </span>
          <span className={isRunning ? 'font-semibold text-blue-600' : 'text-slate-400'}>
            {isCompleted
              ? 'Finished'
              : isFailed
              ? `Stopped at ${livePct}% (${spentMinutes}m logged)`
              : formatRemainingTime(remainingSeconds, isRunning)}
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              isCompleted ? 'bg-emerald-500' : isFailed ? 'bg-rose-400' : 'bg-blue-600'
            }`}
            style={{ width: `${livePct}%` }}
          />
        </div>
      </div>

      {/* Advanced Reminder Schedule Bar / Inline Editor */}
      {isActive ? (
        <div className="pt-1 border-t border-slate-100 text-xs">
          {editingReminder ? (
            <form onSubmit={saveReminder} className="space-y-2.5 pt-1">
              <ReminderControls
                value={draftReminder}
                onChange={setDraftReminder}
                scheduledDate={task.scheduledDate}
                compact
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" /> Save Schedule
                  </button>
                  {reminder.enabled ? (
                    <button
                      type="button"
                      onClick={clearReminder}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      Turn Off
                    </button>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setEditingReminder(false)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" /> Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {reminder.enabled ? (
                  <button
                    type="button"
                    onClick={toggleReminder}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-medium cursor-pointer transition-colors bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                    title="Click to pause or resume reminder"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>{formatReminderLabel(reminder, task.scheduledDate)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-slate-50/80 px-2.5 py-1 font-medium text-slate-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer transition-colors"
                  >
                    <BellOff className="h-3.5 w-3.5" />
                    <span>Add reminder (daily, 2h, weekly, Mon → Mon)</span>
                  </button>
                )}

                {reminder.enabled ? (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 font-medium cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3 w-3" /> Edit schedule
                  </button>
                ) : null}
              </div>

              {reminder.enabled ? (
                <button
                  type="button"
                  onClick={playReminderChime}
                  className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 font-medium cursor-pointer"
                  title="Preview reminder sound"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Test chime
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
