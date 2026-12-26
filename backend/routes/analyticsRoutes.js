import { Router } from 'express';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';
import { evaluateReminderOnDate, taskAppliesToDayBackend } from '../utils/reminderRules.js';

const router = Router();

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FIRST_DAYS = [1, 2, 3, 4, 5, 6, 0];
const PERMANENT_TYPES = ['daily', 'interval', 'weekdays', 'mon-to-mon', 'weekly', 'custom'];
const VALID_SCOPES = new Set(['tasks', 'schedule', 'adopt', 'lose']);

function getTaskStatus(task) {
  if (task?.status === 'failed') return 'failed';
  if (task?.status === 'completed' || task?.completed) return 'completed';
  return 'active';
}

function isPermanentTask(task) {
  return (
    task?.taskType === 'daily' ||
    Boolean(task?.schedule?.isScheduled) ||
    Boolean(task?.reminder?.enabled && PERMANENT_TYPES.includes(task.reminder.type))
  );
}

function permanentTaskAppliesToDate(task, isoDate) {
  if (task?.taskType === 'daily') return true;
  if (task?.schedule?.isScheduled) return taskAppliesToDayBackend(task, isoDate);
  if (!task?.reminder?.enabled) return false;
  return evaluateReminderOnDate(task, task.reminder, isoDate).matches;
}

function computeGrade(score) {
  if (score >= 90) return { grade: 'A+', label: 'Elite Consistency' };
  if (score >= 80) return { grade: 'A', label: 'Strong Momentum' };
  if (score >= 70) return { grade: 'B+', label: 'Solid Progress' };
  if (score >= 55) return { grade: 'B', label: 'Steady Pace' };
  if (score >= 40) return { grade: 'C', label: 'Building Rhythm' };
  return { grade: 'D', label: 'Needs Focus' };
}

function parseSlotDurationMinutes(startTime, endTime) {
  const m1 = String(startTime || '').match(/^(\d{2}):(\d{2})$/);
  const m2 = String(endTime || '').match(/^(\d{2}):(\d{2})$/);
  if (!m1 || !m2) return 0;
  const s = Number(m1[1]) * 60 + Number(m1[2]);
  const e = Number(m2[1]) * 60 + Number(m2[2]);
  return e > s ? e - s : 0;
}

function buildLast14Days(today) {
  const list = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const iso = formatLocalDateISO(d);
    const weekday = d.getDay();
    const shortLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    list.push({ iso, weekday, shortLabel, dayName: DAY_NAMES[weekday] });
  }
  return list;
}

function computeStreaksFromTrend(dailyTrend, todayISO, countField) {
  let currentStreakDays = 0;
  for (let i = dailyTrend.length - 1; i >= 0; i -= 1) {
    if ((dailyTrend[i][countField] || 0) > 0) {
      currentStreakDays += 1;
    } else if (dailyTrend[i].date === todayISO) {
      continue;
    } else {
      break;
    }
  }

  let bestStreakDays = 0;
  let running = 0;
  for (const day of dailyTrend) {
    if ((day[countField] || 0) > 0) {
      running += 1;
      bestStreakDays = Math.max(bestStreakDays, running);
    } else {
      running = 0;
    }
  }
  return { currentStreakDays, bestStreakDays };
}

