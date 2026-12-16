import { Router } from 'express';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';

const router = Router();

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON_FIRST_DAYS = [1, 2, 3, 4, 5, 6, 0];
const PERMANENT_TYPES = ['daily', 'interval', 'weekdays', 'mon-to-mon', 'weekly', 'custom'];

function getTaskStatus(task) {
  if (task?.status === 'failed') return 'failed';
  if (task?.status === 'completed' || task?.completed) return 'completed';
  return 'active';
}

function isPermanentTask(task) {
  return (
    task?.taskType === 'daily' ||
    Boolean(task?.reminder?.enabled && PERMANENT_TYPES.includes(task.reminder.type))
  );
}

function taskScheduledForDay(task, isoDate, weekday) {
  if (task.taskType === 'daily') {
    const createdISO = task.createdAt ? String(task.createdAt).slice(0, 10) : '';
    return !createdISO || isoDate >= createdISO || (task.completedDates || []).includes(isoDate);
  }
  if (task.scheduledDate === isoDate) return true;
  if ((task.completedDates || []).includes(isoDate)) return true;
  if ((task.failedDates || []).includes(isoDate)) return true;

  const rem = task.reminder;
  if (!rem || !rem.enabled) return false;
  if (rem.type === 'daily' || rem.type === 'interval') return true;
  if (rem.type === 'weekdays') return weekday >= 1 && weekday <= 5;
  if (rem.type === 'mon-to-mon') return weekday === 1;
  if (rem.type === 'weekly' || rem.type === 'custom') {
    return (rem.daysOfWeek || []).includes(weekday);
  }
  return false;
}

function permanentTaskAppliesToWeekday(task, weekday) {
  if (task?.taskType === 'daily') return true;
  const rem = task.reminder;
  if (!rem || !rem.enabled) return false;
  if (rem.type === 'daily' || rem.type === 'interval') return true;
  if (rem.type === 'weekdays') return weekday >= 1 && weekday <= 5;
  if (rem.type === 'mon-to-mon') return weekday === 1;
  if (rem.type === 'weekly' || rem.type === 'custom') {
    return (rem.daysOfWeek || []).includes(weekday);
  }
  return false;
}

function computeGrade(score) {
  if (score >= 90) return { grade: 'A+', label: 'Elite Consistency' };
  if (score >= 80) return { grade: 'A', label: 'Strong Momentum' };
  if (score >= 70) return { grade: 'B+', label: 'Solid Progress' };
  if (score >= 55) return { grade: 'B', label: 'Steady Pace' };
  if (score >= 40) return { grade: 'C', label: 'Building Rhythm' };
  return { grade: 'D', label: 'Needs Focus' };
}

