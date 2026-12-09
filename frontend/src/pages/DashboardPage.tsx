import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Flame,
  Play,
  Plus,
  PlusCircle,
  ShieldBan,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTracker } from '../context/TrackerContext';
import { AUTHENTIC_QUOTES } from '../data/quotes';
import { formatMinutesHuman } from '../utils/consistency';
import { generateStatRoast, speakText, stopSpeaking } from '../utils/roastEngine';
import { getTodayISO } from '../data/seedData';

export function DashboardPage() {
  const { currentUser, isAuthenticated } = useAuth();
  const {
    workspace,
    metrics,
    activeTimer,
    startTaskTimer,
    stopTaskTimer,
    toggleTaskComplete,
    toggleHabitToday,
    addRoastEntry,
    pushToast,
  } = useTracker();

  const [speaking, setSpeaking] = useState(false);
  const [lastQuickRoast, setLastQuickRoast] = useState<string>(
    workspace.roastHistory[0]?.text ??
      'Click "Speak roast" to hear a live voice review of your current consistency and weakest task.'
  );
  const [quoteMode, setQuoteMode] = useState<'ur' | 'en'>('ur');

  const today = getTodayISO();
  const firstName = (currentUser?.name ?? 'Guest').split(' ')[0];

  const dailyQuote = useMemo(() => {
    const pool =
      quoteMode === 'ur'
        ? AUTHENTIC_QUOTES.filter((q) => q.urduText)
        : AUTHENTIC_QUOTES.filter((q) => q.language === 'en');
    return pool[new Date().getDate() % pool.length];
  }, [quoteMode]);

  const handleQuickRoast = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const generated = generateStatRoast({
      userName: currentUser?.name ?? 'Developer',
      metrics,
      tasks: workspace.tasks,
      habits: workspace.habits,
      persona: 'senior-dev',
      intensity: 'savage',
      focusMode: metrics.underInvestedTasks.length > 0 ? 'lowest-task' : 'general',
    });
    setLastQuickRoast(generated.text);
    addRoastEntry({
      text: generated.text,
      persona: 'senior-dev',
      intensity: 'savage',
      consistencyScoreAtTime: metrics.overallScore,
      lowestTaskName: generated.lowestTaskName,
    });
    const ok = speakText(generated.text, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!ok) {
      pushToast({ title: 'AI Roaster', description: generated.text, tone: 'info' });
    }
  };

  const recentHeatmap = workspace.history.slice(-56);
  const getHeatColor = (score: number) => {
    if (score >= 85) return 'bg-blue-600';
    if (score >= 70) return 'bg-blue-500';
    if (score >= 55) return 'bg-blue-300 dark:bg-blue-700';
    if (score >= 40) return 'bg-blue-200 dark:bg-blue-900';
    return 'bg-slate-200 dark:bg-slate-800';
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      {/* Calm Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            {!isAuthenticated ? (
              <>
                {' · '}
                <Link to="/auth?mode=login" className="text-brand font-semibold hover:underline">
                  Sign in to save profile
                </Link>
              </>
            ) : null}
          </p>
          <h1 className="font-display text-3xl font-bold text-ink mt-1">
            Good to see you, {firstName}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/routines"
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
          >
            <Plus className="h-4 w-4" /> New task
          </Link>
          <button
            type="button"
            onClick={handleQuickRoast}
            className="inline-flex items-center gap-1.5 rounded-xl border border-subtle bg-surface px-4 py-2.5 text-xs font-semibold text-ink hover:bg-surface-raised transition-colors cursor-pointer"
          >
            {speaking ? <VolumeX className="h-4 w-4 text-brand" /> : <Volume2 className="h-4 w-4 text-brand" />}
            {speaking ? 'Stop voice' : 'Speak stats roast'}
          </button>
        </div>
      </div>

      {/* Quiet 4-Stat Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs font-medium text-ink-muted">Consistency Rating</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono-code text-3xl font-bold text-ink">{metrics.overallScore}%</span>
            <span className="rounded-md bg-brand-soft px-2 py-0.5 font-mono-code text-xs font-semibold text-brand">
              Grade {metrics.grade}
            </span>
          </div>
        </div>

        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs font-medium text-ink-muted">Time Logged Today</p>
          <p className="mt-2 font-mono-code text-3xl font-bold text-ink">
            {formatMinutesHuman(metrics.totalMinutesSpent)}
          </p>
          <p className="text-xs text-ink-muted mt-1">
            of {formatMinutesHuman(metrics.totalMinutesTarget)} planned
          </p>
        </div>

        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs font-medium text-ink-muted">Peak Habit Streak</p>
          <p className="mt-2 font-mono-code text-3xl font-bold text-brand">
            {metrics.currentStreakDays}d
          </p>
          <p className="text-xs text-ink-muted mt-1">Active daily momentum</p>
        </div>

        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs font-medium text-ink-muted">Under-Invested Tasks</p>
          <p className="mt-2 font-mono-code text-3xl font-bold text-ink">
            {metrics.underInvestedTasks.length}
          </p>
          <p className="text-xs text-ink-muted mt-1">Below 45% time target</p>
        </div>
      </div>

      {/* Main 2-Column Spacious Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN (8): Tasks, Time-Honesty Audit & Heatmap */}
        <div className="lg:col-span-8 space-y-6">
          {/* Calm Time-Honesty Alert */}
          {metrics.underInvestedTasks.length > 0 ? (
            <div className="rounded-2xl border border-brand bg-brand-soft p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-brand">
                  <AlertCircle className="h-4 w-4" />
                  Tasks where you spent very little time today
                </span>
                <Link to="/routines" className="text-xs font-semibold text-brand hover:underline">
                  View all
                </Link>
              </div>
              <div className="space-y-2">
                {metrics.underInvestedTasks.slice(0, 2).map((task) => {
                  const isRunning = activeTimer?.taskId === task.id;
                  return (
                    <div
                      key={task.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-surface border border-subtle px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink truncate">{task.title}</p>
                        <p className="text-xs text-ink-secondary mt-0.5">
                          Only <strong className="text-rose-600 dark:text-rose-400">{task.spentMinutes} min</strong> logged out of {task.targetMinutes} min planned
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => (isRunning ? stopTaskTimer() : startTaskTimer(task.id))}
                        className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                      >
                        {isRunning ? (
                          <>
                            <Square className="h-3 w-3 fill-current" /> Stop
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 fill-current" /> Start timer
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Today's Routine Tasks */}
          <div className="rounded-2xl card-clean p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-ink">Today’s Routine &amp; Time</h2>
              <Link to="/routines" className="text-xs font-semibold text-brand hover:underline">
                Manage routines
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {workspace.tasks.slice(0, 6).map((task) => {
                const pct = Math.min(
                  100,
                  task.targetMinutes > 0
                    ? Math.round((task.spentMinutes / task.targetMinutes) * 100)
                    : 0
                );
                const isRunning = activeTimer?.taskId === task.id;

                return (
                  <div key={task.id} className="py-3.5 first:pt-1 last:pb-1 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTaskComplete(task.id)}
                          className="cursor-pointer shrink-0"
                          aria-label={`Mark ${task.title}`}
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-5 w-5 text-blue-600" />
                          ) : (
                            <Circle className="h-5 w-5 text-ink-muted hover:text-brand" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium truncate ${
                              task.completed ? 'line-through text-ink-muted' : 'text-ink'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="text-xs text-ink-muted">{task.category}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-code text-xs text-ink-secondary">
                          {task.spentMinutes}m / {task.targetMinutes}m
                        </span>
                        <button
                          type="button"
                          onClick={() => (isRunning ? stopTaskTimer() : startTaskTimer(task.id))}
                          className={`rounded-lg p-1.5 cursor-pointer transition-colors ${
                            isRunning
                              ? 'bg-blue-600 text-white'
                              : 'bg-surface-raised text-ink-secondary hover:text-brand'
                          }`}
                          aria-label={isRunning ? 'Stop timer' : 'Start timer'}
                        >
                          {isRunning ? (
                            <Square className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 fill-current" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 8-Week Consistency Grid */}
          <div className="rounded-2xl card-clean p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-ink">8-Week Consistency Grid</h2>
              <Link to="/analytics" className="text-xs font-semibold text-brand hover:underline">
                Full analytics
              </Link>
            </div>
            <div className="grid grid-cols-14 sm:grid-cols-28 gap-1.5">
              {recentHeatmap.map((day) => (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.consistencyScore}% • ${day.minutesLogged}m`}
                  className={`h-4 rounded-[4px] ${getHeatColor(day.consistencyScore)}`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN (4): Calm Side Rail */}
        <div className="lg:col-span-4 space-y-6">
          {/* Consistency Formula Breakdown */}
          <div className="rounded-2xl card-clean p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink">Score Breakdown</h2>
            <div className="space-y-3 text-xs">
              {[
                { label: 'Tasks Completed', val: metrics.taskCompletionRate },
                { label: 'Time Honesty', val: metrics.timeHonestyRate },
                { label: 'Habit Maker', val: metrics.habitMakerRate },
                { label: 'Habit Remover Clean', val: metrics.habitRemoverRate },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-ink-secondary">{row.label}</span>
                    <span className="font-mono-code font-semibold text-ink">{row.val}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-surface-raised overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${row.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Habits Quick Pulse */}
          <div className="rounded-2xl card-clean p-6 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-ink">Daily Habits</h2>
              <Link to="/habits" className="text-xs font-semibold text-brand hover:underline">
                Open studio
              </Link>
            </div>
            <div className="space-y-2">
              {workspace.habits.slice(0, 4).map((h) => {
                const done = h.completedDates.includes(today);
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => toggleHabitToday(h.id)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl border border-subtle bg-surface-raised/60 px-3 py-2.5 text-left hover:border-blue-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {h.type === 'make' ? (
                        <PlusCircle
                          className={`h-4 w-4 shrink-0 ${done ? 'text-blue-600' : 'text-ink-muted'}`}
                        />
                      ) : (
                        <ShieldBan
                          className={`h-4 w-4 shrink-0 ${done ? 'text-blue-600' : 'text-ink-muted'}`}
                        />
                      )}
                      <span className="text-xs font-medium text-ink truncate">{h.name}</span>
                    </div>
                    <span className="font-mono-code text-[11px] font-semibold text-brand shrink-0">
                      {h.streakDays}d
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* AI Roaster Compact Card */}
          <div className="rounded-2xl card-clean p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                <Flame className="h-4 w-4" /> AI Stats Roaster
              </span>
              <Link to="/roaster" className="text-xs font-semibold text-ink-muted hover:text-brand">
                Full studio
              </Link>
            </div>
            <p className="text-xs text-ink-secondary leading-relaxed">“{lastQuickRoast}”</p>
            <button
              type="button"
              onClick={handleQuickRoast}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-brand-soft border border-brand py-2 text-xs font-semibold text-brand hover:opacity-90 cursor-pointer"
            >
              {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {speaking ? 'Stop voice' : 'Speak fresh roast'}
            </button>
          </div>

          {/* Daily Bilingual Quote */}
          <div className="rounded-2xl card-clean p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink">Daily Quote</span>
              <div className="inline-flex rounded-lg border border-subtle bg-surface-raised p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setQuoteMode('ur')}
                  className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                    quoteMode === 'ur' ? 'bg-blue-600 text-white' : 'text-ink-muted'
                  }`}
                >
                  اُردو
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteMode('en')}
                  className={`rounded-md px-2 py-0.5 font-medium cursor-pointer ${
                    quoteMode === 'en' ? 'bg-blue-600 text-white' : 'text-ink-muted'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>
            {quoteMode === 'ur' && dailyQuote.urduText ? (
              <p className="font-urdu text-right text-base text-ink whitespace-pre-line">
                {dailyQuote.urduText}
              </p>
            ) : (
              <p className="text-sm text-ink leading-relaxed">“{dailyQuote.text}”</p>
            )}
            <div className="flex items-center justify-between text-xs pt-2 border-t border-subtle">
              <span className="text-ink-muted">— {dailyQuote.author}</span>
              <Link to="/quotes" className="text-brand font-semibold hover:underline">
                More
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
