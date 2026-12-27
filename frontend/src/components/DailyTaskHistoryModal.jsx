import { useEffect, useMemo } from 'react';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Flame,
  History,
  X,
  XCircle,
} from 'lucide-react';
import {
  DAY_SHORT,
  formatLocalDateISO,
  formatLongDate,
  getTaskCreatedISO,
  parseLocalDateISO,
} from '../utils/reminders.js';

export function DailyTaskHistoryModal({ task, onClose, onSetDateStatus }) {
  useEffect(() => {
    if (!task) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onClose]);

  const history = useMemo(() => {
    if (!task) return null;

    const todayISO = formatLocalDateISO();
    const createdISO = getTaskCreatedISO(task);
    const startDate = parseLocalDateISO(createdISO);
    const endDate = parseLocalDateISO(todayISO);
    const completedSet = new Set(task.completedDates || []);
    const failedSet = new Set(task.failedDates || []);

    const allDays = [];
    const cursor = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
    const limit = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate());

    let guard = 0;
    while (cursor <= limit && guard < 730) {
      const iso = formatLocalDateISO(cursor);
      const done = completedSet.has(iso);
      const crossed = !done && failedSet.has(iso);
      const isToday = iso === todayISO;
      const isCreatedDay = iso === createdISO;
      allDays.push({
        iso,
        dayNum: cursor.getDate(),
        monthShort: cursor.toLocaleDateString('en-US', { month: 'short' }),
        monthYear: cursor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        weekday: DAY_SHORT[cursor.getDay()],
        longLabel: formatLongDate(iso),
        done,
        crossed,
        isToday,
        isCreatedDay,
        missed: !done && (!isToday || crossed),
      });
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }

    const totalDays = allDays.length;
    const completedDays = allDays.filter((d) => d.done).length;
    const crossedDays = allDays.filter((d) => d.crossed).length;
    const missedDays = allDays.filter((d) => d.missed).length;
    const completionRate = totalDays > 0 ? Math.round((completedDays / totalDays) * 100) : 0;

    let bestStreak = 0;
    let running = 0;
    for (const day of allDays) {
      if (day.done) {
        running += 1;
        bestStreak = Math.max(bestStreak, running);
      } else if (!day.isToday || day.crossed) {
        running = 0;
      }
    }

    let currentStreak = 0;
    for (let i = allDays.length - 1; i >= 0; i--) {
      if (allDays[i].done) {
        currentStreak += 1;
      } else if (allDays[i].isToday && !allDays[i].crossed) {
        continue;
      } else {
        break;
      }
    }

    const monthGroups = [];
    for (const day of allDays) {
      let group = monthGroups.find((g) => g.label === day.monthYear);
      if (!group) {
        group = { label: day.monthYear, days: [] };
        monthGroups.push(group);
      }
      group.days.push(day);
    }

    const futureTicked = (task.completedDates || []).filter((iso) => iso > todayISO).sort();
    const futureCrossed = (task.failedDates || []).filter((iso) => iso > todayISO).sort();

    return {
      createdISO,
      todayISO,
      allDays,
      reverseDays: allDays.slice().reverse(),
      monthGroups,
      totalDays,
      completedDays,
      crossedDays,
      missedDays,
      completionRate,
      currentStreak,
      bestStreak,
      futureTicked,
      futureCrossed,
    };
  }, [task]);

  if (!task || !history) return null;

  return (
    <div
      className="dt-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-history-title"
    >
      <div className="dt-modal-in w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b border-slate-100 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shrink-0 shadow-xs">
              <History className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="daily-history-title"
                  className="font-display text-lg font-bold text-slate-900 truncate"
                >
                  {task.title}
                </h2>
                <span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                  {task.category}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  Created on{' '}
                  <strong className="text-slate-700">{formatLongDate(history.createdISO)}</strong> ·{' '}
                  {history.totalDays} {history.totalDays === 1 ? 'day' : 'days'} tracked
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close history modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {/* Lifetime KPI Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3">
              <p className="text-[11px] font-medium text-blue-800">Completion Rate</p>
              <p className="mt-1 font-mono-code text-xl font-bold text-blue-700">
                {history.completionRate}%
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3">
              <p className="text-[11px] font-medium text-emerald-800">Ticked Days</p>
              <p className="mt-1 font-mono-code text-xl font-bold text-emerald-700">
                {history.completedDays}
                <span className="text-xs font-medium text-emerald-600/70">/{history.totalDays}</span>
              </p>
            </div>

            <div className="rounded-xl border border-rose-200/80 bg-rose-50/50 p-3">
              <p className="text-[11px] font-medium text-rose-800">Crossed / Missed</p>
              <p className="mt-1 font-mono-code text-xl font-bold text-rose-700">
                {history.missedDays}
                {history.crossedDays > 0 ? (
                  <span className="block text-[10px] font-normal text-rose-600">
                    {history.crossedDays} crossed (✕)
                  </span>
                ) : null}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
              <p className="text-[11px] font-medium text-slate-600 flex items-center gap-1">
                <Flame className="h-3 w-3 text-blue-600" /> Streaks
              </p>
              <p className="mt-1 font-mono-code text-sm font-bold text-slate-900">
                {history.currentStreak}d active
                <span className="block text-[10px] font-normal text-slate-500">
                  Best: {history.bestStreak}d
                </span>
              </p>
            </div>
          </div>

          {/* Visual Day Grid Since Creation */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Full Visual Timeline Since Creation
              </h3>
              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" /> Ticked (✓)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Crossed (✕)
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-slate-100 border border-slate-300" /> Unmarked
                </span>
              </div>
            </div>

            <div className="space-y-3">
              {history.monthGroups.map((group) => (
                <div
                  key={group.label}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
                >
                  <p className="text-xs font-semibold text-slate-700">{group.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.days.map((day) => (
                      <button
                        key={day.iso}
                        type="button"
                        onClick={() =>
                          onSetDateStatus(
                            task._id,
                            day.iso,
                            day.done ? 'failed' : day.crossed ? 'none' : 'completed'
                          )
                        }
                        title={`${day.longLabel} — ${
                          day.done ? 'Ticked (✓)' : day.crossed ? 'Crossed (✕)' : 'Unmarked'
                        } (click to cycle)`}
                        className={`h-9 w-9 rounded-lg border flex flex-col items-center justify-center cursor-pointer transition-all ${
                          day.done
                            ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
                            : day.crossed
                            ? 'border-rose-500 bg-rose-500 text-white hover:bg-rose-600'
                            : day.isToday
                            ? 'border-blue-500 bg-white text-blue-700 ring-1 ring-blue-300 hover:bg-blue-50'
                            : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                        }`}
                      >
                        <span className="font-mono-code text-[11px] font-bold leading-none">
                          {day.dayNum}
                        </span>
                        <span className="text-[8px] uppercase opacity-80 leading-none mt-0.5">
                          {day.weekday.slice(0, 2)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Complete Chronological Day-by-Day Log with Quick ✓ / ✕ Buttons */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Day-by-Day History Log ({history.totalDays} days)
            </h3>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden bg-white">
              {history.reverseDays.map((day) => (
                <div
                  key={day.iso}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Quick Tick / Cross toggle pair */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onSetDateStatus(task._id, day.iso, day.done ? 'none' : 'completed')
                        }
                        title="Tick (✓)"
                        className={`flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors ${
                          day.done
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-blue-400 hover:text-blue-600'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[2.6]" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSetDateStatus(task._id, day.iso, day.crossed ? 'none' : 'failed')
                        }
                        title="Cross (✕)"
                        className={`flex h-6 w-6 items-center justify-center rounded-md border cursor-pointer transition-colors ${
                          day.crossed
                            ? 'border-rose-500 bg-rose-500 text-white'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-rose-400 hover:text-rose-600'
                        }`}
                      >
                        <X className="h-3.5 w-3.5 stroke-[2.6]" />
                      </button>
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {day.longLabel}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono-code">
                        <span>{day.iso}</span>
                        {day.isToday ? (
                          <span className="rounded bg-blue-50 px-1.5 text-blue-700 font-sans font-semibold">
                            Today
                          </span>
                        ) : null}
                        {day.isCreatedDay ? (
                          <span className="rounded bg-slate-100 px-1.5 text-slate-600 font-sans font-semibold">
                            Task Created
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                      day.done
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : day.crossed
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : day.isToday
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                    }`}
                  >
                    {day.done ? (
                      <>
                        <CheckCircle2 className="h-3 w-3" /> Ticked
                      </>
                    ) : day.crossed ? (
                      <>
                        <XCircle className="h-3 w-3" /> Crossed
                      </>
                    ) : day.isToday ? (
                      'Pending Today'
                    ) : (
                      'Missed'
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {history.futureTicked.length > 0 || history.futureCrossed.length > 0 ? (
            <div className="rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-3 text-xs text-blue-900 space-y-1">
              {history.futureTicked.length > 0 ? (
                <p>
                  <strong>Upcoming dates ticked (✓):</strong> {history.futureTicked.join(', ')}
                </p>
              ) : null}
              {history.futureCrossed.length > 0 ? (
                <p>
                  <strong>Upcoming dates crossed (✕):</strong> {history.futureCrossed.join(', ')}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
