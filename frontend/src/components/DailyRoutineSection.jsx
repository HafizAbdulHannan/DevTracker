import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Flame,
  History,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  DAY_SHORT,
  formatLocalDateISO,
  getTaskCreatedISO,
  parseLocalDateISO,
} from '../utils/reminders.js';

/**
 * Generates exactly 6 day columns:
 * - 3 days before today (-3, -2, -1)
 * - Today (0)
 * - 2 days after today (+1, +2)
 */
function buildSixDayColumns() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayISO = formatLocalDateISO(today);

  const days = [];
  for (let offset = -3; offset <= 2; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const iso = formatLocalDateISO(d);
    days.push({
      iso,
      offset,
      dayNum: d.getDate(),
      monthShort: d.toLocaleDateString('en-US', { month: 'short' }),
      weekdayShort: DAY_SHORT[d.getDay()],
      isToday: iso === todayISO,
      isPast: offset < 0,
      isFuture: offset > 0,
    });
  }
  return days;
}

function computeCurrentDailyStreak(task, todayISO) {
  const set = new Set(task.completedDates || []);
  const today = parseLocalDateISO(todayISO);
  let streak = 0;

  for (let i = 0; i < 365; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const iso = formatLocalDateISO(d);
    if (set.has(iso)) {
      streak += 1;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function DailyRoutineSection({
  dailyTasks,
  onSetDateStatus,
  onInspectHistory,
  onDelete,
  onCreateInTasks,
  embedded = false,
}) {
  const todayISO = formatLocalDateISO();
  const days = useMemo(() => buildSixDayColumns(), []);
  const popoverRef = useRef(null);

  // Floating 2-option (Tick / Cross) popover anchored to clicked checkbox
  const [picker, setPicker] = useState(null);

  useEffect(() => {
    if (!picker) return;
    const closeOnOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setPicker(null);
      }
    };
    const closeOnEsc = (e) => {
      if (e.key === 'Escape') setPicker(null);
    };
    const closeOnScroll = () => setPicker(null);

    document.addEventListener('mousedown', closeOnOutside);
    window.addEventListener('keydown', closeOnEsc);
    window.addEventListener('scroll', closeOnScroll, true);
    return () => {
      document.removeEventListener('mousedown', closeOnOutside);
      window.removeEventListener('keydown', closeOnEsc);
      window.removeEventListener('scroll', closeOnScroll, true);
    };
  }, [picker]);

  const doneTodayCount = useMemo(
    () => dailyTasks.filter((t) => (t.completedDates || []).includes(todayISO)).length,
    [dailyTasks, todayISO]
  );

  const openCellPicker = (e, taskId, iso, currentState) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedWidth = currentState !== 'none' ? 128 : 92;
    const clampedLeft = Math.max(
      12,
      Math.min(
        window.innerWidth - estimatedWidth - 12,
        rect.left + rect.width / 2 - estimatedWidth / 2
      )
    );
    const placeBelow = rect.top < 72;
    const top = placeBelow ? rect.bottom + 8 : rect.top - 48;

    setPicker((prev) =>
      prev && prev.taskId === taskId && prev.date === iso
        ? null
        : { taskId, date: iso, currentState, top, left: clampedLeft }
    );
  };

  const chooseCellState = async (state) => {
    if (!picker) return;
    const { taskId, date } = picker;
    setPicker(null);
    await onSetDateStatus(taskId, date, state);
  };

  const tableContent = (
    <>
      {dailyTasks.length === 0 ? (
        embedded ? (
          <div className="p-3 sm:p-4 bg-white">
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-5 text-center space-y-2.5">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-800">No daily tasks yet</p>
                <p className="text-xs text-slate-500">
                  Create a Daily Routine Task to track streaks in this 6-day grid.
                </p>
              </div>
              {onCreateInTasks ? (
                <button
                  type="button"
                  onClick={onCreateInTasks}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create in Tasks</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center space-y-1">
            <p className="text-xs font-semibold text-slate-700">No daily tasks yet</p>
            <p className="text-[11px] text-slate-500">
              Create a Daily Routine Task from the Tasks tab to track it here.
            </p>
          </div>
        )
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[430px] border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90">
                <th
                  scope="col"
                  className="sticky left-0 z-10 bg-slate-50 px-3 sm:px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-r border-slate-100"
                >
                  Task Name
                </th>
                {days.map((day) => (
                  <th
                    key={day.iso}
                    scope="col"
                    className={`px-1 py-2 text-center w-[48px] whitespace-nowrap ${
                      day.isToday
                        ? 'bg-blue-50 text-blue-700 border-b-2 border-blue-600'
                        : day.isPast
                        ? 'text-slate-400'
                        : 'text-slate-500'
                    }`}
                  >
                    <span className="block text-[9px] font-semibold uppercase leading-none">
                      {day.isToday ? 'Today' : day.weekdayShort}
                    </span>
                    <span
                      className={`mt-1 block font-mono-code text-[11px] font-bold leading-none ${
                        day.isToday ? 'text-blue-700' : 'text-slate-700'
                      }`}
                    >
                      {day.dayNum}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {dailyTasks.map((task) => {
                const completedSet = new Set(task.completedDates || []);
                const failedSet = new Set(task.failedDates || []);
                const streak = computeCurrentDailyStreak(task, todayISO);
                const createdISO = getTaskCreatedISO(task);

                return (
                  <tr key={task._id} className="group hover:bg-slate-50/60 transition-colors">
                    {/* Left Column: Task Name (Click for Full History) */}
                    <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50 px-3 sm:px-3.5 py-2.5 align-middle border-r border-slate-100">
                      <div className="flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectHistory(task)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                          title={`Click to view full history since ${createdISO}`}
                        >
                          <p className="text-xs font-semibold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                            {task.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span>{task.category}</span>
                            {streak > 0 ? (
                              <span className="inline-flex items-center gap-0.5 font-mono-code font-semibold text-blue-600">
                                <Flame className="h-3 w-3" /> {streak}d
                              </span>
                            ) : null}
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onInspectHistory(task)}
                            className="rounded-md p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-600 cursor-pointer transition-colors"
                            title="View full history since task created"
                            aria-label={`View history for ${task.title}`}
                          >
                            <History className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(task._id)}
                            className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer transition-colors"
                            title="Delete task"
                            aria-label={`Delete ${task.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </td>

                    {/* 6 Day Columns: 3 Before + Today + 2 After */}
                    {days.map((day) => {
                      const isTicked = completedSet.has(day.iso);
                      const isCrossed = !isTicked && failedSet.has(day.iso);
                      const currentState = isTicked
                        ? 'completed'
                        : isCrossed
                        ? 'failed'
                        : 'none';
                      const isPickerOpen =
                        picker?.taskId === task._id && picker?.date === day.iso;

                      return (
                        <td
                          key={day.iso}
                          className={`px-1 py-2 text-center align-middle ${
                            day.isToday ? 'bg-blue-50/40' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => openCellPicker(e, task._id, day.iso, currentState)}
                            aria-label={`${task.title} on ${day.iso} — ${
                              isTicked ? 'Ticked' : isCrossed ? 'Crossed' : 'Unmarked'
                            }`}
                            title={`${day.weekdayShort} ${day.dayNum}: Click for Tick (✓) or Cross (✕)`}
                            className={`mx-auto flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-all ${
                              isPickerOpen ? 'ring-2 ring-blue-500 ring-offset-1 scale-105' : ''
                            } ${
                              isTicked
                                ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                                : isCrossed
                                ? 'border-rose-500 bg-rose-500 text-white hover:bg-rose-600'
                                : day.isToday
                                ? 'border-blue-400 bg-white text-transparent hover:border-blue-600'
                                : day.isFuture
                                ? 'border-dashed border-slate-300 bg-white text-transparent hover:border-blue-400'
                                : 'border-slate-300 bg-slate-50/70 text-transparent hover:border-blue-400'
                            }`}
                          >
                            {isTicked ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.8]" />
                            ) : isCrossed ? (
                              <X className="h-3.5 w-3.5 stroke-[2.8]" />
                            ) : null}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Floating 2-Option Checkbox Popover: Tick (✓) & Cross (✕) */}
      {picker ? (
        <div
          ref={popoverRef}
          style={{ top: `${picker.top}px`, left: `${picker.left}px` }}
          className="fixed z-50 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
          role="dialog"
          aria-label="Choose tick or cross"
        >
          <button
            type="button"
            onClick={() => chooseCellState('completed')}
            title="Tick (Mark Done)"
            aria-label="Tick checkbox"
            className={`flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors ${
              picker.currentState === 'completed'
                ? 'bg-blue-600 text-white ring-2 ring-blue-300'
                : 'bg-blue-50 text-blue-600 border border-blue-200 hover:bg-blue-600 hover:text-white'
            }`}
          >
            <Check className="h-4 w-4 stroke-[2.8]" />
          </button>

          <button
            type="button"
            onClick={() => chooseCellState('failed')}
            title="Cross (Mark Not Done)"
            aria-label="Cross checkbox"
            className={`flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors ${
              picker.currentState === 'failed'
                ? 'bg-rose-500 text-white ring-2 ring-rose-300'
                : 'bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-500 hover:text-white'
            }`}
          >
            <X className="h-4 w-4 stroke-[2.8]" />
          </button>

          {picker.currentState !== 'none' ? (
            <button
              type="button"
              onClick={() => chooseCellState('none')}
              title="Clear mark"
              aria-label="Clear checkbox"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-200 hover:text-slate-700 cursor-pointer transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );

  if (embedded) {
    return <div>{tableContent}</div>;
  }

  return (
    <section className="w-full max-w-3xl rounded-2xl card-clean overflow-hidden">
      <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <Repeat className="h-4 w-4" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-slate-900">
                Daily Routine
              </h2>
              <span className="font-mono-code text-xs font-semibold text-blue-600">
                {doneTodayCount}/{dailyTasks.length} today
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              3 days before · Today · 2 days after · Click task name for full history
            </p>
          </div>
        </div>
      </div>

      {tableContent}
    </section>
  );
}
