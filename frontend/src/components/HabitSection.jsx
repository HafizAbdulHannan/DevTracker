import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Plus,
  RotateCcw,
  ShieldBan,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DAY_SHORT, formatLocalDateISO } from '../utils/reminders.js';

function getLast7Days() {
  const list = [];
  for (let i = 6; i >= 0; i--) {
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
  habits,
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
    <section className="space-y-6">
      {/* Add Habit Form */}
      <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              {isAdopt ? <Sparkles className="h-4 w-4" /> : <ShieldBan className="h-4 w-4" />}
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {isAdopt ? 'Adopt a Positive Habit' : 'Lose a Bad Habit'}
              </h2>
              <p className="text-xs text-slate-500">
                {isAdopt
                  ? 'Build daily momentum and watch your streaks fill the calendar.'
                  : 'Track clean days, identify triggers, and replace the urge cleanly.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              isAdopt
                ? 'Habit to adopt (e.g. Solve 1 DSA problem every morning)'
                : 'Habit to lose (e.g. Quit scrolling reels during study)'
            }
            className="sm:col-span-6 rounded-xl input-clean px-3.5 py-2.5 text-sm placeholder:text-slate-400"
          />

          <input
            type="text"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder={isAdopt ? 'Cue / When (optional)' : 'Trigger (what causes it?)'}
            className="sm:col-span-4 rounded-xl input-clean px-3.5 py-2.5 text-sm placeholder:text-slate-400"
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

        <div className="flex flex-col sm:flex-row gap-2.5">
          {!isAdopt ? (
            <input
              type="text"
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              placeholder="Healthy replacement action (e.g. Drink water & stretch for 2 mins)"
              className="flex-1 rounded-xl input-clean px-3.5 py-2.5 text-sm placeholder:text-slate-400"
            />
          ) : (
            <p className="flex-1 text-xs text-slate-500 self-center">
              Tip: Click any of the last 7 day pills below or open the Calendar tab to log history.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20"
          >
            <Plus className="h-4 w-4" />
            <span>{isAdopt ? 'Adopt Habit' : 'Start Quitting'}</span>
          </button>
        </div>
      </form>

      {/* Habit List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
          {isAdopt
            ? 'No habits to adopt yet. Add one above to start building your streak.'
            : 'No habits to lose yet. Add one above to start tracking clean days.'}
        </div>
      ) : (
        <div className="space-y-3">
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
                className="rounded-2xl card-interactive p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                        {habit.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-mono-code text-[11px] font-semibold text-blue-700">
                        <Flame className="h-3 w-3" />
                        {habit.streakDays}d {isAdopt ? 'streak' : 'clean'}
                      </span>
                    </div>

                    {habit.trigger ? (
                      <p className="text-xs text-slate-500">
                        <strong className="font-medium text-slate-700">
                          {isAdopt ? 'Cue:' : 'Trigger:'}
                        </strong>{' '}
                        {habit.trigger}
                      </p>
                    ) : null}

                    {!isAdopt && habit.replacement ? (
                      <p className="text-xs text-blue-700">
                        <strong className="font-medium">Instead:</strong> {habit.replacement}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleCheckin(habit._id, today)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        checkedToday
                          ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-xs'
                          : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {isAdopt
                          ? checkedToday
                            ? 'Done today'
                            : 'Mark done'
                          : checkedToday
                          ? 'Clean today'
                          : 'Stayed clean'}
                      </span>
                    </button>

                    {!isAdopt ? (
                      <button
                        type="button"
                        onClick={() => onLogSlip(habit._id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Reset clean streak honestly if you slipped"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Slipped</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      onClick={() => onDeleteHabit(habit._id)}
                      className="rounded-xl p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      aria-label={`Delete ${habit.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar + Interactive Last-7-Days Strip */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-100">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono-code text-slate-500">
                      <span>
                        Goal: {habit.streakDays} / {habit.targetDays}d ({pct}%)
                      </span>
                      <span>
                        Best: {habit.bestStreak}d
                        {!isAdopt && habit.slipCount > 0 ? ` · Slips: ${habit.slipCount}` : ''}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  {/* Last 7 Days Interactive Check-in Pills */}
                  <div className="flex items-center gap-1 shrink-0" aria-label="Last 7 days">
                    {last7.map((day) => {
                      const done = completedDates.includes(day.iso);
                      const slipped = slipDates.includes(day.iso);
                      return (
                        <button
                          key={day.iso}
                          type="button"
                          onClick={() => onToggleCheckin(habit._id, day.iso)}
                          title={`${day.iso}: ${done ? 'Completed' : slipped ? 'Slipped' : 'Not logged'} (click to toggle)`}
                          className={`h-7 w-7 rounded-lg text-[10px] font-semibold cursor-pointer transition-colors ${
                            done
                              ? 'bg-blue-600 text-white'
                              : slipped
                              ? 'bg-rose-50 text-rose-600 border border-rose-200'
                              : day.isToday
                              ? 'bg-white text-blue-600 border border-blue-300 hover:bg-blue-50'
                              : 'bg-slate-50 text-slate-400 border border-slate-200 hover:border-blue-300 hover:text-blue-600'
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
