import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  PlusCircle,
  RotateCcw,
  ShieldBan,
  Trash2,
} from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import { getTodayISO } from '../data/seedData';
import { HabitItem } from '../types';
import { speakText } from '../utils/roastEngine';

export function HabitsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'make' | 'remove'>(
    urlTab === 'remove' ? 'remove' : 'make'
  );

  useEffect(() => {
    if (urlTab === 'make' || urlTab === 'remove') {
      setActiveTab(urlTab);
    }
  }, [urlTab]);

  const { workspace, addHabit, toggleHabitToday, logHabitSlip, deleteHabit, pushToast } =
    useTracker();
  const today = getTodayISO();

  const [name, setName] = useState('');
  const [cue, setCue] = useState('');
  const [replacement, setReplacement] = useState('');
  const [reward, setReward] = useState('');
  const [targetDays, setTargetDays] = useState(21);
  const [frequency, setFrequency] = useState<HabitItem['frequency']>('daily');

  const [rescueHabit, setRescueHabit] = useState<HabitItem | null>(null);
  const [rescueCountdown, setRescueCountdown] = useState(60);
  const [slipNote, setSlipNote] = useState('');
  const [slipTargetId, setSlipTargetId] = useState<string | null>(null);

  useEffect(() => {
    if (!rescueHabit || rescueCountdown <= 0) return;
    const id = window.setInterval(() => {
      setRescueCountdown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rescueHabit, rescueCountdown]);

  const switchTab = (tab: 'make' | 'remove') => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !cue.trim()) return;
    addHabit({
      name: name.trim(),
      type: activeTab,
      cue: cue.trim(),
      replacement:
        activeTab === 'remove'
          ? replacement.trim() || 'Pause 60 seconds, breathe, and reset focus'
          : undefined,
      reward: reward.trim() || 'Protect your consistency streak',
      frequency,
      targetDays: Number(targetDays) || 21,
    });
    setName('');
    setCue('');
    setReplacement('');
    setReward('');
  };

  const triggerUrgeRescue = (habit: HabitItem) => {
    setRescueHabit(habit);
    setRescueCountdown(60);
    speakText(
      `Hold on! Protect your ${habit.streakDays}-day clean streak on ${habit.name}. Instead: ${
        habit.replacement ?? 'take a sixty-second pause and step away'
      }.`
    );
  };

  const makeHabits = workspace.habits.filter((h) => h.type === 'make');
  const removeHabits = workspace.habits.filter((h) => h.type === 'remove');
  const displayed = activeTab === 'make' ? makeHabits : removeHabits;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">
            Habit Maker &amp; Habit Remover
          </h1>
          <p className="text-sm text-ink-secondary mt-1">
            Build lasting daily habits or gently dismantle distractions with clear triggers and
            replacement steps.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-subtle bg-surface p-1 self-start">
          <button
            type="button"
            onClick={() => switchTab('make')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'make' ? 'bg-blue-600 text-white' : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <PlusCircle className="h-4 w-4" /> Habit Maker ({makeHabits.length})
          </button>
          <button
            type="button"
            onClick={() => switchTab('remove')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'remove'
                ? 'bg-blue-600 text-white'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <ShieldBan className="h-4 w-4" /> Habit Remover ({removeHabits.length})
          </button>
        </div>
      </div>

      {/* Calm Urge Rescue Card */}
      {rescueHabit ? (
        <div className="rounded-2xl border border-brand bg-brand-soft p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-semibold text-brand">
              Urge rescue active — {rescueHabit.name}
            </p>
            <p className="text-base font-bold text-ink">
              Do this instead right now: {rescueHabit.replacement}
            </p>
            <p className="text-xs text-ink-secondary">
              Wait out this 60-second urge to keep your {rescueHabit.streakDays}-day clean streak.
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <span className="font-mono-code text-2xl font-bold text-brand">
              00:{String(rescueCountdown).padStart(2, '0')}
            </span>
            <button
              type="button"
              onClick={() => {
                setRescueHabit(null);
                pushToast({ title: 'Urge passed!', description: 'Clean streak kept intact.', tone: 'success' });
              }}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              I stayed clean
            </button>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Form */}
        <form
          onSubmit={handleAddHabit}
          className="lg:col-span-4 rounded-2xl card-clean p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-ink">
            {activeTab === 'make' ? 'Create Positive Habit' : 'Add Habit to Remove'}
          </h2>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              {activeTab === 'make' ? 'Habit name' : 'Bad habit to break'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={
                activeTab === 'make'
                  ? 'e.g. Ship 1 commit before noon'
                  : 'e.g. Stop scrolling reels during builds'
              }
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">
              {activeTab === 'make' ? 'Cue / Trigger' : 'What triggers this habit?'}
            </label>
            <input
              type="text"
              required
              value={cue}
              onChange={(e) => setCue(e.target.value)}
              placeholder="When and where does it happen?"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
            />
          </div>

          {activeTab === 'remove' ? (
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">
                Healthy replacement action
              </label>
              <input
                type="text"
                required
                value={replacement}
                onChange={(e) => setReplacement(e.target.value)}
                placeholder="Drink water or stretch for 60 seconds"
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
              />
            </div>
          ) : null}

          <div>
            <label className="block text-xs font-medium text-ink-secondary mb-1.5">Reward</label>
            <input
              type="text"
              value={reward}
              onChange={(e) => setReward(e.target.value)}
              placeholder="Why this matters to you"
              className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as HabitItem['frequency'])}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
              >
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekends">Weekends</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Goal</label>
              <select
                value={targetDays}
                onChange={(e) => setTargetDays(Number(e.target.value))}
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs font-mono-code text-ink"
              >
                <option value={21}>21 Days</option>
                <option value={30}>30 Days</option>
                <option value={66}>66 Days</option>
                <option value={100}>100 Days</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            {activeTab === 'make' ? 'Add habit' : 'Activate remover'}
          </button>
        </form>

        {/* Habits List */}
        <div className="lg:col-span-8 space-y-4">
          {displayed.length === 0 ? (
            <div className="rounded-2xl card-clean p-10 text-center text-sm text-ink-muted">
              No habits here yet. Add your first habit on the left.
            </div>
          ) : (
            displayed.map((habit) => {
              const doneToday = habit.completedDates.includes(today);
              const progressPct = Math.min(
                100,
                Math.round((habit.streakDays / Math.max(1, habit.targetDays)) * 100)
              );

              return (
                <div key={habit.id} className="rounded-2xl card-clean p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <h3 className="font-display text-lg font-bold text-ink">{habit.name}</h3>
                      <p className="text-xs text-ink-secondary">
                        <strong className="text-ink">Cue:</strong> {habit.cue}
                      </p>
                      {habit.replacement ? (
                        <p className="text-xs text-brand">
                          <strong>Replacement:</strong> {habit.replacement}
                        </p>
                      ) : null}
                      <p className="text-xs text-ink-muted">Reward: {habit.reward}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleHabitToday(habit.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                          doneToday
                            ? 'bg-blue-600 text-white'
                            : 'bg-brand-soft border border-brand text-brand hover:opacity-90'
                        }`}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {habit.type === 'make'
                          ? doneToday
                            ? 'Done today'
                            : 'Check in'
                          : doneToday
                          ? 'Clean today'
                          : 'Mark clean'}
                      </button>

                      {habit.type === 'remove' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => triggerUrgeRescue(habit)}
                            className="inline-flex items-center gap-1 rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs font-semibold text-ink hover:border-strong cursor-pointer"
                          >
                            <AlertCircle className="h-3.5 w-3.5 text-brand" /> Tempted
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setSlipTargetId(slipTargetId === habit.id ? null : habit.id)
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-subtle px-3 py-2 text-xs font-medium text-ink-muted hover:text-rose-600 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Slip
                          </button>
                        </>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => deleteHabit(habit.id)}
                        className="rounded-lg p-2 text-ink-muted hover:text-rose-600 cursor-pointer"
                        aria-label={`Delete ${habit.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {slipTargetId === habit.id ? (
                    <div className="flex flex-col sm:flex-row gap-2 rounded-xl bg-surface-raised p-3 border border-subtle">
                      <input
                        type="text"
                        value={slipNote}
                        onChange={(e) => setSlipNote(e.target.value)}
                        placeholder="Quick note on what triggered the slip..."
                        className="flex-1 rounded-lg border border-subtle bg-surface px-3 py-1.5 text-xs text-ink"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          logHabitSlip(habit.id, slipNote);
                          setSlipNote('');
                          setSlipTargetId(null);
                        }}
                        className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Reset cleanly
                      </button>
                    </div>
                  ) : null}

                  <div className="space-y-1.5 pt-2 border-t border-subtle">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono-code font-semibold text-brand">
                        {habit.streakDays} {habit.type === 'make' ? 'day streak' : 'clean days'}
                      </span>
                      <span className="font-mono-code text-ink-muted">
                        Best {habit.bestStreak}d · Goal {habit.targetDays}d ({progressPct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${progressPct}%` }}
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
  );
}
