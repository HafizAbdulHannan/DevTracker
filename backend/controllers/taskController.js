import Task from '../models/Task.js';
import { getDbStatus } from '../config/db.js';

// Fallback in-memory seed store used ONLY when local MongoDB / Atlas is unreachable
let memoryTasks = [
  {
    _id: 'mem-1',
    title: 'Build DevTracker MERN REST API',
    category: 'Coding',
    targetMinutes: 60,
    spentMinutes: 45,
    completed: true,
    createdAt: new Date(Date.now() - 3600 * 1000 * 3).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    _id: 'mem-2',
    title: 'Practice DSA & Problem Solving',
    category: 'Study',
    targetMinutes: 45,
    spentMinutes: 10,
    completed: false,
    createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    _id: 'mem-3',
    title: 'Daily 30-Minute Walk & Stretch',
    category: 'Habit',
    targetMinutes: 30,
    spentMinutes: 30,
    completed: true,
    createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function computeSummary(tasks) {
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const totalMinutesSpent = tasks.reduce((sum, t) => sum + (Number(t.spentMinutes) || 0), 0);
  const totalMinutesTarget = tasks.reduce((sum, t) => sum + (Number(t.targetMinutes) || 0), 0);

  const completionRatio = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const timeRatio = totalMinutesTarget > 0 ? Math.min(1, totalMinutesSpent / totalMinutesTarget) : 0;
  const consistencyScore = Math.round((completionRatio * 0.6 + timeRatio * 0.4) * 100);

  return {
    totalTasks,
    completedTasks,
    totalMinutesSpent,
    totalMinutesTarget,
    consistencyScore,
  };
}

export async function getTasks(_req, res, next) {
  try {
    const dbMode = getDbStatus();
    const tasks =
      dbMode === 'mongodb'
        ? await Task.find().sort({ createdAt: -1 }).lean()
        : memoryTasks;

    res.json({
      dbMode,
      summary: computeSummary(tasks),
      tasks,
    });
  } catch (err) {
    next(err);
  }
}

export async function createTask(req, res, next) {
  try {
    const { title, category = 'Coding', targetMinutes = 30 } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: 'Task title is required.' });
    }

    const cleanTarget = Math.max(1, Math.min(600, Number(targetMinutes) || 30));

    if (getDbStatus() === 'mongodb') {
      const created = await Task.create({
        title: String(title).trim(),
        category,
        targetMinutes: cleanTarget,
      });
      return res.status(201).json(created);
    }

    const created = {
      _id: `mem-${Date.now()}`,
      title: String(title).trim(),
      category,
      targetMinutes: cleanTarget,
      spentMinutes: 0,
      completed: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memoryTasks = [created, ...memoryTasks];
    return res.status(201).json(created);
  } catch (err) {
    next(err);
  }
}

export async function updateTask(req, res, next) {
  try {
    const { id } = req.params;
    const { title, category, targetMinutes, spentMinutes, addMinutes, completed } = req.body;

    if (getDbStatus() === 'mongodb') {
      const existing = await Task.findById(id);
      if (!existing) {
        return res.status(404).json({ message: 'Task not found.' });
      }

      if (title !== undefined) existing.title = String(title).trim();
      if (category !== undefined) existing.category = category;
      if (targetMinutes !== undefined) existing.targetMinutes = Math.max(1, Number(targetMinutes) || 30);
      if (completed !== undefined) existing.completed = Boolean(completed);
      if (spentMinutes !== undefined) existing.spentMinutes = Math.max(0, Number(spentMinutes) || 0);
      if (addMinutes !== undefined) {
        existing.spentMinutes = Math.max(0, existing.spentMinutes + (Number(addMinutes) || 0));
      }

      const saved = await existing.save();
      return res.json(saved);
    }

    const idx = memoryTasks.findIndex((t) => t._id === id);
    if (idx === -1) {
      return res.status(404).json({ message: 'Task not found.' });
    }

    const current = memoryTasks[idx];
    const nextSpent =
      addMinutes !== undefined
        ? Math.max(0, current.spentMinutes + (Number(addMinutes) || 0))
        : spentMinutes !== undefined
        ? Math.max(0, Number(spentMinutes) || 0)
        : current.spentMinutes;

    const updated = {
      ...current,
      title: title !== undefined ? String(title).trim() : current.title,
      category: category !== undefined ? category : current.category,
      targetMinutes:
        targetMinutes !== undefined
          ? Math.max(1, Number(targetMinutes) || 30)
          : current.targetMinutes,
      completed: completed !== undefined ? Boolean(completed) : current.completed,
      spentMinutes: nextSpent,
      updatedAt: new Date().toISOString(),
    };

    memoryTasks[idx] = updated;
    return res.json(updated);
  } catch (err) {
    next(err);
  }
}

export async function deleteTask(req, res, next) {
  try {
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      const deleted = await Task.findByIdAndDelete(id);
      if (!deleted) {
        return res.status(404).json({ message: 'Task not found.' });
      }
      return res.json({ message: 'Task deleted.', id });
    }

    const before = memoryTasks.length;
    memoryTasks = memoryTasks.filter((t) => t._id !== id);
    if (memoryTasks.length === before) {
      return res.status(404).json({ message: 'Task not found.' });
    }
    return res.json({ message: 'Task deleted.', id });
  } catch (err) {
    next(err);
  }
}
