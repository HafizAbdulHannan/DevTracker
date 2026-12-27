import { BellRing, CheckCircle2, Clock } from 'lucide-react';

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function ConsistencyRing({ pct, muted = false }) {
  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative h-10 w-10 sm:h-12 sm:w-12 shrink-0" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="h-10 w-10 sm:h-12 sm:w-12 -rotate-90">
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          className="stroke-slate-200"
          strokeWidth="4"
        />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke={muted ? '#64748b' : '#2563eb'}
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

export function StatsBar({ summary, isDashboard = false, loading = false }) {
  if (loading) {
    const count = isDashboard ? 5 : 4;
    return (
      <section
        aria-label="Loading summary metrics"
        className={`grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4 ${
          isDashboard ? 'md:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
        }`}
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div key={idx} className="rounded-2xl card-clean p-3.5 sm:p-5 space-y-3">
            <div className="h-3 w-24 rounded dt-skeleton" />
            <div className="h-8 w-20 rounded-lg dt-skeleton" />
            <div className="h-1.5 w-full rounded-full dt-skeleton" />
          </div>
        ))}
      </section>
    );
  }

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

  return (
    <section
      className={`dt-stagger grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 sm:gap-4 ${
        isDashboard ? 'md:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
      }`}
    >
      {/* Today's Consistency */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
        <p className="text-xs font-semibold text-slate-600 truncate">
          {isDashboard ? "Today's Consistency" : 'Consistency'}
        </p>
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-code text-2xl sm:text-3xl font-bold text-blue-600 leading-none">{score}%</p>
          <ConsistencyRing pct={score} />
        </div>
      </div>

      {/* Yesterday's Consistency (Dashboard only) */}
      {isDashboard ? (
        <div className="rounded-2xl card-clean p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
          <p className="text-xs font-semibold text-slate-600 truncate">Yesterday</p>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono-code text-2xl sm:text-3xl font-bold text-slate-900 leading-none">
                {yesterdayScore}%
              </p>
              <p className="mt-1.5 text-[11px] sm:text-xs font-mono-code text-slate-500 truncate">
                {yesterdayDone}/{yesterdayTotal} done
              </p>
            </div>
            <ConsistencyRing pct={yesterdayScore} muted />
          </div>
        </div>
      ) : null}

      {/* Completed */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600 truncate">Completed</p>
            <p className="mt-1.5 font-mono-code text-2xl sm:text-3xl font-bold text-slate-900 leading-none">
              {completed}
              <span className="text-sm sm:text-base font-medium text-slate-500"> / {total}</span>
            </p>
          </div>
          <CheckCircle2 className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-blue-600 shrink-0" />
        </div>

        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500 ease-out"
              style={{ width: `${taskPct}%` }}
            />
          </div>
          {failed > 0 ? (
            <p className="text-xs font-mono-code text-rose-600">{failed} failed</p>
          ) : null}
        </div>
      </div>

      {/* Focus Time */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600 truncate">Focus Time</p>
            <p className="mt-1.5 font-mono-code text-2xl sm:text-3xl font-bold text-slate-900 leading-none truncate">
              {formatMins(spent)}
            </p>
          </div>
          <Clock className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-blue-600 shrink-0" />
        </div>

        <div className="space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-blue-600 transition-all duration-500 ease-out"
              style={{ width: `${timePct}%` }}
            />
          </div>
          <p className="text-[11px] sm:text-xs font-mono-code text-slate-500 truncate">
            Goal {formatMins(target)}
          </p>
        </div>
      </div>

      {/* Armed Reminders */}
      <div className="rounded-2xl card-clean p-3.5 sm:p-5 flex flex-col justify-between gap-2.5 sm:gap-3 min-w-0 min-[360px]:col-span-2 md:col-span-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600 truncate">Reminders</p>
            <p className="mt-1.5 font-mono-code text-2xl sm:text-3xl font-bold text-slate-900 leading-none">
              {activeReminders}
            </p>
          </div>
          <BellRing className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-blue-600 shrink-0" />
        </div>

        <p className="text-xs text-slate-500">
          {activeReminders === 1 ? '1 active alert' : `${activeReminders} active alerts`}
        </p>
      </div>
    </section>
  );
}
