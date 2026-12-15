import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { hashPassword, signJwt, verifyPassword } from '../utils/authCrypto.js';
import { deleteAllTasksForUser } from './taskController.js';
import { deleteAllHabitsForUser } from './habitController.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Fallback in-memory users store used ONLY when MongoDB is unavailable
let memoryUsers = [
  {
    _id: 'user-demo-1',
    name: 'Hafiz Abdul Hannan',
    email: 'demo@devtracker.dev',
    passwordHash: hashPassword('DevTracker123'),
    role: 'Full-Stack MERN Developer',
    bio: 'Building clean AI-powered developer tools in Pakistan.',
    status: 'active',
    createdAt: new Date(Date.now() - 86400 * 1000 * 14).toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role || 'Developer',
    bio: user.bio || '',
    status: user.status || 'active',
    createdAt: user.createdAt,
  };
}

function buildAuthResponse(user) {
  const safe = sanitizeUser(user);
  const token = signJwt({
    sub: safe.id,
    email: safe.email,
    name: safe.name,
  });
  return { token, user: safe };
}

export async function signup(req, res, next) {
  try {
    const { name, email, password, role = 'Developer' } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Full name is required.' });
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
    }

    const cleanName = String(name).trim();
    const cleanRole = String(role || 'Developer').trim() || 'Developer';
    const passwordHash = hashPassword(password);

    if (getDbStatus() === 'mongodb') {
      const existing = await User.findOne({ email: cleanEmail });
      if (existing) {
        return res.status(409).json({ message: 'An account with this email already exists.' });
      }

      const created = await User.create({
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        role: cleanRole,
        bio: '',
        status: 'active',
      });
      return res.status(201).json(buildAuthResponse(created));
    }

    const exists = memoryUsers.some((u) => u.email === cleanEmail);
    if (exists) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const created = {
      _id: `user-${Date.now()}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: cleanRole,
      bio: '',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memoryUsers = [created, ...memoryUsers];
    return res.status(201).json(buildAuthResponse(created));
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, reactivate = false } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail) || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    if (getDbStatus() === 'mongodb') {
      const user = await User.findOne({ email: cleanEmail });
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Invalid email or password.' });
      }
      if (user.status === 'deactivated') {
        if (!reactivate) {
          return res.status(403).json({
            code: 'ACCOUNT_DEACTIVATED',
            message: 'This account is deactivated. Click Reactivate & Sign In to restore access.',
          });
        }
        user.status = 'active';
        await user.save();
      }
      return res.json(buildAuthResponse(user));
    }

    const idx = memoryUsers.findIndex((u) => u.email === cleanEmail);
    if (idx === -1 || !verifyPassword(password, memoryUsers[idx].passwordHash)) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (memoryUsers[idx].status === 'deactivated') {
      if (!reactivate) {
        return res.status(403).json({
          code: 'ACCOUNT_DEACTIVATED',
          message: 'This account is deactivated. Click Reactivate & Sign In to restore access.',
        });
      }
      memoryUsers[idx] = {
        ...memoryUsers[idx],
        status: 'active',
        updatedAt: new Date().toISOString(),
      };
    }

    return res.json(buildAuthResponse(memoryUsers[idx]));
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const userId = req.user.id;

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId);
      if (!user || user.status !== 'active') {
        return res.status(401).json({ message: 'Account not found or inactive.' });
      }
      return res.json({ user: sanitizeUser(user) });
    }

    const user = memoryUsers.find((u) => u._id === userId);
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Account not found or inactive.' });
    }
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const userId = req.user.id;
    const { name, role, bio, currentPassword, newPassword } = req.body || {};

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ message: 'User not found.' });

      if (name !== undefined && String(name).trim()) user.name = String(name).trim();
      if (role !== undefined) user.role = String(role).trim() || 'Developer';
      if (bio !== undefined) user.bio = String(bio).trim();

      if (newPassword) {
        if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
          return res.status(400).json({ message: 'Current password is incorrect.' });
        }
        if (String(newPassword).length < 6) {
          return res.status(400).json({ message: 'New password must be at least 6 characters.' });
        }
        user.passwordHash = hashPassword(newPassword);
      }

      const saved = await user.save();
      return res.json(buildAuthResponse(saved));
    }

    const idx = memoryUsers.findIndex((u) => u._id === userId);
    if (idx === -1) return res.status(404).json({ message: 'User not found.' });

    const current = memoryUsers[idx];
    let nextPasswordHash = current.passwordHash;
    if (newPassword) {
      if (!currentPassword || !verifyPassword(currentPassword, current.passwordHash)) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ message: 'New password must be at least 6 characters.' });
      }
      nextPasswordHash = hashPassword(newPassword);
    }

    const updated = {
      ...current,
      name: name !== undefined && String(name).trim() ? String(name).trim() : current.name,
      role: role !== undefined ? String(role).trim() || 'Developer' : current.role,
      bio: bio !== undefined ? String(bio).trim() : current.bio,
      passwordHash: nextPasswordHash,
      updatedAt: new Date().toISOString(),
    };
    memoryUsers[idx] = updated;
    return res.json(buildAuthResponse(updated));
  } catch (err) {
    next(err);
  }
}

export async function deactivateAccount(req, res, next) {
  try {
    const userId = req.user.id;

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId);
      if (!user) return res.status(404).json({ message: 'User not found.' });
      user.status = 'deactivated';
      await user.save();
      return res.json({ message: 'Account deactivated. You can reactivate anytime on sign in.' });
    }

    const idx = memoryUsers.findIndex((u) => u._id === userId);
    if (idx === -1) return res.status(404).json({ message: 'User not found.' });
    memoryUsers[idx] = {
      ...memoryUsers[idx],
      status: 'deactivated',
      updatedAt: new Date().toISOString(),
    };
    return res.json({ message: 'Account deactivated. You can reactivate anytime on sign in.' });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const userId = req.user.id;

    if (getDbStatus() === 'mongodb') {
      await User.findByIdAndDelete(userId);
    } else {
      memoryUsers = memoryUsers.filter((u) => u._id !== userId);
    }

    await Promise.all([deleteAllTasksForUser(userId), deleteAllHabitsForUser(userId)]);
    return res.json({ message: 'Account and all associated data permanently deleted.' });
  } catch (err) {
    next(err);
  }
}
