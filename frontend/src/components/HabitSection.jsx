import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Loader2,
  Plus,
  RotateCcw,
  ShieldBan,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DAY_SHORT, formatLocalDateISO } from '../utils/reminders.js';

function getLast7Days() {
  const list = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    list.push({
      iso: formatLocalDateISO(d),
      label: DAY_SHORT[d.getDay()].slice(0, 2),
      isToday: i === 0,
    });
  }
  return list;
}

export function HabitSection({
  mode,
  onChangeMode,
  habits,
  loading = false,
  submitting,
  onAddHabit,
  onToggleCheckin,
  onLogSlip,
  onDeleteHabit,
}) {
  const isAdopt = mode === 'adopt';
  const today = formatLocalDateISO();
  const last7 = useMemo(() => getLast7Days(), []);

  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState('');
  const [replacement, setReplacement] = useState('');
  const [targetDays, setTargetDays] = useState(21);

  const adoptCount = useMemo(() => habits.filter((h) => h.mode === 'adopt').length, [habits]);
  const loseCount = useMemo(() => habits.filter((h) => h.mode === 'lose').length, [habits]);
  const filtered = habits.filter((h) => h.mode === mode);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onAddHabit({
      name: name.trim(),
      mode,
      trigger: trigger.trim(),
      replacement: isAdopt ? '' : replacement.trim(),
      targetDays: Number(targetDays) || 21,
    });
    setName('');
    setTrigger('');
    setReplacement('');
  };

  return (
    <section className="space-y-6 sm:space-y-8 dt-reveal">
      {/* Unified Habits Mode Switcher: Adopt | Lose */}
      {typeof onChangeMode === 'function' ? (
        <div
          role="tablist"
          aria-label="Habit mode"
          className="grid grid-cols-2 gap-1.5 sm:gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs w-full sm:max-w-md"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isAdopt}
            onClick={() => onChangeMode('adopt')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl py-2 sm:py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              isAdopt
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>Adopt Habit</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] leading-none ${
                isAdopt ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {adoptCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={!isAdopt}
            onClick={() => onChangeMode('lose')}
            className={`inline-flex items-center justify-center gap-2 rounded-xl py-2 sm:py-2.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold cursor-pointer transition-all ${
              !isAdopt
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <ShieldBan className="h-4 w-4 shrink-0" />
            <span>Lose Habit</span>
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono-code text-[10px] leading-none ${
                !isAdopt ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {loseCount}
            </span>
          </button>
        </div>
      ) : null}

      {/* Clean Add Habit Form (No duplicate heading repeating the page title) */}
      <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isAdopt
                ? 'e.g. Solve 1 DSA problem every morning'
                : 'e.g. No reels during study hours'
            }
            className="sm:col-span-6 rounded-xl input-clean px-4 py-2.5 text-sm"
          />

          <input
            type="text"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder={isAdopt ? 'Cue (optional)' : 'Trigger (what sparks the urge?)'}
            className="sm:col-span-4 rounded-xl input-clean px-4 py-2.5 text-sm"
          />

          <select
            value={targetDays}
            onChange={(e) => setTargetDays(e.target.value)}
            aria-label="Target streak days"
            className="sm:col-span-2 rounded-xl input-clean px-3 py-2.5 text-xs font-mono-code text-slate-800"
          >
            <option value={21}>21 days</option>
            <option value={30}>30 days</option>
            <option value={66}>66 days</option>
            <option value={100}>100 days</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {!isAdopt ? (
            <input
              type="text"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Replacement action (e.g. Drink water and walk 2 minutes)"
              className="flex-1 rounded-xl input-clean px-4 py-2.5 text-sm"
            />
          ) : (
            <p className="flex-1 text-xs text-slate-500">
              Click any of the last 7 day squares below to toggle historical check-ins.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{submitting ? 'Saving...' : isAdopt ? 'Add Habit' : 'Start Quitting'}</span>
          </button>
        </div>
      </form>

      {/* Habit List with Loading Skeletons */}
      {loading ? (
        <div className="space-y-4" aria-label="Loading habits">
          {[0, 1].map((n) => (
            <div key={n} className="rounded-2xl card-clean p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div className="h-5 w-48 rounded dt-skeleton" />
                <div className="h-9 w-28 rounded-xl dt-skeleton" />
              </div>
              <div className="h-2 w-full rounded-full dt-skeleton" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl card-clean p-12 text-center space-y-1.5">
          <p className="text-sm font-semibold text-slate-800">
            {isAdopt ? 'No positive habits yet' : 'No quit goals yet'}
          </p>
          <p className="text-xs text-slate-500">
            {isAdopt
              ? 'Add your first habit above to start building a streak.'
              : 'Add a habit above to log clean days and track slip-free ratios.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((habit) => {
            const completedDates = habit.completedDates || [];
            const slipDates = habit.slipDates || [];
            const checkedToday =
              completedDates.includes(today) || habit.lastCheckedDate === today;
            const pct = Math.min(
              100,
              habit.targetDays > 0 ? Math.round((habit.streakDays / habit.targetDays) * 100) : 0
            );

            return (
              <div
                key={habit._id}
                className="rounded-2xl card-interactive p-4 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900">
                        {habit.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 font-mono-code text-xs font-semibold text-blue-600">
                        <Flame className="h-3.5 w-3.5" />
                        {habit.streakDays}d {isAdopt ? 'streak' : 'clean'}
                      </span>
                    </div>

                    {habit.trigger ? (
                      <p className="text-xs text-slate-500">
                        <strong className="font-semibold text-slate-700">
                          {isAdopt ? 'Cue:' : 'Trigger:'}
                        </strong>{' '}
                        {habit.trigger}
                      </p>
                    ) : null}

                    {!isAdopt && habit.replacement ? (
                      <p className="text-xs text-blue-700">
                        <strong className="font-semibold">Instead:</strong> {habit.replacement}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleCheckin(habit._id, today)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        checkedToday
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs shadow-blue-600/20'
                      }`}
                    >
                      <CheckCircle2 className={`h-3.5 w-3.5 ${checkedToday ? 'dt-check-pop' : ''}`} />
                      <span>
                        {isAdopt
                          ? checkedToday
                            ? 'Checked Today'
                            : 'Check In'
                          : checkedToday
                          ? 'Clean Today'
                          : 'Mark Clean'}
                      </span>
                    </button>

                    {!isAdopt ? (
                      <button
                        type="button"
                        onClick={() => onLogSlip(habit._id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Log a slip honestly"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Slipped</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit._id)}
                      className="rounded-xl p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label={`Delete ${habit.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar + Interactive 7-Day Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono-code text-slate-500">
                      <span>
                        {habit.streakDays} / {habit.targetDays}d ({pct}%)
                      </span>
                      <span>
                        Best {habit.bestStreak}d
                        {!isAdopt && habit.slipCount > 0 ? ` · ${habit.slipCount} slips` : ''}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-500 ease-out"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 shrink-0" aria-label="Last 7 days">
                    {last7.map((day) => {
                      const done = completedDates.includes(day.iso);
                      const slipped = slipDates.includes(day.iso);
                      return (
                        <button
                          key={day.iso}
                          type="button"
                          onClick={() => onToggleCheckin(habit._id, day.iso)}
                          title={`${day.iso}: ${
                            done ? 'Logged' : slipped ? 'Slipped' : 'Unlogged'
                          }`}
                          className={`h-7 w-7 sm:h-8 sm:w-8 rounded-lg text-[10px] sm:text-[11px] font-semibold cursor-pointer transition-colors ${
                            done
                              ? 'bg-blue-600 text-white'
                              : slipped
                              ? 'bg-rose-50 text-rose-600 border border-rose-200'
                              : day.isToday
                              ? 'bg-white text-blue-600 border border-blue-400 hover:bg-blue-50'
                              : 'bg-slate-50 text-slate-600 border border-slate-200 hover:border-blue-300 hover:text-blue-600'
                          }`}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