function buildTaskOrScheduleAnalytics(scopedTasks, last14Days, todayISO, isScheduleMode) {
  const dailyTrend = last14Days.map((day) => {
    const applicable = scopedTasks.filter((t) => taskAppliesToDayBackend(t, day.iso));
    const done = applicable.filter((t) => (t.completedDates || []).includes(day.iso)).length;
    const failed = applicable.filter(
      (t) => !(t.completedDates || []).includes(day.iso) && (t.failedDates || []).includes(day.iso)
    ).length;
    const pending = Math.max(0, applicable.length - done - failed);
    const rate = applicable.length > 0 ? Math.round((done / applicable.length) * 100) : 0;

    return {
      date: day.iso,
      label: day.shortLabel,
      weekday: day.dayName,
      scheduled: applicable.length,
      primaryDone: done,
      secondaryDone: 0,
      failed,
      pending,
      totalCompletions: done,
      successRatio: rate,
      score: rate,
    };
  });

  // Recurring / scheduled adherence breakdown
  const permanentTasks = isScheduleMode ? scopedTasks : scopedTasks.filter(isPermanentTask);
  let permanentCompletedTotal = 0;
  let permanentExpectedTotal = 0;

  const permanentTasksBreakdown = permanentTasks.map((task) => {
    let expectedDays = 0;
    let completedDays = 0;
    let failedDays = 0;
    const createdISO = task.createdAt ? String(task.createdAt).slice(0, 10) : '';

    for (const day of last14Days) {
      if (createdISO && day.iso < createdISO && !isScheduleMode) continue;
      if (!permanentTaskAppliesToDate(task, day.iso)) continue;
      expectedDays += 1;
      if ((task.completedDates || []).includes(day.iso)) completedDays += 1;
      else if ((task.failedDates || []).includes(day.iso)) failedDays += 1;
    }

    permanentCompletedTotal += completedDays;
    permanentExpectedTotal += expectedDays;

    let streak = 0;
    const compSet = new Set(task.completedDates || []);
    for (let i = last14Days.length - 1; i >= 0; i -= 1) {
      const day = last14Days[i];
      if (createdISO && day.iso < createdISO && !isScheduleMode) break;
      if (!permanentTaskAppliesToDate(task, day.iso)) continue;
      if (compSet.has(day.iso)) {
        streak += 1;
      } else if (day.iso === todayISO) {
        continue;
      } else {
        break;
      }
    }

    const score = expectedDays > 0 ? Math.round((completedDays / expectedDays) * 100) : 0;
    return {
      id: String(task._id),
      title: task.title,
      category: task.category,
      taskType: task.taskType || 'timed',
      priority: task.priority || 'medium',
      scheduleType: task.taskType === 'daily' ? 'daily-anytime' : task.reminder?.type || 'daily',
      reminder: task.reminder,
      scheduleScope: task.schedule?.scope || 'daily',
      scheduleColor: task.schedule?.color || '#2563eb',
      startTime: task.schedule?.startTime || '',
      endTime: task.schedule?.endTime || '',
      completedDays,
      failedDays,
      expectedDays,
      streak,
      score,
    };
  });

  const permanentTasksScore =
    permanentExpectedTotal > 0
      ? Math.round((permanentCompletedTotal / permanentExpectedTotal) * 100)
      : 0;

  // Outcome distribution
  const completedCount = scopedTasks.filter((t) => getTaskStatus(t) === 'completed').length;
  const failedCount = scopedTasks.filter((t) => getTaskStatus(t) === 'failed').length;
  const activeCount = scopedTasks.filter((t) => getTaskStatus(t) === 'active').length;

  const historicalTaskWins = scopedTasks.reduce(
    (sum, t) => sum + (t.completedDates || []).length,
    0
  );
  const historicalTaskFails = scopedTasks.reduce(
    (sum, t) => sum + (t.failedDates || []).length,
    0
  );
  const historicalDecided = historicalTaskWins + historicalTaskFails;
  const taskSuccessRatio =
    historicalDecided > 0
      ? Math.round((historicalTaskWins / historicalDecided) * 100)
      : scopedTasks.length > 0
      ? Math.round((completedCount / scopedTasks.length) * 100)
      : 0;

  // Focus / planned time
  const totalMinutesSpent = scopedTasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);
  const totalMinutesTarget = scopedTasks.reduce(
    (sum, t) =>
      sum +
      (Number(t.targetMinutes) ||
        (isScheduleMode
          ? parseSlotDurationMinutes(t.schedule?.startTime, t.schedule?.endTime)
          : 0)),
    0
  );
  const focusTimeScore =
    totalMinutesTarget > 0
      ? Math.min(100, Math.round((totalMinutesSpent / totalMinutesTarget) * 100))
      : 0;

  // Weighted overall score for this scope
  const overallPerformanceScore =
    scopedTasks.length === 0
      ? 0
      : Math.round(
          taskSuccessRatio * 0.45 + permanentTasksScore * 0.35 + focusTimeScore * 0.2
        );
  const gradeInfo = computeGrade(overallPerformanceScore);
  const { currentStreakDays, bestStreakDays } = computeStreaksFromTrend(
    dailyTrend,
    todayISO,
    'primaryDone'
  );

  // Category Breakdown
  const categoryMap = new Map();
  for (const task of scopedTasks) {
    const cat = task.category || 'Coding';
    if (!categoryMap.has(cat)) {
      categoryMap.set(cat, {
        category: cat,
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        activeTasks: 0,
        historicalCompletions: 0,
        spentMinutes: 0,
        targetMinutes: 0,
      });
    }
    const entry = categoryMap.get(cat);
    const st = getTaskStatus(task);
    entry.totalTasks += 1;
    if (st === 'completed') entry.completedTasks += 1;
    else if (st === 'failed') entry.failedTasks += 1;
    else entry.activeTasks += 1;
    entry.historicalCompletions += (task.completedDates || []).length;
    entry.spentMinutes += Number(task.spentMinutes) || 0;
    entry.targetMinutes += Number(task.targetMinutes) || 0;
  }

  const categoryBreakdown = Array.from(categoryMap.values())
    .map((c) => {
      const decided = c.historicalCompletions + c.failedTasks;
      const rate =
        decided > 0
          ? Math.round((c.historicalCompletions / decided) * 100)
          : c.totalTasks > 0
          ? Math.round((c.completedTasks / c.totalTasks) * 100)
          : 0;
      return { ...c, successRate: rate };
    })
    .sort((a, b) => b.historicalCompletions - a.historicalCompletions || b.totalTasks - a.totalTasks);

  // Breakdown by Task Type (for Tasks tab) OR Schedule Scope (Daily/Weekly/Monthly/Yearly for Schedule tab)
  const secondaryBreakdown = isScheduleMode
    ? ['daily', 'weekly', 'monthly', 'yearly'].map((sc) => {
        const subset = scopedTasks.filter((t) => (t.schedule?.scope || 'daily') === sc);
        const wins = subset.reduce((s, t) => s + (t.completedDates || []).length, 0);
        const fails = subset.reduce((s, t) => s + (t.failedDates || []).length, 0);
        const completed = subset.filter((t) => getTaskStatus(t) === 'completed').length;
        const decided = wins + fails;
        const rate =
          decided > 0
            ? Math.round((wins / decided) * 100)
            : subset.length > 0
            ? Math.round((completed / subset.length) * 100)
            : 0;
        const colors = [...new Set(subset.map((t) => t.schedule?.color).filter(Boolean))].slice(
          0,
          4
        );
        return {
          key: sc,
          label: `${sc.charAt(0).toUpperCase()}${sc.slice(1)} Schedule`,
          count: subset.length,
          completed: wins || completed,
          failed: fails,
          successRate: rate,
          colors,
        };
      })
    : [
        { key: 'timed', label: 'Timer Tasks' },
        { key: 'daily', label: 'Daily Routine' },
        { key: 'reminder', label: 'Reminder Tasks' },
        { key: 'task', label: 'Standard Tasks' },
      ].map(({ key, label }) => {
        const subset = scopedTasks.filter((t) => (t.taskType || 'timed') === key);
        const wins = subset.reduce((s, t) => s + (t.completedDates || []).length, 0);
        const fails = subset.reduce((s, t) => s + (t.failedDates || []).length, 0);
        const completed = subset.filter((t) => getTaskStatus(t) === 'completed').length;
        const decided = wins + fails;
        const rate =
          decided > 0
            ? Math.round((wins / decided) * 100)
            : subset.length > 0
            ? Math.round((completed / subset.length) * 100)
            : 0;
        return {
          key,
          label,
          count: subset.length,
          completed: wins || completed,
          failed: fails,
          successRate: rate,
        };
      });

  // Weekday Rhythm (Mon - Sun)
  const weekdayTotals = new Map();
  for (const wd of MON_FIRST_DAYS) {
    weekdayTotals.set(wd, {
      weekday: wd,
      label: DAY_NAMES[wd],
      completions: 0,
      failed: 0,
      daysCount: 0,
    });
  }
  for (const day of dailyTrend) {
    const wd = new Date(`${day.date}T12:00:00`).getDay();
    const bucket = weekdayTotals.get(wd);
    if (bucket) {
      bucket.completions += day.primaryDone;
      bucket.failed += day.failed;
      bucket.daysCount += 1;
    }
  }
  const weekdayPerformance = MON_FIRST_DAYS.map((wd) => {
    const b = weekdayTotals.get(wd);
    return {
      ...b,
      avgCompletions: b.daysCount > 0 ? Number((b.completions / b.daysCount).toFixed(1)) : 0,
    };
  });

  return {
    scores: {
      overallPerformanceScore,
      grade: gradeInfo.grade,
      gradeLabel: gradeInfo.label,
      permanentTasksScore,
      permanentCompletedTotal,
      permanentExpectedTotal,
      permanentTasksCount: permanentTasks.length,
      taskSuccessRatio,
      historicalTaskWins,
      historicalTaskFails,
      focusTimeScore,
      totalMinutesSpent,
      totalMinutesTarget,
      currentStreakDays,
      bestStreakDays,
      totalItems: scopedTasks.length,
    },
    outcomeDistribution: {
      completed: completedCount,
      active: activeCount,
      failed: failedCount,
      total: scopedTasks.length,
    },
    dailyTrend,
    weekdayPerformance,
    categoryBreakdown,
    secondaryBreakdown,
    permanentTasksBreakdown,
    habitsBreakdown: [],
  };
}