router.get('/', async (req, res, next) => {
  try {
    const ownerId = req.user?.id || 'guest';
    const [tasks, habits] = await Promise.all([
      getAllTasksRaw(ownerId),
      getAllHabitsRaw(ownerId),
    ]);

    const today = new Date();
    const todayISO = formatLocalDateISO(today);

    // Build last 14 calendar days (oldest -> today)
    const last14Days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const iso = formatLocalDateISO(d);
      const weekday = d.getDay();
      const shortLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      last14Days.push({ iso, weekday, shortLabel, dayName: DAY_NAMES[weekday] });
    }

    // 1. Daily 14-day trend (Tasks Completed, Tasks Failed, Habits Done, Daily Score)
    const dailyTrend = last14Days.map((day) => {
      const applicableTasks = tasks.filter((t) => taskScheduledForDay(t, day.iso, day.weekday));
      const tasksDone = applicableTasks.filter((t) =>
        (t.completedDates || []).includes(day.iso)
      ).length;
      const tasksFailed = applicableTasks.filter(
        (t) =>
          !(t.completedDates || []).includes(day.iso) && (t.failedDates || []).includes(day.iso)
      ).length;
      const habitsDone = habits.filter((h) => (h.completedDates || []).includes(day.iso)).length;
      const habitSlips = habits.filter((h) => (h.slipDates || []).includes(day.iso)).length;

      const taskRate =
        applicableTasks.length > 0 ? Math.round((tasksDone / applicableTasks.length) * 100) : 0;
      const habitRate = habits.length > 0 ? Math.round((habitsDone / habits.length) * 100) : 0;

      const denominatorParts = (applicableTasks.length > 0 ? 1 : 0) + (habits.length > 0 ? 1 : 0);
      const dailyScore =
        denominatorParts > 0 ? Math.round((taskRate + habitRate) / denominatorParts) : 0;

      return {
        date: day.iso,
        label: day.shortLabel,
        weekday: day.dayName,
        tasksScheduled: applicableTasks.length,
        tasksDone,
        tasksFailed,
        habitsDone,
        habitSlips,
        totalCompletions: tasksDone + habitsDone,
        successRatio: taskRate,
        score: dailyScore,
      };
    });

    // 2. Permanent (Recurring) Tasks Score over last 14 days
    const permanentTasks = tasks.filter(isPermanentTask);
    let permanentCompletedTotal = 0;
    let permanentExpectedTotal = 0;

    const permanentTasksBreakdown = permanentTasks.map((task) => {
      let expectedDays = 0;
      let completedDays = 0;
      let failedDays = 0;
      const createdISO = task.createdAt ? String(task.createdAt).slice(0, 10) : '';

      for (const day of last14Days) {
        if (task.taskType === 'daily' && createdISO && day.iso < createdISO) continue;
        if (!permanentTaskAppliesToWeekday(task, day.weekday)) continue;
        expectedDays += 1;
        if ((task.completedDates || []).includes(day.iso)) completedDays += 1;
        else if ((task.failedDates || []).includes(day.iso)) failedDays += 1;
      }

      permanentCompletedTotal += completedDays;
      permanentExpectedTotal += expectedDays;

      // Compute active streak on this permanent task going backwards from today/yesterday
      let streak = 0;
      const compSet = new Set(task.completedDates || []);
      for (let i = last14Days.length - 1; i >= 0; i--) {
        const day = last14Days[i];
        if (task.taskType === 'daily' && createdISO && day.iso < createdISO) break;
        if (!permanentTaskAppliesToWeekday(task, day.weekday)) continue;
        if (compSet.has(day.iso)) {
          streak += 1;
        } else if (day.iso === todayISO) {
          // Today still in progress doesn't break yesterday's streak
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

    // 3. Habit Consistency Score over last 14 days
    const habitCheckins14d = dailyTrend.reduce((sum, d) => sum + d.habitsDone, 0);
    const habitSlips14d = dailyTrend.reduce((sum, d) => sum + d.habitSlips, 0);
    const habitOpportunities14d = habits.length * 14;
    const habitConsistencyScore =
      habitOpportunities14d > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(((habitCheckins14d - habitSlips14d * 0.5) / habitOpportunities14d) * 100)
            )
          )
        : 0;
    const bestHabitStreak = habits.reduce(
      (max, h) => Math.max(max, Number(h.bestStreak) || Number(h.streakDays) || 0),
      0
    );

    // 4. Task Outcome Distribution & Historical Win Ratio
    const completedCount = tasks.filter((t) => getTaskStatus(t) === 'completed').length;
    const failedCount = tasks.filter((t) => getTaskStatus(t) === 'failed').length;
    const activeCount = tasks.filter((t) => getTaskStatus(t) === 'active').length;

    const historicalTaskWins = tasks.reduce(
      (sum, t) => sum + (t.completedDates || []).length,
      0
    );
    const historicalTaskFails = tasks.reduce((sum, t) => sum + (t.failedDates || []).length, 0);
    const historicalDecided = historicalTaskWins + historicalTaskFails;
    const taskSuccessRatio =
      historicalDecided > 0
        ? Math.round((historicalTaskWins / historicalDecided) * 100)
        : tasks.length > 0
        ? Math.round((completedCount / tasks.length) * 100)
        : 0;

    // 5. Focus Time Score
    const totalMinutesSpent = tasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);
    const totalMinutesTarget = tasks.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);
    const focusTimeScore =
      totalMinutesTarget > 0
        ? Math.min(100, Math.round((totalMinutesSpent / totalMinutesTarget) * 100))
        : 0;

    // 6. Overall Performance Score (weighted composite)
    const overallPerformanceScore = Math.round(
      taskSuccessRatio * 0.35 +
        permanentTasksScore * 0.25 +
        habitConsistencyScore * 0.25 +
        focusTimeScore * 0.15
    );
    const gradeInfo = computeGrade(overallPerformanceScore);

    // 7. Activity Streaks (consecutive active days across tasks + habits)
    let currentStreakDays = 0;
    for (let i = dailyTrend.length - 1; i >= 0; i--) {
      if (dailyTrend[i].totalCompletions > 0) {
        currentStreakDays += 1;
      } else if (dailyTrend[i].date === todayISO) {
        continue;
      } else {
        break;
      }
    }

    let bestStreakDays = 0;
    let runningStreak = 0;
    for (const day of dailyTrend) {
      if (day.totalCompletions > 0) {
        runningStreak += 1;
        bestStreakDays = Math.max(bestStreakDays, runningStreak);
      } else {
        runningStreak = 0;
      }
    }

    // 8. Category Breakdown
    const categoryMap = new Map();
    for (const task of tasks) {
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

    // 9. Productivity by Weekday (Mon - Sun)
    const weekdayTotals = new Map();
    for (const wd of MON_FIRST_DAYS) {
      weekdayTotals.set(wd, {
        weekday: wd,
        label: DAY_NAMES[wd],
        completions: 0,
        tasksDone: 0,
        habitsDone: 0,
        failed: 0,
        daysCount: 0,
      });
    }
    for (const day of dailyTrend) {
      const wd = new Date(`${day.date}T12:00:00`).getDay();
      const bucket = weekdayTotals.get(wd);
      if (bucket) {
        bucket.completions += day.totalCompletions;
        bucket.tasksDone += day.tasksDone;
        bucket.habitsDone += day.habitsDone;
        bucket.failed += day.tasksFailed;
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

    res.json({
      generatedAt: new Date().toISOString(),
      scores: {
        overallPerformanceScore,
        grade: gradeInfo.grade,
        gradeLabel: gradeInfo.label,
        permanentTasksScore,
        permanentCompletedTotal,
        permanentExpectedTotal,
        permanentTasksCount: permanentTasks.length,
        habitConsistencyScore,
        habitCheckins14d,
        habitSlips14d,
        bestHabitStreak,
        taskSuccessRatio,
        historicalTaskWins,
        historicalTaskFails,
        focusTimeScore,
        currentStreakDays,
        bestStreakDays,
      },
      outcomeDistribution: {
        completed: completedCount,
        active: activeCount,
        failed: failedCount,
        total: tasks.length,
      },
      dailyTrend,
      weekdayPerformance,
      categoryBreakdown,
      permanentTasksBreakdown,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
