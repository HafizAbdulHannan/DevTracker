import { BellRing, CheckCircle2, Clock } from 'lucide-react';

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function ConsistencyRing({ pct, stroke = '#2563eb' }) {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative h-11 w-11 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="h-11 w-11 -rotate-90">
        <circle cx="22" cy="22" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="4" />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke={stroke}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-500"
        />
      </svg>
    </div>
  );
}

export function StatsBar({ summary, isDashboard = false }) {
  const score = Math.max(0, Math.min(100, Number(summary?.consistencyScore) || 0));
  const yesterdayScore = Math.max(0, Math.min(100, Number(summary?.yesterdayConsistency) || 0));
  const yesterdayDone = Number(summary?.yesterdayCompleted) || 0;
  const yesterdayTotal = Number(summary?.yesterdayTotal) || 0;

  const completed = Number(summary?.completedTasks) || 0;
  const failed = Number(summary?.failedTasks) || 0;
  const total = Number(summary?.totalTasks) || 0;
  const spent = Number(summary?.totalMinutesSpent) || 0;
  const target = Number(summary?.totalMinutesTarget) || 0;
  const activeReminders = Number(summary?.activeReminders) || 0;

  const taskPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const timePct = target > 0 ? Math.min(100, Math.round((spent / target) * 100)) : 0;

  const scoreTone =
    score >= 75 ? 'Strong pace' : score >= 45 ? 'Steady progress' : 'Room to push';

  return (
    <section
      className={`grid grid-cols-2 gap-3.5 ${
        isDashboard ? 'md:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
      }`}
    >
      {/* Card 1: Today's Consistency (or Overall Consistency on Analytics) */}
      <div className="rounded-2xl card-clean p-4 flex flex-col justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">
          {isDashboard ? "Today's Consistency" : 'Consistency'}
        </p>
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-mono-code text-2xl font-bold text-blue-600 leading-none">
              {score}%
            </p>
            <p className="mt-1.5 text-[11px] text-slate-500 truncate">{scoreTone}</p>
          </div>
          <ConsistencyRing pct={score} stroke="#2563eb" />
        </div>
      </div>

      {/* Card 2 (Dashboard only): Yesterday's Consistency */}
      {isDashboard ? (
        <div className="rounded-2xl card-clean p-4 flex flex-col justify-between gap-2">
          <p className="text-xs font-medium text-slate-500">Yesterday&apos;s Consistency</p>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-code text-2xl font-bold text-slate-800 leading-none">
                {yesterdayScore}%
              </p>
              <p className="mt-1.5 text-[11px] font-mono-code text-slate-500 truncate">
                {yesterdayDone}/{yesterdayTotal} done
              </p>
            </div>
            <ConsistencyRing pct={yesterdayScore} stroke="#64748b" />
          </div>
        </div>
      ) : null}

      {/* Tasks Completed (Timer + Daily on Dashboard; All on Analytics) */}
      <div className="rounded-2xl card-clean p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Tasks Completed</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900 leading-none">
              {completed}
              <span className="text-sm font-medium text-slate-400"> / {total}</span>
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <CheckCircle2 className="h-4 w-4" />
          </span>
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${taskPct}%` }}
            />
          </div>
          {failed > 0 ? (
            <p className="text-[11px] font-mono-code text-rose-600">{failed} failed</p>
          ) : isDashboard ? (
            <p className="text-[11px] text-slate-400">Timer &amp; daily tasks</p>
          ) : null}
        </div>
      </div>

      {/* Time Logged */}
      <div className="rounded-2xl card-clean p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Time Logged</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900 leading-none">
              {formatMins(spent)}
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <Clock className="h-4 w-4" />
          </span>
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-500 transition-all duration-300"
              style={{ width: `${timePct}%` }}
            />
          </div>
          <p className="text-[11px] font-mono-code text-slate-400 truncate">
            Target {formatMins(target)} ({timePct}%)
          </p>
        </div>
      </div>

      {/* Active Reminders */}
      <div className="rounded-2xl card-clean p-4 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Active Reminders</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900 leading-none">
              {activeReminders}
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shrink-0">
            <BellRing className="h-4 w-4" />
          </span>
        </div>

        <p className="text-[11px] text-slate-500 truncate">
          {activeReminders > 0 ? "Today's rules live" : 'No active alerts'}
        </p>
      </div>
    </section>
  );
}
