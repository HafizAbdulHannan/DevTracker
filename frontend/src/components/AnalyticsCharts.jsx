import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Flame,
  Layers,
  PieChart,
  Repeat,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatReminderLabel } from '../utils/reminders.js';

function MiniGauge({ value, color = '#2563eb', size = 56, strokeWidth = 5 }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - strokeWidth * 2) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  return (
    <div className="relative shrink-0 flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#e2e8f0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute font-mono-code text-xs font-bold text-slate-900">{pct}%</span>
    </div>
  );
}

export function AnalyticsCharts({ data, loading }) {
  const [range, setRange] = useState(14); // 7 | 14
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState(null);

  const scores = data?.scores || {
    overallPerformanceScore: 0,
    grade: 'D',
    gradeLabel: 'Needs Focus',
    permanentTasksScore: 0,
    permanentCompletedTotal: 0,
    permanentExpectedTotal: 0,
    permanentTasksCount: 0,
    habitConsistencyScore: 0,
    habitCheckins14d: 0,
    habitSlips14d: 0,
    bestHabitStreak: 0,
    taskSuccessRatio: 0,
    historicalTaskWins: 0,
    historicalTaskFails: 0,
    focusTimeScore: 0,
    currentStreakDays: 0,
    bestStreakDays: 0,
  };

  const trendSeries = useMemo(() => {
    const all = data?.dailyTrend || [];
    return range === 7 ? all.slice(-7) : all;
  }, [data, range]);

  const outcome = data?.outcomeDistribution || { completed: 0, active: 0, failed: 0, total: 0 };
  const weekdayPerformance = data?.weekdayPerformance || [];
  const categoryBreakdown = data?.categoryBreakdown || [];
  const permanentList = data?.permanentTasksBreakdown || [];

  // SVG Area/Line Graph geometry
  const chartW = 520;
  const chartH = 190;
  const padL = 34;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const linePoints = useMemo(() => {
    if (trendSeries.length === 0) return [];
    return trendSeries.map((pt, idx) => {
      const x =
        trendSeries.length === 1
          ? padL + plotW / 2
          : padL + (idx / (trendSeries.length - 1)) * plotW;
      const y = padT + plotH - (Math.max(0, Math.min(100, pt.score)) / 100) * plotH;
      return { ...pt, x, y, idx };
    });
  }, [trendSeries, plotW, plotH]);

  const polylineStr = linePoints.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPathStr =
    linePoints.length > 1
      ? `M ${linePoints[0].x} ${padT + plotH} L ${linePoints
          .map((p) => `${p.x} ${p.y}`)
          .join(' L ')} L ${linePoints[linePoints.length - 1].x} ${padT + plotH} Z`
      : '';

  const activeTrendPoint =
    hoveredTrendIdx !== null && linePoints[hoveredTrendIdx]
      ? linePoints[hoveredTrendIdx]
      : linePoints[linePoints.length - 1] || null;

  // Bar Chart max scale
  const maxBarValue = useMemo(() => {
    const maxVal = trendSeries.reduce(
      (m, d) => Math.max(m, d.tasksDone + d.habitsDone + d.tasksFailed),
      0
    );
    return Math.max(4, maxVal);
  }, [trendSeries]);

  const activeBarDay =
    hoveredBarIdx !== null && trendSeries[hoveredBarIdx]
      ? trendSeries[hoveredBarIdx]
      : trendSeries[trendSeries.length - 1] || null;

  // Weekday peak
  const maxWeekdayAvg = useMemo(
    () => Math.max(1, ...weekdayPerformance.map((w) => w.avgCompletions || 0)),
    [weekdayPerformance]
  );
  const peakWeekday = useMemo(() => {
    if (weekdayPerformance.length === 0) return null;
    return weekdayPerformance.reduce(
      (best, cur) => (cur.avgCompletions > (best?.avgCompletions ?? -1) ? cur : best),
      weekdayPerformance[0]
    );
  }, [weekdayPerformance]);

  // Task Outcome Donut segments
  const donutRadius = 46;
  const donutStroke = 14;
  const donutCirc = 2 * Math.PI * donutRadius;
  const totalOut = Math.max(1, outcome.total);
  const completedFrac = outcome.completed / totalOut;
  const activeFrac = outcome.active / totalOut;
  const failedFrac = outcome.failed / totalOut;

  const completedLen = completedFrac * donutCirc;
  const activeLen = activeFrac * donutCirc;
  const failedLen = failedFrac * donutCirc;

  return (
    <div className={`space-y-5 transition-opacity ${loading ? 'opacity-70' : 'opacity-100'}`}>
      {/* ROW 1: EXECUTIVE PERFORMANCE SCORECARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Overall Performance Score */}
        <div className="rounded-2xl card-clean p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-blue-600" />
                Overall Performance
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono-code text-3xl font-bold text-slate-900">
                  {scores.overallPerformanceScore}
                </span>
                <span className="text-xs font-mono-code text-slate-400">/ 100</span>
                <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 font-mono-code text-xs font-bold text-blue-700">
                  {scores.grade}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] font-medium text-blue-600">{scores.gradeLabel}</p>
            </div>
            <MiniGauge value={scores.overallPerformanceScore} color="#2563eb" size={56} />
          </div>

          {/* 4 Sub-score Micro Bars */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-slate-100 text-[10px]">
            {[
              { label: 'Success', val: scores.taskSuccessRatio },
              { label: 'Permanent', val: scores.permanentTasksScore },
              { label: 'Habits', val: scores.habitConsistencyScore },
              { label: 'Focus', val: scores.focusTimeScore },
            ].map((item) => (
              <div key={item.label} className="space-y-0.5">
                <div className="flex justify-between text-slate-500">
                  <span>{item.label}</span>
                  <span className="font-mono-code font-semibold text-slate-700">{item.val}%</span>
                </div>
                <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${item.val}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 2. Permanent Tasks Score */}
        <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Repeat className="h-3.5 w-3.5 text-blue-600" />
                Permanent Tasks Score
              </p>
              <p className="mt-1.5 font-mono-code text-3xl font-bold text-blue-600">
                {scores.permanentTasksScore}%
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {scores.permanentTasksCount} recurring{' '}
                {scores.permanentTasksCount === 1 ? 'task' : 'tasks'} tracked
              </p>
            </div>
            <MiniGauge value={scores.permanentTasksScore} color="#2563eb" size={56} />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>14-day adherence</span>
            <span className="font-mono-code font-semibold text-slate-800">
              {scores.permanentCompletedTotal} / {scores.permanentExpectedTotal} runs
            </span>
          </div>
        </div>

        {/* 3. Habit Consistency Score */}
        <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                Habit Consistency
              </p>
              <p className="mt-1.5 font-mono-code text-3xl font-bold text-slate-900">
                {scores.habitConsistencyScore}%
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Best streak:{' '}
                <strong className="font-mono-code text-blue-600">{scores.bestHabitStreak}d</strong>
              </p>
            </div>
            <MiniGauge value={scores.habitConsistencyScore} color="#0ea5e9" size={56} />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Last 14 days</span>
            <span className="font-mono-code font-semibold text-slate-800">
              {scores.habitCheckins14d} checked
              {scores.habitSlips14d > 0 ? (
                <span className="text-rose-600"> · {scores.habitSlips14d} slips</span>
              ) : null}
            </span>
          </div>
        </div>

        {/* 4. Win Ratio & Active Streak */}
        <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-blue-600" />
                Success Ratio &amp; Streak
              </p>
              <p className="mt-1.5 font-mono-code text-3xl font-bold text-emerald-600">
                {scores.taskSuccessRatio}%
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                <span className="font-mono-code font-semibold text-emerald-700">
                  {scores.historicalTaskWins}
                </span>{' '}
                completed ·{' '}
                <span className="font-mono-code font-semibold text-rose-600">
                  {scores.historicalTaskFails}
                </span>{' '}
                failed
              </p>
            </div>
            <MiniGauge value={scores.taskSuccessRatio} color="#10b981" size={56} />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Current streak</span>
            <span className="font-mono-code font-semibold text-blue-700">
              {scores.currentStreakDays}d active · {scores.bestStreakDays}d best
            </span>
          </div>
        </div>
      </section>

      {/* ROW 2: LINE/AREA PERFORMANCE GRAPH + GROUPED DAILY BAR CHART */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* LEFT: Performance & Consistency Area/Line Graph */}
        <div className="lg:col-span-6 rounded-2xl card-clean p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                Performance Trend Graph
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTrendPoint ? (
                  <>
                    <strong className="text-slate-700">{activeTrendPoint.label}</strong>:{' '}
                    <span className="font-mono-code font-semibold text-blue-600">
                      {activeTrendPoint.score}% score
                    </span>{' '}
                    · {activeTrendPoint.tasksDone} tasks · {activeTrendPoint.habitsDone} habits
                    {activeTrendPoint.tasksFailed > 0 ? (
                      <span className="text-rose-600"> · {activeTrendPoint.tasksFailed} failed</span>
                    ) : null}
                  </>
                ) : (
                  'Daily consistency score over time'
                )}
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              {[7, 14].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setRange(d);
                    setHoveredTrendIdx(null);
                    setHoveredBarIdx(null);
                  }}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                    range === d ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {d}D
                </button>
              ))}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-48 select-none"
              onMouseLeave={() => setHoveredTrendIdx(null)}
              role="img"
              aria-label="Daily performance trend line chart"
            >
              <defs>
                <linearGradient id="devtrackerAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Y-Axis Gridlines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = padT + plotH - (tick / 100) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : '3 3'}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 text-[9px] font-mono-code"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Area Fill + Trend Line */}
              {areaPathStr ? <path d={areaPathStr} fill="url(#devtrackerAreaFill)" /> : null}
              {polylineStr ? (
                <polyline
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylineStr}
                />
              ) : null}

              {/* Active Vertical Guide + Data Points */}
              {linePoints.map((pt, idx) => {
                const isHovered = activeTrendPoint?.date === pt.date;
                const showLabel =
                  range === 7 || idx === 0 || idx === linePoints.length - 1 || idx % 3 === 0;
                return (
                  <g
                    key={pt.date}
                    onMouseEnter={() => setHoveredTrendIdx(idx)}
                    className="cursor-pointer"
                  >
                    {isHovered ? (
                      <line
                        x1={pt.x}
                        y1={padT}
                        x2={pt.x}
                        y2={padT + plotH}
                        stroke="#93c5fd"
                        strokeDasharray="3 3"
                        strokeWidth="1.2"
                      />
                    ) : null}

                    {/* Invisible wide hover target */}
                    <rect
                      x={pt.x - 14}
                      y={padT}
                      width={28}
                      height={plotH}
                      fill="transparent"
                    />

                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 5 : 3}
                      fill={isHovered ? '#2563eb' : '#ffffff'}
                      stroke="#2563eb"
                      strokeWidth={isHovered ? 2.5 : 2}
                    />

                    {showLabel ? (
                      <text
                        x={pt.x}
                        y={chartH - 8}
                        textAnchor="middle"
                        className={`text-[9px] font-mono-code ${
                          isHovered ? 'fill-blue-700 font-semibold' : 'fill-slate-400'
                        }`}
                      >
                        {pt.label.replace(' ', '\u00A0')}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* RIGHT: Daily Activity Stacked Bar Chart */}
        <div className="lg:col-span-6 rounded-2xl card-clean p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                Daily Completions vs Failed (Bar Chart)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeBarDay ? (
                  <>
                    <strong className="text-slate-700">
                      {activeBarDay.weekday}, {activeBarDay.label}
                    </strong>
                    : <span className="font-mono-code text-blue-700 font-semibold">{activeBarDay.tasksDone}</span> tasks ·{' '}
                    <span className="font-mono-code text-sky-600 font-semibold">{activeBarDay.habitsDone}</span> habits ·{' '}
                    <span className="font-mono-code text-rose-600 font-semibold">{activeBarDay.tasksFailed}</span> failed
                  </>
                ) : (
                  'Hover any bar to inspect daily breakdown'
                )}
              </p>
            </div>

            <div className="flex items-center gap-2.5 text-[10px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" /> Tasks
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-sky-400" /> Habits
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> Failed
              </span>
            </div>
          </div>

          <div
            className="h-48 pt-3 flex items-end justify-between gap-1.5 sm:gap-2 border-b border-slate-200 pb-2"
            onMouseLeave={() => setHoveredBarIdx(null)}
          >
            {trendSeries.map((day, idx) => {
              const total = day.tasksDone + day.habitsDone + day.tasksFailed;
              const isSelected = activeBarDay?.date === day.date;
              const tasksH = (day.tasksDone / maxBarValue) * 100;
              const habitsH = (day.habitsDone / maxBarValue) * 100;
              const failedH = (day.tasksFailed / maxBarValue) * 100;

              return (
                <div
                  key={day.date}
                  onMouseEnter={() => setHoveredBarIdx(idx)}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                >
                  <span
                    className={`font-mono-code text-[9px] leading-none transition-opacity ${
                      total > 0 || isSelected
                        ? isSelected
                          ? 'text-blue-700 font-bold opacity-100'
                          : 'text-slate-400 opacity-80'
                        : 'opacity-0'
                    }`}
                  >
                    {total}
                  </span>

                  <div
                    className={`w-full max-w-[26px] flex-1 rounded-t-lg bg-slate-100/80 flex flex-col justify-end overflow-hidden transition-all ${
                      isSelected ? 'ring-2 ring-blue-300 ring-offset-1' : ''
                    }`}
                  >
                    {day.tasksFailed > 0 ? (
                      <div
                        className="w-full bg-rose-500 transition-all duration-300"
                        style={{ height: `${Math.max(6, failedH)}%` }}
                      />
                    ) : null}
                    {day.habitsDone > 0 ? (
                      <div
                        className="w-full bg-sky-400 transition-all duration-300"
                        style={{ height: `${Math.max(6, habitsH)}%` }}
                      />
                    ) : null}
                    {day.tasksDone > 0 ? (
                      <div
                        className="w-full bg-blue-600 transition-all duration-300"
                        style={{ height: `${Math.max(6, tasksH)}%` }}
                      />
                    ) : null}
                  </div>

                  <span
                    className={`font-mono-code text-[9px] leading-none ${
                      isSelected ? 'text-blue-700 font-semibold' : 'text-slate-400'
                    }`}
                  >
                    {range === 7 ? day.weekday : day.label.split(' ')[1]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ROW 3: DONUT CHART + CATEGORY PERFORMANCE BAR CHART + WEEKDAY PEAK BAR CHART */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
        {/* 1. Task Status Donut Chart */}
        <div className="lg:col-span-4 rounded-2xl card-clean p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <PieChart className="h-4 w-4 text-blue-600" />
              Task Status Distribution
            </h3>
            <span className="font-mono-code text-[11px] text-slate-400">
              {outcome.total} total
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="relative h-32 w-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r={donutRadius}
                  fill="none"
                  stroke="#f1f5f9"
                  strokeWidth={donutStroke}
                />
                {outcome.completed > 0 ? (
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth={donutStroke}
                    strokeDasharray={`${completedLen} ${donutCirc}`}
                    strokeDashoffset={0}
                  />
                ) : null}
                {outcome.active > 0 ? (
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth={donutStroke}
                    strokeDasharray={`${activeLen} ${donutCirc}`}
                    strokeDashoffset={-completedLen}
                  />
                ) : null}
                {outcome.failed > 0 ? (
                  <circle
                    cx="60"
                    cy="60"
                    r={donutRadius}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth={donutStroke}
                    strokeDasharray={`${failedLen} ${donutCirc}`}
                    strokeDashoffset={-(completedLen + activeLen)}
                  />
                ) : null}
              </svg>
              <div className="absolute text-center">
                <p className="font-mono-code text-xl font-bold text-slate-900 leading-none">
                  {outcome.total}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">Tasks</p>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 text-xs">
              {[
                {
                  label: 'Completed',
                  count: outcome.completed,
                  pct: Math.round(completedFrac * 100),
                  dot: 'bg-emerald-500',
                },
                {
                  label: 'Active / Queue',
                  count: outcome.active,
                  pct: Math.round(activeFrac * 100),
                  dot: 'bg-blue-600',
                },
                {
                  label: 'Failed',
                  count: outcome.failed,
                  pct: Math.round(failedFrac * 100),
                  dot: 'bg-rose-500',
                },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} />
                    {row.label}
                  </span>
                  <span className="font-mono-code font-semibold text-slate-900">
                    {row.count} <span className="text-slate-400 font-normal">({row.pct}%)</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2. Category Performance Horizontal Bar Chart */}
        <div className="lg:col-span-4 rounded-2xl card-clean p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-blue-600" />
              Category Performance
            </h3>
            <span className="text-[11px] text-slate-400">Win rate</span>
          </div>

          {categoryBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No categories tracked yet.</p>
          ) : (
            <div className="space-y-3">
              {categoryBreakdown.map((cat) => (
                <div key={cat.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {cat.category}{' '}
                      <span className="font-normal text-slate-400">({cat.totalTasks})</span>
                    </span>
                    <span className="font-mono-code text-[11px] text-slate-600">
                      <strong className="text-blue-700">{cat.successRate}%</strong> ·{' '}
                      {cat.historicalCompletions} done
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{ width: `${Math.max(4, cat.successRate)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Productivity by Weekday Bar Chart (Mon - Sun) */}
        <div className="md:col-span-2 lg:col-span-4 rounded-2xl card-clean p-5 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              Weekday Rhythm
            </h3>
            {peakWeekday && peakWeekday.avgCompletions > 0 ? (
              <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                Peak: {peakWeekday.label}
              </span>
            ) : null}
          </div>

          <div className="h-32 pt-2 flex items-end justify-between gap-2 border-b border-slate-100 pb-2">
            {weekdayPerformance.map((wd) => {
              const heightPct = Math.round(((wd.avgCompletions || 0) / maxWeekdayAvg) * 100);
              const isPeak = peakWeekday?.label === wd.label && wd.avgCompletions > 0;
              return (
                <div key={wd.label} className="flex-1 h-full flex flex-col items-center justify-end gap-1.5">
                  <span className="font-mono-code text-[9px] text-slate-500 leading-none">
                    {wd.avgCompletions}
                  </span>
                  <div className="w-full max-w-[28px] flex-1 rounded-t-lg bg-slate-100 flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-500 ${
                        isPeak ? 'bg-blue-600' : 'bg-blue-300'
                      }`}
                      style={{ height: `${wd.avgCompletions > 0 ? Math.max(10, heightPct) : 0}%` }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-semibold leading-none ${
                      isPeak ? 'text-blue-700' : 'text-slate-500'
                    }`}
                  >
                    {wd.label}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400">
            Average daily task &amp; habit completions per day of week (last 14 days).
          </p>
        </div>
      </section>

      {/* ROW 4: PERMANENT (RECURRING) TASKS SCORECARD BREAKDOWN */}
      <section className="rounded-2xl card-clean p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Repeat className="h-4 w-4 text-blue-600" />
              Permanent Tasks Consistency Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Individual 14-day score for every recurring task (Daily, Hourly, Weekdays, Mon → Mon, Weekly).
            </p>
          </div>
          <span className="rounded-full bg-blue-50 border border-blue-200 px-3 py-1 font-mono-code text-xs font-bold text-blue-700">
            Overall Permanent Score: {scores.permanentTasksScore}%
          </span>
        </div>

        {permanentList.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
            No permanent (recurring) tasks yet. Enable a Daily, Hourly, Weekdays, Mon → Mon, or Weekly reminder on any task to track its permanent score here.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {permanentList.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{item.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-medium text-slate-600">
                        {item.category}
                      </span>
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                        {item.taskType === 'daily' || item.scheduleType === 'daily-anytime'
                          ? 'Daily · Anytime'
                          : formatReminderLabel(item.reminder)}
                      </span>
                      {item.streak > 0 ? (
                        <span className="inline-flex items-center gap-0.5 font-mono-code font-semibold text-blue-600">
                          <Flame className="h-3 w-3" /> {item.streak}d
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono-code text-base font-bold text-blue-700">{item.score}%</p>
                    <p className="font-mono-code text-[10px] text-slate-500">
                      {item.completedDays}/{item.expectedDays}d
                      {item.failedDays > 0 ? (
                        <span className="text-rose-600"> · {item.failedDays} fail</span>
                      ) : null}
                    </p>
                  </div>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-500"
                    style={{ width: `${item.score}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
