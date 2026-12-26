import crypto from 'crypto';
import Task from '../models/Task.js';
import Habit from '../models/Habit.js';
import { getDbStatus } from '../config/db.js';
import { formatLocalDateISO, getAllTasksRaw } from '../controllers/taskController.js';
import { getAllHabitsRaw } from '../controllers/habitController.js';
import {
  getLocalHabits,
  getLocalTasks,
  setLocalHabits,
  setLocalTasks,
} from '../utils/localStore.js';
import { normalizeReminder, VALID_TASK_TYPES } from '../utils/reminderRules.js';

export const AI_FUNCTION_DECLARATIONS = [
  {
    name: 'create_task',
    description:
      'Create a real task in the user’s DevTracker workspace when the user asks to add, create, or schedule a task or reminder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING', description: 'Short clear title of the task.' },
        taskType: {
          type: 'STRING',
          enum: ['timed', 'daily', 'reminder', 'task'],
          description:
            'timed = stopwatch timer task; daily = untimed everyday routine; reminder = alert-only task; task = simple untimed to-do.',
        },
        category: {
          type: 'STRING',
          description: 'Category name like Coding, Study, Work, Habit, Personal, or custom.',
        },
        priority: {
          type: 'STRING',
          enum: ['low', 'medium', 'high'],
        },
        targetMinutes: {
          type: 'INTEGER',
          description: 'Target focus duration in minutes for timed tasks (default 30).',
        },
        scheduledDate: {
          type: 'STRING',
          description: 'Optional YYYY-MM-DD date (defaults to today).',
        },
        reminderTime: {
          type: 'STRING',
          description: 'Optional HH:mm 24-hour reminder time (e.g. "09:00", "21:30").',
        },
        reminderType: {
          type: 'STRING',
          enum: ['once', 'daily', 'weekdays', 'weekly'],
          description: 'Reminder recurrence type if reminderTime is set.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'complete_task',
    description:
      'Mark an existing task or daily routine task as completed today when the user says they finished it or asks to mark it done.',
    parameters: {
      type: 'OBJECT',
      properties: {
        titleQuery: {
          type: 'STRING',
          description: 'Task title or keywords matching the user’s existing task.',
        },
      },
      required: ['titleQuery'],
    },
  },
  {
    name: 'fail_task',
    description:
      'Mark an existing task as failed today when the user explicitly asks to mark a task failed or missed.',
    parameters: {
      type: 'OBJECT',
      properties: {
        titleQuery: {
          type: 'STRING',
          description: 'Task title or keywords matching the user’s task.',
        },
      },
      required: ['titleQuery'],
    },
  },
  {
    name: 'create_habit',
    description:
      'Add a new habit to adopt (positive habit) or lose (bad habit to quit) when the user explicitly requests adding one.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING', description: 'Habit name.' },
        mode: { type: 'STRING', enum: ['adopt', 'lose'] },
        targetDays: { type: 'INTEGER', description: 'Target streak days (default 21).' },
        trigger: { type: 'STRING', description: 'Optional cue or trigger.' },
        replacement: { type: 'STRING', description: 'Optional healthy replacement for lose habits.' },
      },
      required: ['name', 'mode'],
    },
  },
  {
    name: 'checkin_habit',
    description:
      'Check in a positive habit (or mark clean today for a lose habit) when the user asks to log today’s habit.',
    parameters: {
      type: 'OBJECT',
      properties: {
        nameQuery: {
          type: 'STRING',
          description: 'Habit name or keywords matching the user’s tracked habit.',
        },
      },
      required: ['nameQuery'],
    },
  },
  {
    name: 'navigate_section',
    description:
      'Navigate the DevTracker UI to a specific section when the user asks to open Tasks, Schedule, Analytics, Adopt, Lose, or Code Compiler.',
    parameters: {
      type: 'OBJECT',
      properties: {
        section: {
          type: 'STRING',
          enum: ['dashboard', 'tasks', 'schedule', 'analytics', 'adopt', 'lose', 'compiler'],
        },
        compilerLanguage: {
          type: 'STRING',
          description:
            'Optional language id if opening compiler (e.g. web, react, angular, vue, python, java, cpp, c, csharp, javascript).',
        },
      },
      required: ['section'],
    },
  },
];

function findBestMatch(items, query, field) {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(items) || items.length === 0) return null;
  const exact = items.find((i) => String(i[field] || '').toLowerCase() === q);
  if (exact) return exact;
  const includes = items.find((i) => String(i[field] || '').toLowerCase().includes(q));
  if (includes) return includes;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;
  return (
    items.find((i) => {
      const val = String(i[field] || '').toLowerCase();
      return tokens.some((tok) => val.includes(tok));
    }) || null
  );
}

