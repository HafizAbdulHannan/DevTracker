import { ConsistencyMetrics, DailyTask, HabitItem } from '../types';
import { getTodayISO } from '../data/seedData';

export function computeConsistencyMetrics(
  tasks: DailyTask[],
  habits: HabitItem[]
): ConsistencyMetrics {
  const today = getTodayISO();

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const taskCompletionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  let totalMinutesSpent = 0;
  let totalMinutesTarget = 0;
  const underInvestedTasks: DailyTask[] = [];
  let topTask: DailyTask | null = null;
  let lowestTask: DailyTask | null = null;

  for (const task of tasks) {
    totalMinutesSpent += task.spentMinutes;
    totalMinutesTarget += task.targetMinutes;

    const ratio = task.targetMinutes > 0 ? task.spentMinutes / task.targetMinutes : 1;
    if (ratio < 0.45 && !task.completed) {
      underInvestedTasks.push(task);
    }

    if (!topTask || task.spentMinutes > topTask.spentMinutes) {
      topTask = task;
    }

    if (!lowestTask || task.spentMinutes < lowestTask.spentMinutes) {
      lowestTask = task;
    }
  }

  // Sort under-invested tasks from most neglected to least
  underInvestedTasks.sort((a, b) => {
    const rA = a.targetMinutes > 0 ? a.spentMinutes / a.targetMinutes : 1;
    const rB = b.targetMinutes > 0 ? b.spentMinutes / b.targetMinutes : 1;
    return rA - rB;
  });

  const timeHonestyRate =
    totalMinutesTarget > 0
      ? Math.min(100, Math.round((totalMinutesSpent / totalMinutesTarget) * 100))
      : 0;

  const makeHabits = habits.filter((h) => h.type === 'make');
  const removeHabits = habits.filter((h) => h.type === 'remove');

  const makeDoneToday = makeHabits.filter((h) => h.completedDates.includes(today)).length;
  const habitMakerRate =
    makeHabits.length > 0 ? Math.round((makeDoneToday / makeHabits.length) * 100) : 100;

  const removeCleanToday = removeHabits.filter(
    (h) => !h.slips.some((s) => s.date === today)
  ).length;
  const habitRemoverRate =
    removeHabits.length > 0 ? Math.round((removeCleanToday / removeHabits.length) * 100) : 100;

  // Weighted Consistency Formula:
  // 35% Task Completion + 25% Time Honesty + 25% Habit Maker + 15% Habit Remover Clean Streak
  const overallScore = Math.round(
    taskCompletionRate * 0.35 +
      timeHonestyRate * 0.25 +
      habitMakerRate * 0.25 +
      habitRemoverRate * 0.15
  );

  let grade: ConsistencyMetrics['grade'] = 'F';
  if (overallScore >= 94) grade = 'S';
  else if (overallScore >= 87) grade = 'A+';
  else if (overallScore >= 78) grade = 'A';
  else if (overallScore >= 66) grade = 'B';
  else if (overallScore >= 52) grade = 'C';
  else if (overallScore >= 38) grade = 'D';

  let currentStreakDays = 0;
  for (const h of habits) {
    if (h.streakDays > currentStreakDays) currentStreakDays = h.streakDays;
  }

  return {
    overallScore,
    grade,
    taskCompletionRate,
    timeHonestyRate,
    habitMakerRate,
    habitRemoverRate,
    totalMinutesSpent,
    totalMinutesTarget,
    underInvestedTasks,
    topTask,
    lowestTask,
    currentStreakDays,
  };
}

export function formatMinutesHuman(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
