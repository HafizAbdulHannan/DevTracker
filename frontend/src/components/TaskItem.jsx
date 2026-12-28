import { useEffect, useRef, useState } from 'react';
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
  compact = false,
  timeFormat = '12h',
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
  const [choiceOpen, setChoiceOpen] = useState(false);
  const choiceRef = useRef(null);

  useEffect(() => {
    if (!choiceOpen) return;
    const onOutside = (e) => {
      if (choiceRef.current && !choiceRef.current.contains(e.target)) {
        setChoiceOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setChoiceOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [choiceOpen]);

  const status = getTaskStatus(task);
  const isCompleted = status === 'completed';
  const isFailed = status === 'failed';
  const isActive = status === 'active';
  const isTimedTask = !task.taskType || task.taskType === 'timed';
  const isReminderTask = task.taskType === 'reminder';

  const targetMinutes = isTimedTask ? Math.max(1, Number(task.targetMinutes) || 30) : 0;
  const spentMinutes = Math.max(0, Number(task.spentMinutes) || 0);
  const liveExtraSeconds = isRunning ? Math.max(0, Number(elapsedSeconds) || 0) : 0;

  const targetSeconds = Math.max(1, targetMinutes * 60);
  const totalSpentSeconds = spentMinutes * 60 + liveExtraSeconds;
  const remainingSeconds = Math.max(0, targetSeconds - totalSpentSeconds);
  const livePct = isCompleted
    ? 100
    : isTimedTask
    ? Math.min(100, Math.round((totalSpentSeconds / targetSeconds) * 100))
    : 0;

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
      className={`rounded-xl transition-all ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      } ${
        isRunning
          ? 'bg-blue-50/30 border border-blue-500 ring-1 ring-blue-200'
          : isFailed
          ? 'bg-rose-50/20 border border-rose-200/80'
          : compact
          ? 'bg-white border border-slate-200/90 hover:border-blue-200'
          : 'card-interactive'
      }`}
    >
      {/* Top Row: Tightly aligned Title + Actions (minimal gap) */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div className="relative mt-0.5 shrink-0" ref={choiceRef}>
            <button
              type="button"
              onClick={() => {
                if (isActive && onMarkFailed) {
                  setChoiceOpen((o) => !o);
                } else {
                  onToggleComplete(task);
                }
              }}
              className="cursor-pointer block"
              title={
                isActive && onMarkFailed
                  ? 'Click to choose Tick (✓) or Cross (✕)'
                  : isCompleted
                  ? 'Move back to active'
                  : 'Mark task complete'
              }
              aria-label={`Mark ${task.title}`}
            >
              {isCompleted ? (
                <CheckCircle2 className="h-4.5 w-4.5 text-emerald-600 dt-check-pop" />
              ) : isFailed ? (
                <XCircle className="h-4.5 w-4.5 text-rose-500 hover:text-emerald-600 transition-colors dt-check-pop" />
              ) : (
                <Circle className="h-4.5 w-4.5 text-slate-300 hover:text-blue-600 transition-colors" />
              )}
            </button>

            {choiceOpen && isActive ? (
              <div
                className="dt-modal-in absolute left-0 top-6 z-30 flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                role="dialog"
                aria-label="Choose tick or cross"
              >
                <button
                  type="button"
                  onClick={() => {
                    setChoiceOpen(false);
                    onToggleComplete(task);
                  }}
                  title="Tick (Complete)"
                  aria-label="Tick complete"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-600 hover:text-white cursor-pointer transition-colors"
                >
                  <Check className="h-4 w-4 stroke-[2.8]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChoiceOpen(false);
                    onMarkFailed(task);
                  }}
                  title="Cross (Failed)"
                  aria-label="Cross failed"
                  className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-500 hover:text-white cursor-pointer transition-colors"
                >
                  <X className="h-4 w-4 stroke-[2.8]" />
                </button>
              </div>
            ) : null}
          </div>

          <div className="min-w-0 space-y-1 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p
                className={`font-semibold leading-snug break-words ${
                  compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
                } ${
                  isCompleted
                    ? 'line-through text-slate-500'
                    : isFailed
                    ? 'text-slate-600'
                    : 'text-slate-900'
                }`}
              >
                {task.title}
              </p>

              {isRunning ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                  <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                  Running
                </span>
              ) : isCompleted ? (
                <span className="text-[11px] font-semibold text-emerald-700">Completed</span>
              ) : isFailed ? (
                <span className="text-[11px] font-semibold text-rose-700">Failed</span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
              <span className="font-medium text-slate-700">{task.category}</span>
              <span className="inline-flex items-center gap-1">
                <span className={`h-1.5 w-1.5 rounded-full ${priorityStyle.dot}`} />
                {priorityStyle.label}
              </span>
              {isReminderTask ? <span>Reminder</span> : null}

              {isTimedTask ? (
                <>
                  <span className="inline-flex items-center gap-1 font-mono-code text-slate-700">
                    <Clock className="h-3 w-3 text-blue-600" />
                    {formatSpentDisplay()}
                  </span>

                  {isActive ? (
                    <span
                      className={`inline-flex items-center gap-1 font-mono-code font-semibold ${
                        isRunning ? 'text-blue-600' : 'text-slate-600'
                      }`}
                    >
                      <Hourglass className="h-3 w-3" />
                      {formatRemainingTime(remainingSeconds, isRunning)}
                    </span>
                  ) : null}
                </>
              ) : null}

              {task.scheduledDate && (!compact || !isTimedTask) ? (
                <span className="inline-flex items-center gap-1 text-slate-500">
                  <Calendar className="h-3 w-3 text-slate-500" />
                  <span>{formatShortDate(task.scheduledDate)}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* Tightly Packed Action Buttons (Reduced Gap) */}
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          {isActive ? (
            <>
              {isTimedTask ? (
                <>
                  <button
                    type="button"
                    onClick={() => (isRunning ? onStopTimer() : onStartTimer(task._id))}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                      isRunning
                        ? 'bg-blue-600 text-white hover:bg-blue-700'
                        : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                    }`}
                  >
                    {isRunning ? (
                      <>
                        <Square className="h-2.5 w-2.5 fill-current" /> Stop
                      </>
                    ) : (
                      <>
                        <Play className="h-2.5 w-2.5 fill-current" /> Start
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddMinutes(task._id, 15)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono-code text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    title="Log +15 minutes"
                  >
                    +15m
                  </button>
                </>
              ) : null}

              <button
                type="button"
                onClick={() => onToggleComplete(task)}
                className="inline-flex items-center gap-0.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer transition-colors"
                title="Complete task (moves to Tasks → Completed)"
              >
                <Check className="h-3 w-3" />
                <span>Done</span>
              </button>

              {onMarkFailed ? (
                <button
                  type="button"
                  onClick={() => onMarkFailed(task)}
                  className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer transition-colors"
                  title="Mark task failed (moves to Tasks → Failed)"
                >
                  <XCircle className="h-3 w-3" />
                  <span>Failed</span>
                </button>
              ) : null}
            </>
          ) : isFailed && onRestoreTask ? (
            <button
              type="button"
              onClick={() => onRestoreTask(task)}
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry Today</span>
            </button>
          ) : isCompleted && onRestoreTask ? (
            <button
              type="button"
              onClick={() => onRestoreTask(task)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-blue-200 hover:text-blue-600 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reopen</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onDelete(task._id)}
            className="rounded-lg p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
            aria-label={`Delete ${task.title}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Progress Bar with Percentage & Remaining Time (Timer Tasks Only) */}
      {isTimedTask ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span
              className={
                isRunning
                  ? 'font-mono-code font-semibold text-blue-700'
                  : isFailed
                  ? 'font-mono-code text-rose-600'
                  : isCompleted
                  ? 'font-mono-code text-emerald-700'
                  : 'font-mono-code text-slate-600'
              }
            >
              {livePct}%
            </span>
            <span className={isRunning ? 'font-mono-code font-semibold text-blue-600' : 'text-slate-500'}>
              {isCompleted
                ? 'Finished'
                : isFailed
                ? `Stopped at ${livePct}% (${spentMinutes}m)`
                : formatRemainingTime(remainingSeconds, isRunning)}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ease-out ${
                isCompleted ? 'bg-emerald-500' : isFailed ? 'bg-rose-400' : 'bg-blue-600'
              }`}
              style={{ width: `${livePct}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Advanced Reminder Schedule Strip */}
      {isActive ? (
        <div className="pt-1 border-t border-slate-100 text-[11px]">
          {editingReminder ? (
            <form onSubmit={saveReminder} className="space-y-2 pt-1">
              <ReminderControls
                value={draftReminder}
                onChange={setDraftReminder}
                scheduledDate={task.scheduledDate}
                compact
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 cursor-pointer"
                  >
                    <Check className="h-3 w-3" /> Save
                  </button>
                  {reminder.enabled ? (
                    <button
                      type="button"
                      onClick={clearReminder}
                      className="rounded-lg px-2 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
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
                  <X className="h-3 w-3" /> Cancel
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
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100"
                    title="Click to pause or resume reminder"
                  >
                    <Bell className="h-3 w-3" />
                    <span>{formatReminderLabel(reminder, task.scheduledDate, timeFormat)}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 bg-slate-50/80 px-2 py-0.5 font-medium text-slate-500 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer transition-colors"
                  >
                    <BellOff className="h-3 w-3" />
                    <span>Add reminder</span>
                  </button>
                )}

                {reminder.enabled ? (
                  <button
                    type="button"
                    onClick={openEditor}
                    className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600 font-medium cursor-pointer"
                  >
                    <SlidersHorizontal className="h-3 w-3" /> Edit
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
                  <Volume2 className="h-3 w-3" /> Chime
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
