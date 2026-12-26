import { Router } from 'express';
import { getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';
import { taskAppliesToDayBackend } from '../utils/reminderRules.js';

const router = Router();

const VALID_SCOPES = new Set(['all', 'tasks', 'schedule', 'adopt', 'lose']);

router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const rawMonth =
      req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month))
        ? String(req.query.month)
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const rawScope = String(req.query.scope || 'all').trim().toLowerCase();
    const scope = VALID_SCOPES.has(rawScope) ? rawScope : 'all';

    const [yearStr, monthStr] = rawMonth.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const ownerId = req.user.id;
    const [allTasks, allHabits] = await Promise.all([
      getAllTasksRaw(ownerId),
      getAllHabitsRaw(ownerId),
    ]);

    const scopedTasks =
      scope === 'tasks'
        ? allTasks.filter((t) => !t.schedule?.isScheduled)
        : scope === 'schedule'
        ? allTasks.filter((t) => Boolean(t.schedule?.isScheduled))
        : scope === 'all'
        ? allTasks
        : [];

    const scopedHabits =
      scope === 'adopt'
        ? allHabits.filter((h) => h.mode === 'adopt')
        : scope === 'lose'
        ? allHabits.filter((h) => h.mode === 'lose')
        : scope === 'all'
        ? allHabits
        : [];

    const days = {};
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const weekday = new Date(year, monthIndex, day).getDay();

      const dayTasks = scopedTasks.filter((t) => taskAppliesToDayBackend(t, iso));
      const tasksDone = dayTasks.filter((t) => (t.completedDates || []).includes(iso)).length;
      const tasksFailed = dayTasks.filter(
        (t) => !(t.completedDates || []).includes(iso) && (t.failedDates || []).includes(iso)
      ).length;
      const tasksPending = Math.max(0, dayTasks.length - tasksDone - tasksFailed);
      const remindersCount = dayTasks.filter(
        (t) => t.status !== 'failed' && t.status !== 'completed' && t.reminder?.enabled
      ).length;

      const scheduleColors =
        scope === 'schedule'
          ? [...new Set(dayTasks.map((t) => t.schedule?.color).filter(Boolean))].slice(0, 4)
          : [];

      const habitsDone = scopedHabits.filter((h) => (h.completedDates || []).includes(iso)).length;
      const slips = scopedHabits.filter((h) => (h.slipDates || []).includes(iso)).length;

      const totalDone = tasksDone + habitsDone;
      const totalExpected =
        scope === 'adopt' || scope === 'lose' ? scopedHabits.length : dayTasks.length;
      const successRatio =
        totalExpected > 0 ? Math.round((totalDone / totalExpected) * 100) : 0;

      const activityScore = totalDone;
      const intensity =
        activityScore >= 5
          ? 4
          : activityScore >= 3
          ? 3
          : activityScore >= 2
          ? 2
          : activityScore >= 1
          ? 1
          : 0;

      days[iso] = {
        date: iso,
        weekday,
        tasksScheduled: dayTasks.length,
        tasksDone,
        tasksFailed,
        tasksPending,
        successRatio,
        habitsDone,
        slips,
        remindersCount,
        scheduleColors,
        intensity,
      };
    }

    res.json({
      month: rawMonth,
      scope,
      year,
      monthIndex,
      daysInMonth,
      days,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
