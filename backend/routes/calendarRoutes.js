import { Router } from 'express';
import { getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';

const router = Router();

function taskAppliesToDay(task, isoDate, weekday) {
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

router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const rawMonth =
      req.query.month && /^\d{4}-\d{2}$/.test(String(req.query.month))
        ? String(req.query.month)
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [yearStr, monthStr] = rawMonth.split('-');
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

    const ownerId = req.user?.id || 'guest';
    const [tasks, habits] = await Promise.all([
      getAllTasksRaw(ownerId),
      getAllHabitsRaw(ownerId),
    ]);

    const days = {};
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const weekday = new Date(year, monthIndex, day).getDay();

      const dayTasks = tasks.filter((t) => taskAppliesToDay(t, iso, weekday));
      const tasksDone = dayTasks.filter((t) => (t.completedDates || []).includes(iso)).length;
      const tasksFailed = dayTasks.filter((t) => (t.failedDates || []).includes(iso)).length;
      const tasksPending = Math.max(0, dayTasks.length - tasksDone - tasksFailed);
      const successRatio =
        dayTasks.length > 0 ? Math.round((tasksDone / dayTasks.length) * 100) : 0;
      const remindersCount = dayTasks.filter(
        (t) => t.status !== 'failed' && t.status !== 'completed' && t.reminder?.enabled
      ).length;
      const habitsDone = habits.filter((h) => (h.completedDates || []).includes(iso)).length;
      const slips = habits.filter((h) => (h.slipDates || []).includes(iso)).length;

      const activityScore = tasksDone + habitsDone;
      const intensity =
        activityScore >= 5 ? 4 : activityScore >= 3 ? 3 : activityScore >= 2 ? 2 : activityScore >= 1 ? 1 : 0;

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
        intensity,
      };
    }

    res.json({
      month: rawMonth,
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