function buildHabitAnalytics(scopedHabits, last14Days, todayISO, mode) {
  const isLose = mode === 'lose';

  const dailyTrend = last14Days.map((day) => {
    const checked = scopedHabits.filter((h) => (h.completedDates || []).includes(day.iso)).length;
    const slips = isLose
      ? scopedHabits.filter((h) => (h.slipDates || []).includes(day.iso)).length
      : 0;
    const expected = scopedHabits.length;
    const rate =
      expected > 0
        ? Math.max(
            0,
            Math.min(100, Math.round(((checked - slips * 0.5) / expected) * 100))
          )
        : 0;

    return {
      date: day.iso,
      label: day.shortLabel,
      weekday: day.dayName,
      scheduled: expected,
      primaryDone: checked,
      secondaryDone: 0,
      failed: slips,
      pending: Math.max(0, expected - checked - slips),
      totalCompletions: checked,
      successRatio: rate,
      score: rate,
    };
  });

  const checkins14d = dailyTrend.reduce((sum, d) => sum + d.primaryDone, 0);
  const slips14d = dailyTrend.reduce((sum, d) => sum + d.failed, 0);
  const opportunities14d = scopedHabits.length * 14;

  const consistencyScore =
    opportunities14d > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(((checkins14d - slips14d * 0.5) / opportunities14d) * 100)
          )
        )
      : 0;

  const allTimeCheckins = scopedHabits.reduce(
    (sum, h) => sum + (h.completedDates || []).length,
    0
  );
  const allTimeSlips = scopedHabits.reduce(
    (sum, h) => sum + Math.max(Number(h.slipCount) || 0, (h.slipDates || []).length),
    0
  );
  const cleanRatio =
    allTimeCheckins + allTimeSlips > 0
      ? Math.round((allTimeCheckins / (allTimeCheckins + allTimeSlips)) * 100)
      : scopedHabits.length > 0
      ? 100
      : 0;

  const bestHabitStreak = scopedHabits.reduce(
    (max, h) => Math.max(max, Number(h.bestStreak) || Number(h.streakDays) || 0),
    0
  );

  const habitsBreakdown = scopedHabits
    .map((h) => {
      const compSet = new Set(h.completedDates || []);
      const slipSet = new Set(h.slipDates || []);
      let done14 = 0;
      let slip14 = 0;
      for (const d of last14Days) {
        if (compSet.has(d.iso)) done14 += 1;
        if (slipSet.has(d.iso)) slip14 += 1;
      }
      const targetDays = Math.max(1, Number(h.targetDays) || 21);
      const streakDays = Number(h.streakDays) || 0;
      const bestStreak = Math.max(streakDays, Number(h.bestStreak) || 0);
      const progressPct = Math.min(100, Math.round((streakDays / targetDays) * 100));
      const consistency14d = Math.max(
        0,
        Math.min(100, Math.round(((done14 - slip14 * 0.5) / 14) * 100))
      );
      const totalDone = (h.completedDates || []).length;
      const totalSlips = Math.max(Number(h.slipCount) || 0, (h.slipDates || []).length);
      const itemCleanRatio =
        totalDone + totalSlips > 0
          ? Math.round((totalDone / (totalDone + totalSlips)) * 100)
          : 100;

      return {
        id: String(h._id),
        name: h.name,
        mode: h.mode,
        trigger: h.trigger || '',
        replacement: h.replacement || '',
        streakDays,
        bestStreak,
        targetDays,
        progressPct,
        done14,
        slip14,
        totalDone,
        totalSlips,
        consistency14d,
        cleanRatio: itemCleanRatio,
        lastCheckedDate: h.lastCheckedDate || '',
      };
    })
    .sort((a, b) => b.streakDays - a.streakDays || b.consistency14d - a.consistency14d);

  const avgTargetProgress =
    habitsBreakdown.length > 0
      ? Math.round(
          habitsBreakdown.reduce((sum, h) => sum + h.progressPct, 0) / habitsBreakdown.length
        )
      : 0;

  const overallPerformanceScore =
    scopedHabits.length === 0
      ? 0
      : isLose
      ? Math.round(consistencyScore * 0.45 + cleanRatio * 0.35 + avgTargetProgress * 0.2)
      : Math.round(consistencyScore * 0.65 + avgTargetProgress * 0.35);

  const gradeInfo = computeGrade(overallPerformanceScore);
  const { currentStreakDays, bestStreakDays } = computeStreaksFromTrend(
    dailyTrend,
    todayISO,
    'primaryDone'
  );

  // Outcome Distribution tailored for Adopt vs Lose
  const reachedTarget = habitsBreakdown.filter((h) => h.streakDays >= h.targetDays).length;
  const activeStreaks = habitsBreakdown.filter(
    (h) => h.streakDays > 0 && h.streakDays < h.targetDays
  ).length;
  const needsRestart = habitsBreakdown.filter((h) => h.streakDays === 0).length;

  const outcomeDistribution = isLose
    ? {
        completed: checkins14d,
        active: Math.max(0, opportunities14d - checkins14d - slips14d),
        failed: slips14d,
        total: opportunities14d,
      }
    : {
        completed: reachedTarget,
        active: activeStreaks,
        failed: needsRestart,
        total: habitsBreakdown.length,
      };

  // Weekday Rhythm
  const weekdayTotals = new Map();
  for (const wd of MON_FIRST_DAYS) {
    weekdayTotals.set(wd, {
      weekday: wd,
      label: DAY_NAMES[wd],
      completions: 0,
      failed: 0,
      daysCount: 0,
    });
  }
  for (const day of dailyTrend) {
    const wd = new Date(`${day.date}T12:00:00`).getDay();
    const bucket = weekdayTotals.get(wd);
    if (bucket) {
      bucket.completions += day.primaryDone;
      bucket.failed += day.failed;
      bucket.daysCount += 1;
    }
  }
  const weekdayPerformance = MON_FIRST_DAYS.map((wd) => {
    const b = weekdayTotals.get(wd);
    return {
      ...b,
      avgCompletions: b.daysCount > 0 ? Number((b.completions / b.daysCount).toFixed(1)) : 0,
    };
  });

  return {
    scores: {
      overallPerformanceScore,
      grade: gradeInfo.grade,
      gradeLabel: gradeInfo.label,
      consistencyScore,
      checkins14d,
      slips14d,
      allTimeCheckins,
      allTimeSlips,
      cleanRatio,
      avgTargetProgress,
      bestHabitStreak,
      currentStreakDays,
      bestStreakDays,
      totalItems: scopedHabits.length,
    },
    outcomeDistribution,
    dailyTrend,
    weekdayPerformance,
    categoryBreakdown: [],
    secondaryBreakdown: [],
    permanentTasksBreakdown: [],
    habitsBreakdown,
  };
}

