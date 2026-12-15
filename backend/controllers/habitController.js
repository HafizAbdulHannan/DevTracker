import Habit from '../models/Habit.js';
import { getDbStatus } from '../config/db.js';
import { formatLocalDateISO } from './taskController.js';

function pastDayISO(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalDateISO(d);
}

function buildSeedHabits(ownerId, prefix) {
  return [
    {
      _id: `${prefix}-1`,
      userId: ownerId,
      name: 'Code 1 focused hour every morning',
      mode: 'adopt',
      trigger: 'Right after morning coffee',
      replacement: '',
      targetDays: 21,
      streakDays: 6,
      bestStreak: 11,
      lastCheckedDate: pastDayISO(1),
      completedDates: [pastDayISO(6), pastDayISO(5), pastDayISO(4), pastDayISO(3), pastDayISO(2), pastDayISO(1)],
      slipDates: [],
      slipCount: 0,
      createdAt: new Date(Date.now() - 86400 * 1000 * 10).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-2`,
      userId: ownerId,
      name: 'Read 15 minutes of technical docs',
      mode: 'adopt',
      trigger: 'Before shutting down laptop',
      replacement: '',
      targetDays: 30,
      streakDays: 4,
      bestStreak: 8,
      lastCheckedDate: pastDayISO(1),
      completedDates: [pastDayISO(4), pastDayISO(3), pastDayISO(2), pastDayISO(1)],
      slipDates: [],
      slipCount: 0,
      createdAt: new Date(Date.now() - 86400 * 1000 * 6).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-3`,
      userId: ownerId,
      name: 'Doomscrolling social feeds during work',
      mode: 'lose',
      trigger: 'Waiting for builds or feeling stuck on a bug',
      replacement: 'Drink water and stretch for 2 minutes',
      targetDays: 21,
      streakDays: 5,
      bestStreak: 9,
      lastCheckedDate: pastDayISO(1),
      completedDates: [pastDayISO(5), pastDayISO(4), pastDayISO(3), pastDayISO(2), pastDayISO(1)],
      slipDates: [pastDayISO(6)],
      slipCount: 1,
      createdAt: new Date(Date.now() - 86400 * 1000 * 9).toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: `${prefix}-4`,
      userId: ownerId,
      name: 'Late-night unplanned coding past midnight',
      mode: 'lose',
      trigger: 'Saying "just one more fix" after 11:30 PM',
      replacement: 'Write a quick note for tomorrow and sleep on time',
      targetDays: 30,
      streakDays: 3,
      bestStreak: 7,
      lastCheckedDate: pastDayISO(1),
      completedDates: [pastDayISO(3), pastDayISO(2), pastDayISO(1)],
      slipDates: [pastDayISO(4), pastDayISO(8)],
      slipCount: 2,
      createdAt: new Date(Date.now() - 86400 * 1000 * 5).toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
}

let memoryHabits = [
  ...buildSeedHabits('guest', 'hab'),
  ...buildSeedHabits('user-demo-1', 'dhab'),
];

export async function getAllHabitsRaw(ownerId = 'guest') {
  if (getDbStatus() === 'mongodb') {
    return Habit.find({ userId: ownerId }).sort({ createdAt: -1 }).lean();
  }
  return memoryHabits.filter((h) => (h.userId || 'guest') === ownerId);
}

export async function deleteAllHabitsForUser(ownerId) {
  if (getDbStatus() === 'mongodb') {
    await Habit.deleteMany({ userId: ownerId });
    return;
  }
  memoryHabits = memoryHabits.filter((h) => (h.userId || 'guest') !== ownerId);
}

function computeHabitSummary(habits) {
  const today = formatLocalDateISO();
  const adoptCount = habits.filter((h) => h.mode === 'adopt').length;
  const loseCount = habits.filter((h) => h.mode === 'lose').length;
  const checkedToday = habits.filter(
    (h) => h.lastCheckedDate === today || (h.completedDates || []).includes(today)
  ).length;
  const bestStreak = habits.reduce((max, h) => Math.max(max, h.streakDays || 0), 0);
  return { adoptCount, loseCount, checkedToday, bestStreak };
}

export async function getHabits(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const dbMode = getDbStatus();
    const habits = await getAllHabitsRaw(ownerId);
    res.json({
      dbMode,
      summary: computeHabitSummary(habits),
      habits,
    });
  } catch (err) {
    next(err);
  }
}

export async function createHabit(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const {
      name,
      mode = 'adopt',
      trigger = '',
      replacement = '',
      targetDays = 21,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Habit name is required.' });
    }

    const cleanMode = mode === 'lose' ? 'lose' : 'adopt';
    const cleanTarget = Math.max(1, Math.min(365, Number(targetDays) || 21));

    const payload = {
      userId: ownerId,
      name: String(name).trim(),
      mode: cleanMode,
      trigger: String(trigger || '').trim(),
      replacement: cleanMode === 'lose' ? String(replacement || '').trim() : '',
      targetDays: cleanTarget,
      streakDays: 0,
      bestStreak: 0,
      lastCheckedDate: '',
      completedDates: [],
      slipDates: [],
      slipCount: 0,
    };

    if (getDbStatus() === 'mongodb') {
      const created = await Habit.create(payload);
      return res.status(201).json(created);
    }

    const created = {
      _id: `hab-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memoryHabits = [created, ...memoryHabits];
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function toggleHabitCheckin(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const { id } = req.params;
    const targetDate =
      req.body?.date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.body.date))
        ? String(req.body.date)
        : formatLocalDateISO();
    const today = formatLocalDateISO();

    if (getDbStatus() === 'mongodb') {
      const habit = await Habit.findOne({ _id: id, userId: ownerId });
      if (!habit) return res.status(404).json({ message: 'Habit not found.' });

      const set = new Set(habit.completedDates || []);
      const alreadyChecked = set.has(targetDate);
      if (alreadyChecked) {
        set.delete(targetDate);
        if (targetDate === today) {
          habit.lastCheckedDate = '';
          habit.streakDays = Math.max(0, habit.streakDays - 1);
        }
      } else {
        set.add(targetDate);
        if (targetDate === today) {
          habit.lastCheckedDate = today;
          habit.streakDays += 1;
          habit.bestStreak = Math.max(habit.bestStreak, habit.streakDays);
        }
      }
      habit.completedDates = Array.from(set).sort();
      const saved = await habit.save();
      return res.json(saved);
    }

    const idx = memoryHabits.findIndex((h) => h._id === id && (h.userId || 'guest') === ownerId);
    if (idx === -1) return res.status(404).json({ message: 'Habit not found.' });

    const current = memoryHabits[idx];
    const set = new Set(current.completedDates || []);
    const alreadyChecked = set.has(targetDate);
    let nextStreak = current.streakDays;
    let nextLastChecked = current.lastCheckedDate;

    if (alreadyChecked) {
      set.delete(targetDate);
      if (targetDate === today) {
        nextLastChecked = '';
        nextStreak = Math.max(0, current.streakDays - 1);
      }
    } else {
      set.add(targetDate);
      if (targetDate === today) {
        nextLastChecked = today;
        nextStreak = current.streakDays + 1;
      }
    }

    const updated = {
      ...current,
      lastCheckedDate: nextLastChecked,
      completedDates: Array.from(set).sort(),
      streakDays: nextStreak,
      bestStreak: Math.max(current.bestStreak, nextStreak),
      updatedAt: new Date().toISOString(),
    };
    memoryHabits[idx] = updated;
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function logHabitSlip(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const { id } = req.params;
    const today = formatLocalDateISO();

    if (getDbStatus() === 'mongodb') {
      const habit = await Habit.findOne({ _id: id, userId: ownerId });
      if (!habit) return res.status(404).json({ message: 'Habit not found.' });
      habit.streakDays = 0;
      habit.lastCheckedDate = '';
      habit.completedDates = (habit.completedDates || []).filter((d) => d !== today);
      habit.slipDates = Array.from(new Set([...(habit.slipDates || []), today])).sort();
      habit.slipCount += 1;
      const saved = await habit.save();
      return res.json(saved);
    }

    const idx = memoryHabits.findIndex((h) => h._id === id && (h.userId || 'guest') === ownerId);
    if (idx === -1) return res.status(404).json({ message: 'Habit not found.' });

    const current = memoryHabits[idx];
    const updated = {
      ...current,
      streakDays: 0,
      lastCheckedDate: '',
      completedDates: (current.completedDates || []).filter((d) => d !== today),
      slipDates: Array.from(new Set([...(current.slipDates || []), today])).sort(),
      slipCount: (current.slipCount || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    memoryHabits[idx] = updated;
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteHabit(req, res, next) {
  try {
    const ownerId = req.user?.id || 'guest';
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      const deleted = await Habit.findOneAndDelete({ _id: id, userId: ownerId });
      if (!deleted) return res.status(404).json({ message: 'Habit not found.' });
      return res.json({ message: 'Habit deleted.', id });
    }

    const before = memoryHabits.length;
    memoryHabits = memoryHabits.filter((h) => !(h._id === id && (h.userId || 'guest') === ownerId));
    if (memoryHabits.length === before) return res.status(404).json({ message: 'Habit not found.' });
    return res.json({ message: 'Habit deleted.', id });
  } catch (err) {
    next(err);
  }
}
