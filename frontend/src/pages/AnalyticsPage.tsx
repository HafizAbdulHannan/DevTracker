import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTracker } from '../context/TrackerContext';
import { useTheme } from '../context/ThemeContext';
import { formatMinutesHuman } from '../utils/consistency';

const BLUE_SERIES = ['#2563EB', '#3B82F6', '#60A5FA', '#0EA5E9', '#6366F1', '#1D4ED8', '#93C5FD'];

export function AnalyticsPage() {
  const { workspace, metrics } = useTracker();
  const { theme } = useTheme();
  const [rangeDays, setRangeDays] = useState<14 | 30>(30);

  const tooltipStyle = useMemo(
    () => ({
      backgroundColor: theme === 'dark' ? '#111C30' : '#FFFFFF',
      borderColor: theme === 'dark' ? '#2D4670' : '#E2E8F0',
      borderRadius: '12px',
      color: theme === 'dark' ? '#F1F5F9' : '#0F172A',
      fontSize: '12px',
      boxShadow: '0 8px 24px -10px rgba(15, 23, 42, 0.16)',
    }),
    [theme]
  );

  const taskComparisonData = useMemo(
    () =>
      workspace.tasks.map((t) => ({
        name: t.title.length > 18 ? `${t.title.slice(0, 17)}…` : t.title,
        spent: t.spentMinutes,
        target: t.targetMinutes,
      })),
    [workspace.tasks]
  );

  const trendData = useMemo(
    () =>
      workspace.history.slice(-rangeDays).map((pt) => ({
        date: pt.date.slice(5),
        score: pt.consistencyScore,
        minutes: pt.minutesLogged,
      })),
    [workspace.history, rangeDays]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of workspace.tasks) {
      map.set(t.category, (map.get(t.category) ?? 0) + Math.max(1, t.spentMinutes));
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [workspace.tasks]);

  const radarData = useMemo(
    () => [
      { metric: 'Task Done', value: metrics.taskCompletionRate },
      { metric: 'Time Honesty', value: metrics.timeHonestyRate },
      { metric: 'Habit Maker', value: metrics.habitMakerRate },
      { metric: 'Habit Clean', value: metrics.habitRemoverRate },
      { metric: 'Consistency', value: metrics.overallScore },
    ],
    [metrics]
  );

  const getHeatClass = (score: number) => {
    if (score >= 86) return 'bg-blue-600';
    if (score >= 72) return 'bg-blue-500';
    if (score >= 56) return 'bg-blue-300 dark:bg-blue-700';
    if (score >= 40) return 'bg-blue-200 dark:bg-blue-900';
    return 'bg-slate-200 dark:bg-slate-800';
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Visual Analytics</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Clear charts tracking honest time per task, consistency trends, and 16 weeks of streaks.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-subtle bg-surface p-1 self-start">
          <button
            type="button"
            onClick={() => setRangeDays(14)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              rangeDays === 14 ? 'bg-blue-600 text-white' : 'text-ink-secondary'
            }`}
          >
            14 days
          </button>
          <button
            type="button"
            onClick={() => setRangeDays(30)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              rangeDays === 30 ? 'bg-blue-600 text-white' : 'text-ink-secondary'
            }`}
          >
            30 days
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs text-ink-muted">Consistency Grade</p>
          <p className="font-mono-code text-2xl font-bold text-brand mt-1.5">
            {metrics.grade} · {metrics.overallScore}%
          </p>
        </div>
        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs text-ink-muted">Time Logged Today</p>
          <p className="font-mono-code text-2xl font-bold text-ink mt-1.5">
            {formatMinutesHuman(metrics.totalMinutesSpent)}
          </p>
        </div>
        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs text-ink-muted">Most Focused Task</p>
          <p className="text-sm font-semibold text-ink truncate mt-1.5">
            {metrics.topTask?.title ?? '—'}
          </p>
          <p className="text-xs font-mono-code text-brand mt-0.5">
            {metrics.topTask ? `${metrics.topTask.spentMinutes}m logged` : ''}
          </p>
        </div>
        <div className="rounded-2xl card-clean p-5">
          <p className="text-xs text-ink-muted">Least Time Spent</p>
          <p className="text-sm font-semibold text-ink truncate mt-1.5">
            {metrics.lowestTask?.title ?? '—'}
          </p>
          <p className="text-xs font-mono-code text-rose-600 dark:text-rose-400 mt-0.5">
            {metrics.lowestTask
              ? `Only ${metrics.lowestTask.spentMinutes}m / ${metrics.lowestTask.targetMinutes}m`
              : ''}
          </p>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Actual vs Target Minutes Per Task
            </h2>
            <p className="text-xs text-ink-muted">Compare real effort against your plan</p>
          </div>
          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={taskComparisonData} margin={{ top: 10, right: 12, left: -12, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} unit="m" />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="target" name="Target" fill="#CBD5E1" radius={[6, 6, 0, 0]} />
                <Bar dataKey="spent" name="Spent" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              {rangeDays}-Day Consistency Trend
            </h2>
            <p className="text-xs text-ink-muted">Dashed line shows the 80% consistency benchmark</p>
          </div>
          <div className="h-68 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -16, bottom: 10 }}>
                <defs>
                  <linearGradient id="blueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="date" tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fill: 'var(--ink-muted)', fontSize: 11 }} unit="%" />
                <Tooltip contentStyle={tooltipStyle} />
                <ReferenceLine y={80} stroke="#64748B" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="score"
                  name="Consistency %"
                  stroke="#2563EB"
                  strokeWidth={2.2}
                  fill="url(#blueGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-ink">Time by Category</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryBreakdown}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {categoryBreakdown.map((_, idx) => (
                      <Cell key={idx} fill={BLUE_SERIES[idx % BLUE_SERIES.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2 text-xs">
              {categoryBreakdown.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between rounded-xl bg-surface-raised px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-ink">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: BLUE_SERIES[idx % BLUE_SERIES.length] }}
                    />
                    {item.name}
                  </span>
                  <span className="font-mono-code font-semibold text-ink-secondary">{item.value}m</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-ink">Consistency Balance Radar</h2>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="var(--border-subtle)" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: 'var(--ink-secondary)', fontSize: 11 }} />
                <Radar
                  name="Score"
                  dataKey="value"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.22}
                />
                <Tooltip contentStyle={tooltipStyle} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* 16-Week Heatmap */}
      <div className="rounded-2xl card-clean p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              16-Week Consistency Heatmap
            </h2>
            <p className="text-xs text-ink-muted">Hover any square to view that day’s score</p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
            <span>Less</span>
            <span className="h-3 w-3 rounded-[3px] bg-slate-200 dark:bg-slate-800" />
            <span className="h-3 w-3 rounded-[3px] bg-blue-200 dark:bg-blue-900" />
            <span className="h-3 w-3 rounded-[3px] bg-blue-400" />
            <span className="h-3 w-3 rounded-[3px] bg-blue-600" />
            <span>More</span>
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="grid grid-flow-col grid-rows-7 gap-1.5 min-w-[640px]">
            {workspace.history.map((day) => (
              <div
                key={day.date}
                title={`${day.date} — ${day.consistencyScore}% · ${day.minutesLogged}m`}
                className={`h-4 w-full min-w-[16px] rounded-[4px] ${getHeatClass(
                  day.consistencyScore
                )}`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