router.get('/', async (req, res, next) => {
  try {
    const ownerId = req.user.id;
    const rawScope = String(req.query.scope || 'tasks').trim().toLowerCase();
    const scope = VALID_SCOPES.has(rawScope) ? rawScope : 'tasks';

    const [allTasks, allHabits] = await Promise.all([
      getAllTasksRaw(ownerId),
      getAllHabitsRaw(ownerId),
    ]);

    const regularTasks = allTasks.filter((t) => !t.schedule?.isScheduled);
    const scheduledTasks = allTasks.filter((t) => Boolean(t.schedule?.isScheduled));
    const adoptHabits = allHabits.filter((h) => h.mode === 'adopt');
    const loseHabits = allHabits.filter((h) => h.mode === 'lose');

    const today = new Date();
    const todayISO = formatLocalDateISO(today);
    const last14Days = buildLast14Days(today);

    let payload;
    if (scope === 'tasks') {
      payload = buildTaskOrScheduleAnalytics(regularTasks, last14Days, todayISO, false);
    } else if (scope === 'schedule') {
      payload = buildTaskOrScheduleAnalytics(scheduledTasks, last14Days, todayISO, true);
    } else if (scope === 'adopt') {
      payload = buildHabitAnalytics(adoptHabits, last14Days, todayISO, 'adopt');
    } else {
      payload = buildHabitAnalytics(loseHabits, last14Days, todayISO, 'lose');
    }

    res.json({
      scope,
      generatedAt: new Date().toISOString(),
      counts: {
        tasks: regularTasks.length,
        schedule: scheduledTasks.length,
        adopt: adoptHabits.length,
        lose: loseHabits.length,
      },
      ...payload,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