export async function executeAiToolCall(ownerId, name, rawArgs = {}) {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};
  const todayISO = formatLocalDateISO();

  if (name === 'navigate_section') {
    const allowed = new Set([
      'dashboard',
      'tasks',
      'schedule',
      'analytics',
      'adopt',
      'lose',
      'compiler',
    ]);
    const section = allowed.has(args.section) ? args.section : 'dashboard';
    const compilerLanguage = String(args.compilerLanguage || '').trim().toLowerCase();
    return {
      ok: true,
      mutated: false,
      navigateTo: { section, compilerLanguage },
      summary: `Opened ${section}${compilerLanguage ? ` (${compilerLanguage})` : ''}`,
      result: { ok: true, navigatedTo: section, compilerLanguage },
    };
  }

  if (name === 'create_task') {
    const title = String(args.title || '').trim().slice(0, 140);
    if (!title) {
      return { ok: false, mutated: false, result: { ok: false, error: 'Task title is required.' } };
    }
    const taskType = VALID_TASK_TYPES.includes(args.taskType) ? args.taskType : 'timed';
    const category = String(args.category || 'Coding').trim().slice(0, 40) || 'Coding';
    const priority = ['low', 'medium', 'high'].includes(args.priority) ? args.priority : 'medium';
    const scheduledDate = /^\d{4}-\d{2}-\d{2}$/.test(String(args.scheduledDate || ''))
      ? String(args.scheduledDate)
      : todayISO;
    const targetMinutes =
      taskType === 'timed' ? Math.max(5, Math.min(600, Number(args.targetMinutes) || 30)) : 0;

    const hhmm = /^([01]\d|2[0-3]):([0-5]\d)$/;
    const hasRemTime = hhmm.test(String(args.reminderTime || '').trim());
    const remInput =
      taskType === 'daily'
        ? { enabled: false }
        : hasRemTime || taskType === 'reminder'
        ? {
            enabled: true,
            type: ['once', 'daily', 'weekdays', 'weekly'].includes(args.reminderType)
              ? args.reminderType
              : 'once',
            time: hasRemTime ? String(args.reminderTime).trim() : '09:00',
            sound: true,
          }
        : { enabled: false };

    const reminder = normalizeReminder(remInput, {}, scheduledDate);
    const payload = {
      userId: ownerId,
      title,
      category,
      taskType,
      priority,
      scheduledDate,
      targetMinutes,
      spentMinutes: 0,
      completed: false,
      status: 'active',
      completedDates: [],
      failedDates: [],
      reminder,
      reminderEnabled: reminder.enabled,
      reminderTime: reminder.enabled ? reminder.time : '',
    };

    if (getDbStatus() === 'mongodb') {
      await Task.create(payload);
    } else {
      const nowISO = new Date().toISOString();
      const created = {
        _id: `tsk_${crypto.randomBytes(8).toString('hex')}`,
        ...payload,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      setLocalTasks([created, ...getLocalTasks()]);
    }

    const typeDesc =
      taskType === 'timed'
        ? `Timer (${targetMinutes}m)`
        : taskType === 'daily'
        ? 'Daily Routine'
        : taskType === 'reminder'
        ? `Reminder (${reminder.time})`
        : 'Task';

    return {
      ok: true,
      mutated: true,
      summary: `Added ${typeDesc}: ${title}`,
      result: { ok: true, title, taskType, targetMinutes, scheduledDate, category },
    };
  }

  if (name === 'complete_task' || name === 'fail_task') {
    const isComplete = name === 'complete_task';
    const tasks = await getAllTasksRaw(ownerId);
    const match = findBestMatch(tasks, args.titleQuery, 'title');
    if (!match) {
      return {
        ok: false,
        mutated: false,
        result: { ok: false, error: `Could not find a task matching "${args.titleQuery}".` },
      };
    }

    const compSet = new Set(match.completedDates || []);
    const failSet = new Set(match.failedDates || []);
    if (isComplete) {
      compSet.add(todayISO);
      failSet.delete(todayISO);
    } else {
      failSet.add(todayISO);
      compSet.delete(todayISO);
    }

    const nextCompletedDates = Array.from(compSet).sort();
    const nextFailedDates = Array.from(failSet).sort();
    const isDaily = match.taskType === 'daily';
    const nextStatus = isDaily ? 'active' : isComplete ? 'completed' : 'failed';
    const nextCompleted = isDaily ? false : isComplete;

    if (getDbStatus() === 'mongodb') {
      await Task.findOneAndUpdate(
        { _id: match._id, userId: ownerId },
        {
          $set: {
            status: nextStatus,
            completed: nextCompleted,
            completedDates: nextCompletedDates,
            failedDates: nextFailedDates,
          },
        }
      );
    } else {
      const all = getLocalTasks();
      const idx = all.findIndex((t) => String(t._id) === String(match._id));
      if (idx !== -1) {
        const nextAll = [...all];
        nextAll[idx] = {
          ...nextAll[idx],
          status: nextStatus,
          completed: nextCompleted,
          completedDates: nextCompletedDates,
          failedDates: nextFailedDates,
          updatedAt: new Date().toISOString(),
        };
        setLocalTasks(nextAll);
      }
    }

    return {
      ok: true,
      mutated: true,
      summary: `${isComplete ? 'Completed' : 'Marked failed'}: ${match.title}`,
      result: { ok: true, title: match.title, status: isComplete ? 'completed' : 'failed' },
    };
  }

  if (name === 'create_habit') {
    const habitName = String(args.name || '').trim().slice(0, 120);
    if (!habitName) {
      return { ok: false, mutated: false, result: { ok: false, error: 'Habit name is required.' } };
    }
    const mode = args.mode === 'lose' ? 'lose' : 'adopt';
    const targetDays = Math.max(1, Math.min(365, Number(args.targetDays) || 21));
    const payload = {
      userId: ownerId,
      name: habitName,
      mode,
      trigger: String(args.trigger || '').trim().slice(0, 180),
      replacement: mode === 'lose' ? String(args.replacement || '').trim().slice(0, 180) : '',
      targetDays,
      streakDays: 0,
      bestStreak: 0,
      lastCheckedDate: '',
      completedDates: [],
      slipDates: [],
      slipCount: 0,
    };

    if (getDbStatus() === 'mongodb') {
      await Habit.create(payload);
    } else {
      const nowISO = new Date().toISOString();
      const created = {
        _id: `hab_${crypto.randomBytes(8).toString('hex')}`,
        ...payload,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      setLocalHabits([created, ...getLocalHabits()]);
    }

    return {
      ok: true,
      mutated: true,
      summary: `Added ${mode === 'adopt' ? 'Adopt' : 'Lose'} habit: ${habitName}`,
      result: { ok: true, name: habitName, mode, targetDays },
    };
  }

  if (name === 'checkin_habit') {
    const habits = await getAllHabitsRaw(ownerId);
    const match = findBestMatch(habits, args.nameQuery, 'name');
    if (!match) {
      return {
        ok: false,
        mutated: false,
        result: { ok: false, error: `Could not find a habit matching "${args.nameQuery}".` },
      };
    }

    const compSet = new Set(match.completedDates || []);
    const alreadyDone = compSet.has(todayISO);
    if (!alreadyDone) compSet.add(todayISO);
    const nextCompletedDates = Array.from(compSet).sort();
    const nextStreak = alreadyDone ? Number(match.streakDays) || 1 : (Number(match.streakDays) || 0) + 1;
    const nextBest = Math.max(Number(match.bestStreak) || 0, nextStreak);

    if (getDbStatus() === 'mongodb') {
      await Habit.findOneAndUpdate(
        { _id: match._id, userId: ownerId },
        {
          $set: {
            completedDates: nextCompletedDates,
            lastCheckedDate: todayISO,
            streakDays: nextStreak,
            bestStreak: nextBest,
          },
        }
      );
    } else {
      const all = getLocalHabits();
      const idx = all.findIndex((h) => String(h._id) === String(match._id));
      if (idx !== -1) {
        const nextAll = [...all];
        nextAll[idx] = {
          ...nextAll[idx],
          completedDates: nextCompletedDates,
          lastCheckedDate: todayISO,
          streakDays: nextStreak,
          bestStreak: nextBest,
          updatedAt: new Date().toISOString(),
        };
        setLocalHabits(nextAll);
      }
    }

    return {
      ok: true,
      mutated: true,
      summary: `${match.mode === 'lose' ? 'Marked clean' : 'Checked in'}: ${match.name} (${nextStreak}d)`,
      result: { ok: true, name: match.name, streakDays: nextStreak },
    };
  }

  return { ok: false, mutated: false, result: { ok: false, error: `Unknown tool: ${name}` } };
}
