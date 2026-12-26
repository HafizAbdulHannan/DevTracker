import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  CalendarRange,
  Clock,
  Flame,
  Layers,
  PieChart,
  Repeat,
  ShieldBan,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { formatReminderLabel } from '../utils/reminders.js';

function MiniGauge({ value, color = '#2563eb', size = 58, strokeWidth = 5 }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = (size - strokeWidth * 2) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;

  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-slate-200"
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

function formatMins(mins) {
  if (!mins || mins <= 0) return '0m';
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function AnalyticsCharts({ scope = 'tasks', data, loading }) {
  const [range, setRange] = useState(14); // 7 | 14
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState(null);

  const isSchedule = scope === 'schedule';
  const isAdopt = scope === 'adopt';
  const isLose = scope === 'lose';
  const isHabitScope = isAdopt || isLose;

  const scores = data?.scores || {
    overallPerformanceScore: 0,
    grade: 'D',
    gradeLabel: 'Needs Focus',
    permanentTasksScore: 0,
    permanentCompletedTotal: 0,
    permanentExpectedTotal: 0,
    permanentTasksCount: 0,
    taskSuccessRatio: 0,
    historicalTaskWins: 0,
    historicalTaskFails: 0,
    focusTimeScore: 0,
    totalMinutesSpent: 0,
    totalMinutesTarget: 0,
    consistencyScore: 0,
    checkins14d: 0,
    slips14d: 0,
    allTimeCheckins: 0,
    allTimeSlips: 0,
    cleanRatio: 0,
    avgTargetProgress: 0,
    bestHabitStreak: 0,
    currentStreakDays: 0,
    bestStreakDays: 0,
    totalItems: 0,
  };

  const trendSeries = useMemo(() => {
    const all = data?.dailyTrend || [];
    return range === 7 ? all.slice(-7) : all;
  }, [data, range]);

  const outcome = data?.outcomeDistribution || { completed: 0, active: 0, failed: 0, total: 0 };
  const weekdayPerformance = data?.weekdayPerformance || [];
  const categoryBreakdown = data?.categoryBreakdown || [];
  const secondaryBreakdown = data?.secondaryBreakdown || [];
  const permanentList = data?.permanentTasksBreakdown || [];
  const habitsList = data?.habitsBreakdown || [];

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
      const y = padT + plotH - (Math.max(0, Math.min(100, pt.score || 0)) / 100) * plotH;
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

  // Bar Chart scale
  const maxBarValue = useMemo(() => {
    const maxVal = trendSeries.reduce(
      (m, d) => Math.max(m, (d.primaryDone || 0) + (d.failed || 0)),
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

  // Donut Chart geometry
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

  const donutLabels = isAdopt
    ? {
        title: 'Habit Target Progress',
        centerLabel: 'Habits',
        c1: 'Goal Reached',
        c2: 'Active Streak',
        c3: 'Needs Start',
      }
    : isLose
    ? {
        title: '14-Day Clean vs Slips',
        centerLabel: 'Slots',
        c1: 'Clean Days',
        c2: 'Unlogged',
        c3: 'Slips Logged',
      }
    : isSchedule
    ? {
        title: 'Schedule Status Split',
        centerLabel: 'Blocks',
        c1: 'Completed',
        c2: 'Active / Planned',
        c3: 'Failed',
      }
    : {
        title: 'Task Status Distribution',
        centerLabel: 'Tasks',
        c1: 'Completed',
        c2: 'Active / Queue',
        c3: 'Failed',
      };

  const primaryBarLabel = isAdopt
    ? 'Check-ins'
    : isLose
    ? 'Clean Days'
    : isSchedule
    ? 'Blocks Done'
    : 'Tasks Done';
  const failBarLabel = isLose ? 'Slips' : 'Failed';

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-label="Loading analytics">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="rounded-2xl card-clean p-6 space-y-4">
              <div className="h-3.5 w-28 rounded dt-skeleton" />
              <div className="h-9 w-24 rounded-lg dt-skeleton" />
              <div className="h-2 w-full rounded-full dt-skeleton" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
            <div className="h-4 w-44 rounded dt-skeleton" />
            <div className="h-48 w-full rounded-xl dt-skeleton" />
          </div>
          <div className="lg:col-span-6 rounded-2xl card-clean p-6 space-y-4">
            <div className="h-4 w-44 rounded dt-skeleton" />
            <div className="h-48 w-full rounded-xl dt-skeleton" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`space-y-6 dt-reveal transition-opacity ${loading ? 'opacity-65' : 'opacity-100'}`}>
      {/* ROW 1: SCOPED EXECUTIVE SCORECARDS */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Card 1: Overall Scope Score */}
        <div className="rounded-2xl card-clean p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-blue-600" />
                {isSchedule
                  ? 'Schedule Score'
                  : isAdopt
                  ? 'Adopt Score'
                  : isLose
                  ? 'Clean Discipline'
                  : 'Tasks Score'}
              </p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-mono-code text-3xl font-bold text-slate-900">
                  {scores.overallPerformanceScore}
                </span>
                <span className="text-xs font-mono-code text-slate-500">/ 100</span>
                <span className="font-mono-code text-xs font-bold text-blue-600">
                  {scores.grade}
                </span>
              </div>
            </div>
            <MiniGauge value={scores.overallPerformanceScore} color="#2563eb" size={58} />
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-slate-100 text-[10px]">
            {(isHabitScope
              ? isLose
                ? [
                    { label: 'Consistency', val: scores.consistencyScore },
                    { label: 'Clean Ratio', val: scores.cleanRatio },
                    { label: 'Goal Avg', val: scores.avgTargetProgress },
                    { label: 'Tracked', val: Math.min(100, scores.totalItems * 20), raw: `${scores.totalItems}` },
                  ]
                : [
                    { label: '14d Rate', val: scores.consistencyScore },
                    { label: 'Goal Avg', val: scores.avgTargetProgress },
                  ]
              : [
                  { label: 'Success', val: scores.taskSuccessRatio },
                  { label: isSchedule ? 'Adherence' : 'Recurring', val: scores.permanentTasksScore },
                  { label: 'Focus', val: scores.focusTimeScore },
                  {
                    label: isSchedule ? 'Blocks' : 'Tasks',
                    val: Math.min(100, scores.totalItems * 10),
                    raw: `${scores.totalItems}`,
                  },
                ]
            ).map((item) => (
              <div key={item.label} className="space-y-0.5">
                <div className="flex justify-between text-slate-500">
                  <span>{item.label}</span>
                  <span className="font-mono-code font-semibold text-slate-700">
                    {item.raw ?? `${item.val}%`}
                  </span>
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

        {/* Card 2: Recurring / Adherence / Check-ins */}
        {isHabitScope ? (
          <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  {isAdopt ? (
                    <Sparkles className="h-3.5 w-3.5 text-blue-600" />
                  ) : (
                    <ShieldBan className="h-3.5 w-3.5 text-blue-600" />
                  )}
                  {isAdopt ? '14-Day Consistency' : 'Slip-Free Ratio'}
                </p>
                <p className="mt-1.5 font-mono-code text-3xl font-bold text-blue-600">
                  {isAdopt ? scores.consistencyScore : scores.cleanRatio}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {scores.totalItems} {isAdopt ? 'adopt' : 'lose'}{' '}
                  {scores.totalItems === 1 ? 'habit' : 'habits'} tracked
                </p>
              </div>
              <MiniGauge
                value={isAdopt ? scores.consistencyScore : scores.cleanRatio}
                color="#2563eb"
                size={56}
              />
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Last 14 days</span>
              <span className="font-mono-code font-semibold text-slate-800">
                {scores.checkins14d} {isAdopt ? 'check-ins' : 'clean'}
                {isLose ? (
                  <span className="text-rose-600"> · {scores.slips14d} slips</span>
                ) : null}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  {isSchedule ? (
                    <CalendarRange className="h-3.5 w-3.5 text-blue-600" />
                  ) : (
                    <Repeat className="h-3.5 w-3.5 text-blue-600" />
                  )}
                  {isSchedule ? 'Schedule Adherence' : 'Permanent Tasks Score'}
                </p>
                <p className="mt-1.5 font-mono-code text-3xl font-bold text-blue-600">
                  {scores.permanentTasksScore}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {scores.permanentTasksCount}{' '}
                  {isSchedule ? 'scheduled blocks' : 'recurring tasks'} tracked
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
        )}

        {/* Card 3: Focus Time OR Target Progress */}
        {isHabitScope ? (
          <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-blue-600" />
                  Avg Target Goal Progress
                </p>
                <p className="mt-1.5 font-mono-code text-3xl font-bold text-slate-900">
                  {scores.avgTargetProgress}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  All-time:{' '}
                  <strong className="font-mono-code text-blue-600">
                    {scores.allTimeCheckins}
                  </strong>{' '}
                  {isAdopt ? 'completions' : 'clean days'}
                </p>
              </div>
              <MiniGauge value={scores.avgTargetProgress} color="#2563eb" size={58} />
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>{isLose ? 'All-time slips' : 'Best habit streak'}</span>
              <span
                className={`font-mono-code font-semibold ${
                  isLose && scores.allTimeSlips > 0 ? 'text-rose-600' : 'text-slate-800'
                }`}
              >
                {isLose ? `${scores.allTimeSlips} slips` : `${scores.bestHabitStreak} days`}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-blue-600" />
                  {isSchedule ? 'Scheduled Focus Time' : 'Focus Time Ratio'}
                </p>
                <p className="mt-1.5 font-mono-code text-3xl font-bold text-slate-900">
                  {scores.focusTimeScore}%
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Logged:{' '}
                  <strong className="font-mono-code text-blue-600">
                    {formatMins(scores.totalMinutesSpent)}
                  </strong>
                </p>
              </div>
              <MiniGauge value={scores.focusTimeScore} color="#2563eb" size={58} />
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>Total planned goal</span>
              <span className="font-mono-code font-semibold text-slate-800">
                {formatMins(scores.totalMinutesTarget)}
              </span>
            </div>
          </div>
        )}

        {/* Card 4: Success Ratio & Active Streak */}
        <div className="rounded-2xl card-clean p-5 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-blue-600" />
                {isHabitScope ? 'Best Habit Streak' : 'Success Ratio & Streak'}
              </p>
              <p className="mt-1.5 font-mono-code text-3xl font-bold text-emerald-600">
                {isHabitScope ? `${scores.bestHabitStreak}d` : `${scores.taskSuccessRatio}%`}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                {isHabitScope ? (
                  <>
                    <span className="font-mono-code font-semibold text-emerald-700">
                      {scores.currentStreakDays}d
                    </span>{' '}
                    active run ·{' '}
                    <span className="font-mono-code font-semibold text-blue-700">
                      {scores.bestStreakDays}d
                    </span>{' '}
                    14d peak
                  </>
                ) : (
                  <>
                    <span className="font-mono-code font-semibold text-emerald-700">
                      {scores.historicalTaskWins}
                    </span>{' '}
                    completed ·{' '}
                    <span className="font-mono-code font-semibold text-rose-600">
                      {scores.historicalTaskFails}
                    </span>{' '}
                    failed
                  </>
                )}
              </p>
            </div>
            <MiniGauge
              value={isHabitScope ? scores.consistencyScore : scores.taskSuccessRatio}
              color="#10b981"
              size={56}
            />
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Current streak</span>
            <span className="font-mono-code font-semibold text-blue-700">
              {scores.currentStreakDays}d active · {scores.bestStreakDays}d best
            </span>
          </div>
        </div>
      </section>

      {/* ROW 2: LINE/AREA TREND GRAPH + DAILY BAR CHART */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl card-clean p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-blue-600" />
                {isSchedule
                  ? 'Schedule Adherence Trend'
                  : isAdopt
                  ? 'Adopt Consistency Trend'
                  : isLose
                  ? 'Clean Discipline Trend'
                  : 'Tasks Performance Trend'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTrendPoint ? (
                  <>
                    <strong className="text-slate-700">{activeTrendPoint.label}</strong>:{' '}
                    <span className="font-mono-code font-semibold text-blue-600">
                      {activeTrendPoint.score}% score
                    </span>{' '}
                    · {activeTrendPoint.primaryDone} {primaryBarLabel.toLowerCase()}
                    {activeTrendPoint.failed > 0 ? (
                      <span className="text-rose-600">
                        {' '}
                        · {activeTrendPoint.failed} {failBarLabel.toLowerCase()}
                      </span>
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
              className="w-full h-44 sm:h-52 lg:h-56 select-none"
              onMouseLeave={() => setHoveredTrendIdx(null)}
              role="img"
              aria-label="Daily performance trend line chart"
            >
              <defs>
                <linearGradient id={`areaFill-${scope}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2563eb" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
                </linearGradient>
              </defs>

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

              {areaPathStr ? <path d={areaPathStr} fill={`url(#areaFill-${scope})`} /> : null}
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

                    <rect x={pt.x - 14} y={padT} width={28} height={plotH} fill="transparent" />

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

        {/* RIGHT: Daily Bar Chart */}
        <div className="lg:col-span-6 rounded-2xl card-clean p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                {isAdopt
                  ? 'Daily Adopt Check-ins (Bar Chart)'
                  : isLose
                  ? 'Daily Clean Days vs Slips'
                  : isSchedule
                  ? 'Daily Scheduled Blocks vs Failed'
                  : 'Daily Tasks Completed vs Failed'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeBarDay ? (
                  <>
                    <strong className="text-slate-700">
                      {activeBarDay.weekday}, {activeBarDay.label}
                    </strong>
                    :{' '}
                    <span className="font-mono-code text-blue-700 font-semibold">
                      {activeBarDay.primaryDone}
                    </span>{' '}
                    {primaryBarLabel.toLowerCase()}
                    {!isAdopt ? (
                      <>
                        {' · '}
                        <span className="font-mono-code text-rose-600 font-semibold">
                          {activeBarDay.failed}
                        </span>{' '}
                        {failBarLabel.toLowerCase()}
                      </>
                    ) : null}
                  </>
                ) : (
                  'Hover any bar to inspect daily records'
                )}
              </p>
            </div>

            <div className="flex items-center gap-2.5 text-[10px] font-medium text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" /> {primaryBarLabel}
              </span>
              {!isAdopt ? (
                <span className="inline-flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-xs bg-rose-500" /> {failBarLabel}
                </span>
              ) : null}
            </div>
          </div>

          <div
            className="h-44 sm:h-52 lg:h-56 pt-3 flex items-end justify-between gap-1 sm:gap-2 border-b border-slate-200 pb-2"
            onMouseLeave={() => setHoveredBarIdx(null)}
          >
            {trendSeries.map((day, idx) => {
              const total = (day.primaryDone || 0) + (day.failed || 0);
              const isSelected = activeBarDay?.date === day.date;
              const primaryH = ((day.primaryDone || 0) / maxBarValue) * 100;
              const failedH = ((day.failed || 0) / maxBarValue) * 100;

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
                    {day.failed > 0 ? (
                      <div
                        className="w-full bg-rose-500 transition-all duration-300"
                        style={{ height: `${Math.max(6, failedH)}%` }}
                      />
                    ) : null}
                    {day.primaryDone > 0 ? (
                      <div
                        className="w-full bg-blue-600 transition-all duration-300"
                        style={{ height: `${Math.max(6, primaryH)}%` }}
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

      {/* ROW 3: DONUT + SECONDARY BREAKDOWN (TYPES / SCOPES / HABIT SUMMARY) + WEEKDAY RHYTHM */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-5">
        {/* 1. Donut Chart */}
        <div className="lg:col-span-4 rounded-2xl card-clean p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <PieChart className="h-4 w-4 text-blue-600" />
              {donutLabels.title}
            </h3>
            <span className="font-mono-code text-[11px] text-slate-400">
              {outcome.total} total
            </span>
          </div>

          <div className="flex flex-col min-[380px]:flex-row items-center gap-4 sm:gap-5">
            <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0 flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="h-28 w-28 sm:h-32 sm:w-32 -rotate-90" aria-hidden="true">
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
                <p className="text-[10px] text-slate-400 mt-0.5">{donutLabels.centerLabel}</p>
              </div>
            </div>

            <div className="w-full flex-1 space-y-2.5 text-xs">
              {[
                {
                  label: donutLabels.c1,
                  count: outcome.completed,
                  pct: Math.round(completedFrac * 100),
                  dot: 'bg-emerald-500',
                },
                {
                  label: donutLabels.c2,
                  count: outcome.active,
                  pct: Math.round(activeFrac * 100),
                  dot: 'bg-blue-600',
                },
                {
                  label: donutLabels.c3,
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

        {/* 2. Middle Card: Task Types / Schedule Scopes / Top Habit Streaks */}
        <div className="lg:col-span-4 rounded-2xl card-clean p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-blue-600" />
              {isSchedule
                ? 'By Schedule Horizon'
                : isHabitScope
                ? isAdopt
                  ? 'Top Adopt Habits'
                  : 'Habit Resistance Rates'
                : 'By Task Type & Category'}
            </h3>
            <span className="text-[11px] text-slate-400">
              {isLose ? 'Clean rate' : 'Win rate'}
            </span>
          </div>

          {isHabitScope ? (
            habitsList.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No {isAdopt ? 'adopt' : 'lose'} habits added yet.
              </p>
            ) : (
              <div className="space-y-3">
                {habitsList.slice(0, 5).map((h) => {
                  const pct = isLose ? h.cleanRatio : h.consistency14d;
                  return (
                    <div key={h.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-semibold text-slate-800 truncate">{h.name}</span>
                        <span className="font-mono-code text-[11px] text-slate-600 shrink-0">
                          <strong className="text-blue-700">{pct}%</strong> · {h.streakDays}d
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isLose && h.slip14 > 0 ? 'bg-rose-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-3">
              {secondaryBreakdown.every((s) => s.count === 0) ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  No {isSchedule ? 'schedules' : 'tasks'} recorded yet.
                </p>
              ) : (
                secondaryBreakdown.map((item) => (
                  <div key={item.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <span>{item.label}</span>
                        <span className="font-normal text-slate-400">({item.count})</span>
                        {Array.isArray(item.colors) && item.colors.length > 0 ? (
                          <span className="inline-flex items-center gap-0.5 ml-1">
                            {item.colors.map((c) => (
                              <span
                                key={c}
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono-code text-[11px] text-slate-600">
                        <strong className="text-blue-700">{item.successRate}%</strong>
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-600 transition-all duration-500"
                        style={{ width: `${item.count > 0 ? Math.max(4, item.successRate) : 0}%` }}
                      />
                    </div>
                  </div>
                ))
              )}

              {categoryBreakdown.length > 0 ? (
                <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {categoryBreakdown.slice(0, 5).map((cat) => (
                    <span
                      key={cat.category}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                    >
                      {cat.category}:{' '}
                      <strong className="font-mono-code text-blue-700">{cat.successRate}%</strong>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* 3. Weekday Rhythm */}
        <div className="md:col-span-2 lg:col-span-4 rounded-2xl card-clean p-5 space-y-4 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <BarChart3 className="h-4 w-4 text-blue-600" />
              Weekday Rhythm
            </h3>
            {peakWeekday && peakWeekday.avgCompletions > 0 ? (
              <span className="text-xs font-semibold text-blue-600">
                Peak {peakWeekday.label}
              </span>
            ) : null}
          </div>

          <div className="h-32 pt-2 flex items-end justify-between gap-2 border-b border-slate-100 pb-2">
            {weekdayPerformance.map((wd) => {
              const heightPct = Math.round(((wd.avgCompletions || 0) / maxWeekdayAvg) * 100);
              const isPeak = peakWeekday?.label === wd.label && wd.avgCompletions > 0;
              return (
                <div
                  key={wd.label}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1.5"
                >
                  <span className="font-mono-code text-[9px] text-slate-500 leading-none">
                    {wd.avgCompletions}
                  </span>
                  <div className="w-full max-w-[28px] flex-1 rounded-t-lg bg-slate-100 flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-500 ${
                        isPeak ? 'bg-blue-600' : 'bg-blue-300'
                      }`}
                      style={{
                        height: `${wd.avgCompletions > 0 ? Math.max(10, heightPct) : 0}%`,
                      }}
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
            Average daily {primaryBarLabel.toLowerCase()} per day of week (last 14 days).
          </p>
        </div>
      </section>

      {/* ROW 4: DETAILED PER-ITEM BREAKDOWN */}
      {isHabitScope ? (
        <section className="rounded-2xl card-clean p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                {isAdopt ? (
                  <Sparkles className="h-4 w-4 text-blue-600" />
                ) : (
                  <ShieldBan className="h-4 w-4 text-blue-600" />
                )}
                {isAdopt ? 'Adopt Habits Scorecards' : 'Lose Habits Resistance Scorecards'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isAdopt
                  ? 'Streaks, target progress, and 14-day consistency for every positive habit you are building.'
                  : 'Clean streaks, slips logged, triggers, and replacements for every bad habit you are quitting.'}
              </p>
            </div>
            <span className="font-mono-code text-xs font-bold text-blue-600">
              {isAdopt ? `${scores.consistencyScore}%` : `${scores.cleanRatio}% clean`}
            </span>
          </div>

          {habitsList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              No {isAdopt ? 'Adopt' : 'Lose'} habits found yet. Add one in the{' '}
              <strong>{isAdopt ? 'Adopt' : 'Lose'}</strong> tab to see full analytics here.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
              {habitsList.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">{item.name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono-code font-semibold text-blue-700">
                          {item.streakDays}d / {item.targetDays}d goal
                        </span>
                        <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono-code text-slate-600">
                          Best: {item.bestStreak}d
                        </span>
                        {isLose && item.totalSlips > 0 ? (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 font-mono-code font-semibold text-rose-700">
                            {item.totalSlips} slip{item.totalSlips === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </div>
                      {isLose && (item.trigger || item.replacement) ? (
                        <p className="mt-1 text-[10px] text-slate-500 truncate">
                          {item.trigger ? `Trigger: ${item.trigger}` : ''}
                          {item.trigger && item.replacement ? ' → ' : ''}
                          {item.replacement ? `Swap: ${item.replacement}` : ''}
                        </p>
                      ) : null}
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-code text-sm font-bold text-blue-700">
                        {isLose ? item.cleanRatio : item.consistency14d}%
                      </p>
                      <p className="font-mono-code text-[10px] text-slate-400">
                        {item.done14}/14d
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-500"
                      style={{ width: `${Math.max(4, item.progressPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl card-clean p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                {isSchedule ? (
                  <CalendarRange className="h-4 w-4 text-blue-600" />
                ) : (
                  <Repeat className="h-4 w-4 text-blue-600" />
                )}
                {isSchedule
                  ? 'Scheduled Blocks Consistency Breakdown'
                  : 'Permanent Tasks Consistency Breakdown'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {isSchedule
                  ? '14-day adherence score, color tag, and time slot for each item created in Create Schedule.'
                  : 'Individual 14-day score for every recurring task (Daily, Hourly, Weekdays, Weekly, Custom).'}
              </p>
            </div>
            <span className="font-mono-code text-xs font-bold text-blue-600">
              {scores.permanentTasksScore}%
            </span>
          </div>

          {permanentList.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              {isSchedule
                ? 'No schedule blocks created yet. Go to Tasks → Create Schedule to build your color-coded Daily, Weekly, Monthly, or Yearly schedule.'
                : 'No recurring tasks yet. Create a Daily Routine Task or enable a recurring reminder on any task to track its permanent score here.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3">
              {permanentList.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {isSchedule ? (
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: item.scheduleColor || '#2563eb' }}
                          />
                        ) : null}
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {item.title}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-medium text-slate-600">
                          {item.category}
                        </span>
                        {isSchedule ? (
                          <>
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700 capitalize">
                              {item.scheduleScope}
                            </span>
                            {item.startTime ? (
                              <span className="font-mono-code text-slate-500">
                                {item.startTime}
                                {item.endTime ? `–${item.endTime}` : ''}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                            {item.taskType === 'daily' || item.scheduleType === 'daily-anytime'
                              ? 'Daily · Anytime'
                              : formatReminderLabel(item.reminder)}
                          </span>
                        )}
                        {item.streak > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-mono-code font-semibold text-blue-600">
                            <Flame className="h-3 w-3" /> {item.streak}d
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="font-mono-code text-sm font-bold text-blue-700">
                        {item.score}%
                      </p>
                      <p className="font-mono-code text-[10px] text-slate-400">
                        {item.completedDays}/{item.expectedDays} runs
                      </p>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(4, item.score)}%`,
                        backgroundColor: isSchedule ? item.scheduleColor || '#2563eb' : '#2563eb',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
