import { BellRing, CheckCircle2, Clock } from 'lucide-react';

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function StatsBar({ summary }) {
  const score = Math.max(0, Math.min(100, Number(summary?.consistencyScore) || 0));
  const completed = Number(summary?.completedTasks) || 0;
  const failed = Number(summary?.failedTasks) || 0;
  const total = Number(summary?.totalTasks) || 0;
  const spent = Number(summary?.totalMinutesSpent) || 0;
  const target = Number(summary?.totalMinutesTarget) || 0;
  const activeReminders = Number(summary?.activeReminders) || 0;

  const taskPct = total > 0 ? Math.round((completed / total) * 100) : 0;
  const timePct = target > 0 ? Math.min(100, Math.round((spent / target) * 100)) : 0;

  const radius = 20;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (score / 100) * circumference;

  const scoreTone =
    score >= 75 ? 'Strong pace' : score >= 45 ? 'Steady progress' : 'Room to push';

  return (
    <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      {/* Consistency Score Ring Card */}
      <div className="rounded-2xl card-clean p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">Consistency</p>
          <p className="mt-1 font-mono-code text-2xl font-bold text-blue-600">{score}%</p>
          <p className="mt-0.5 text-[11px] text-slate-500 truncate">{scoreTone}</p>
        </div>

        <div className="relative h-12 w-12 shrink-0" aria-hidden="true">
          <svg viewBox="0 0 48 48" className="h-12 w-12 -rotate-90">
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="4.5"
            />
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke="#2563eb"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
        </div>
      </div>

      {/* Tasks Completed */}
      <div className="rounded-2xl card-clean p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Tasks Completed</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900">
              {completed}
              <span className="text-sm font-medium text-slate-400"> / {total}</span>
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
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
          ) : null}
        </div>
      </div>

      {/* Time Logged */}
      <div className="rounded-2xl card-clean p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Time Logged</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900">
              {formatMins(spent)}
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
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
          <p className="text-[11px] font-mono-code text-slate-400">
            Target {formatMins(target)} ({timePct}%)
          </p>
        </div>
      </div>

      {/* Armed Reminders */}
      <div className="rounded-2xl card-clean p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-medium text-slate-500">Active Reminders</p>
            <p className="mt-1 font-mono-code text-2xl font-bold text-slate-900">
              {activeReminders}
            </p>
          </div>
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <BellRing className="h-4 w-4" />
          </span>
        </div>

        <p className="text-[11px] text-slate-500">
          {activeReminders > 0
            ? 'Daily, hourly & weekly rules live'
            : 'Add a schedule on any task'}
        </p>
      </div>
    </section>
  );
}
