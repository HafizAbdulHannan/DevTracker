import crypto from 'crypto';
import Habit from '../models/Habit.js';
import { getDbStatus } from '../config/db.js';
import { getLocalHabits, setLocalHabits } from '../utils/localStore.js';
import { formatLocalDateISO } from './taskController.js';

export async function getAllHabitsRaw(ownerId) {
  if (!ownerId) return [];
  if (getDbStatus() === 'mongodb') {
    return Habit.find({ userId: ownerId }).sort({ createdAt: -1 }).lean();
  }
  return getLocalHabits().filter((h) => String(h.userId) === String(ownerId));
}

export async function deleteAllHabitsForUser(ownerId) {
  if (!ownerId) return;
  if (getDbStatus() === 'mongodb') {
    await Habit.deleteMany({ userId: ownerId });
    return;
  }
  const remaining = getLocalHabits().filter((h) => String(h.userId) !== String(ownerId));
  setLocalHabits(remaining);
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
    const ownerId = req.user.id;
    const habits = await getAllHabitsRaw(ownerId);
    res.json({
      summary: computeHabitSummary(habits),
      habits,
    });
  } catch (err) {
    next(err);
  }
}

export async function createHabit(req, res, next) {
  try {
    const ownerId = req.user.id;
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
      name: String(name).trim().slice(0, 120),
      mode: cleanMode,
      trigger: String(trigger || '').trim().slice(0, 180),
      replacement: cleanMode === 'lose' ? String(replacement || '').trim().slice(0, 180) : '',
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

    const nowISO = new Date().toISOString();
    const created = {
      _id: `hab_${crypto.randomBytes(8).toString('hex')}`,
      ...payload,
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    setLocalHabits([created, ...getLocalHabits()]);
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function toggleHabitCheckin(req, res, next) {
  try {
    const ownerId = req.user.id;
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

    const habits = getLocalHabits();
    const idx = habits.findIndex((h) => h._id === id && String(h.userId) === String(ownerId));
    if (idx === -1) return res.status(404).json({ message: 'Habit not found.' });

    const current = habits[idx];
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
    const nextHabits = [...habits];
    nextHabits[idx] = updated;
    setLocalHabits(nextHabits);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function logHabitSlip(req, res, next) {
  try {
    const ownerId = req.user.id;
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

    const habits = getLocalHabits();
    const idx = habits.findIndex((h) => h._id === id && String(h.userId) === String(ownerId));
    if (idx === -1) return res.status(404).json({ message: 'Habit not found.' });

    const current = habits[idx];
    const updated = {
      ...current,
      streakDays: 0,
      lastCheckedDate: '',
      completedDates: (current.completedDates || []).filter((d) => d !== today),
      slipDates: Array.from(new Set([...(current.slipDates || []), today])).sort(),
      slipCount: (current.slipCount || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    const nextHabits = [...habits];
    nextHabits[idx] = updated;
    setLocalHabits(nextHabits);
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteHabit(req, res, next) {
  try {
    const ownerId = req.user.id;
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      const deleted = await Habit.findOneAndDelete({ _id: id, userId: ownerId });
      if (!deleted) return res.status(404).json({ message: 'Habit not found.' });
      return res.json({ message: 'Habit deleted.', id });
    }

    const habits = getLocalHabits();
    const remaining = habits.filter((h) => !(h._id === id && String(h.userId) === String(ownerId)));
    if (remaining.length === habits.length) {
      return res.status(404).json({ message: 'Habit not found.' });
    }
    setLocalHabits(remaining);
    return res.json({ message: 'Habit deleted.', id });
  } catch (err) {
    next(err);
  }
}
