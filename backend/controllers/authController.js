import crypto from 'crypto';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import {
  hashPassword,
  signJwt,
  validatePasswordStrength,
  verifyPassword,
} from '../utils/authCrypto.js';
import { getLocalUsers, setLocalUsers } from '../utils/localStore.js';
import { deleteAllTasksForUser } from './taskController.js';
import { deleteAllHabitsForUser } from './habitController.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeTimezone(tz, fallback = 'Asia/Karachi') {
  const clean = String(tz || '').trim().slice(0, 64);
  if (!clean) return fallback;
  try {
    Intl.DateTimeFormat('en-US', { timeZone: clean });
    return clean;
  } catch {
    return fallback;
  }
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role || 'Developer',
    bio: user.bio || '',
    status: user.status || 'active',
    emailRemindersEnabled: user.emailRemindersEnabled !== false,
    timezone: user.timezone || 'Asia/Karachi',
    pushSubscriptionsCount: Array.isArray(user.pushSubscriptions)
      ? user.pushSubscriptions.length
      : 0,
    createdAt: user.createdAt,
  };
}

function buildAuthResponse(user) {
  const safe = sanitizeUser(user);
  const token = signJwt({
    sub: safe.id,
    email: safe.email,
    name: safe.name,
    tv: Number(user.tokenVersion) || 0,
  });
  return { token, user: safe };
}

export async function signup(req, res, next) {
  try {
    const { name, email, password, role = 'Developer', timezone } = req.body || {};

    const cleanName = String(name || '').trim().slice(0, 80);
    if (cleanName.length < 2) {
      return res.status(400).json({ message: 'Full name must be at least 2 characters.' });
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail) || cleanEmail.length > 120) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    const pwError = validatePasswordStrength(password);
    if (pwError) {
      return res.status(400).json({ message: pwError });
    }

    const cleanRole = String(role || 'Developer').trim().slice(0, 60) || 'Developer';
    const cleanTimezone = normalizeTimezone(timezone);
    const passwordHash = hashPassword(password);

    if (getDbStatus() === 'mongodb') {
      const existing = await User.findOne({ email: cleanEmail }).lean();
      if (existing) {
        return res.status(409).json({ message: 'An account with this email already exists.' });
      }

      const created = await User.create({
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        tokenVersion: 0,
        role: cleanRole,
        bio: '',
        status: 'active',
        emailRemindersEnabled: true,
        timezone: cleanTimezone,
        pushSubscriptions: [],
      });
      return res.status(201).json(buildAuthResponse(created));
    }

    const users = getLocalUsers();
    if (users.some((u) => u.email === cleanEmail)) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const nowISO = new Date().toISOString();
    const created = {
      _id: `usr_${crypto.randomBytes(12).toString('hex')}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      tokenVersion: 0,
      role: cleanRole,
      bio: '',
      status: 'active',
      emailRemindersEnabled: true,
      timezone: cleanTimezone,
      pushSubscriptions: [],
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    setLocalUsers([created, ...users]);
    return res.status(201).json(buildAuthResponse(created));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password, reactivate = false, timezone } = req.body || {};
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail) || !password) {
      return res.status(400).json({ message: 'Valid email and password are required.' });
    }

    const incomingTz = timezone ? normalizeTimezone(timezone, '') : '';

    if (getDbStatus() === 'mongodb') {
      const user = await User.findOne({ email: cleanEmail }).select('+passwordHash');
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Invalid email or password.' });
      }
      let dirty = false;
      if (user.status === 'deactivated') {
        if (!reactivate) {
          return res.status(403).json({
            code: 'ACCOUNT_DEACTIVATED',
            message: 'This account is deactivated. Click Reactivate & Sign In to restore access.',
          });
        }
        user.status = 'active';
        dirty = true;
      }
      if (incomingTz && user.timezone !== incomingTz) {
        user.timezone = incomingTz;
        dirty = true;
      }
      if (dirty) await user.save();
      return res.json(buildAuthResponse(user));
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => u.email === cleanEmail);
    if (idx === -1 || !verifyPassword(password, users[idx].passwordHash)) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    if (users[idx].status === 'deactivated') {
      if (!reactivate) {
        return res.status(403).json({
          code: 'ACCOUNT_DEACTIVATED',
          message: 'This account is deactivated. Click Reactivate & Sign In to restore access.',
        });
      }
      const nextUsers = [...users];
      nextUsers[idx] = {
        ...nextUsers[idx],
        status: 'active',
        ...(incomingTz ? { timezone: incomingTz } : {}),
        updatedAt: new Date().toISOString(),
      };
      setLocalUsers(nextUsers);
      return res.json(buildAuthResponse(nextUsers[idx]));
    }

    if (incomingTz && users[idx].timezone !== incomingTz) {
      const nextUsers = [...users];
      nextUsers[idx] = {
        ...nextUsers[idx],
        timezone: incomingTz,
        updatedAt: new Date().toISOString(),
      };
      setLocalUsers(nextUsers);
      return res.json(buildAuthResponse(nextUsers[idx]));
    }

    return res.json(buildAuthResponse(users[idx]));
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

    const user = getLocalUsers().find((u) => String(u._id) === userId);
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
      const user = await User.findById(userId).select('+passwordHash');
      if (!user) return res.status(404).json({ message: 'User not found.' });

      if (name !== undefined) {
        const cleanName = String(name).trim().slice(0, 80);
        if (cleanName.length < 2) {
          return res.status(400).json({ message: 'Full name must be at least 2 characters.' });
        }
        user.name = cleanName;
      }
      if (role !== undefined) user.role = String(role).trim().slice(0, 60) || 'Developer';
      if (bio !== undefined) user.bio = String(bio).trim().slice(0, 240);

      if (newPassword) {
        if (!currentPassword || !verifyPassword(currentPassword, user.passwordHash)) {
          return res.status(400).json({ message: 'Current password is incorrect.' });
        }
        const pwError = validatePasswordStrength(newPassword);
        if (pwError) {
          return res.status(400).json({ message: pwError });
        }
        user.passwordHash = hashPassword(newPassword);
        user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
      }

      const saved = await user.save();
      return res.json(buildAuthResponse(saved));
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => String(u._id) === userId);
    if (idx === -1) return res.status(404).json({ message: 'User not found.' });

    const current = users[idx];
    let nextPasswordHash = current.passwordHash;
    let nextTokenVersion = Number(current.tokenVersion) || 0;

    if (name !== undefined && String(name).trim().length < 2) {
      return res.status(400).json({ message: 'Full name must be at least 2 characters.' });
    }

    if (newPassword) {
      if (!currentPassword || !verifyPassword(currentPassword, current.passwordHash)) {
        return res.status(400).json({ message: 'Current password is incorrect.' });
      }
      const pwError = validatePasswordStrength(newPassword);
      if (pwError) {
        return res.status(400).json({ message: pwError });
      }
      nextPasswordHash = hashPassword(newPassword);
      nextTokenVersion += 1;
    }

    const updated = {
      ...current,
      name: name !== undefined ? String(name).trim().slice(0, 80) : current.name,
      role: role !== undefined ? String(role).trim().slice(0, 60) || 'Developer' : current.role,
      bio: bio !== undefined ? String(bio).trim().slice(0, 240) : current.bio,
      passwordHash: nextPasswordHash,
      tokenVersion: nextTokenVersion,
      updatedAt: new Date().toISOString(),
    };
    const nextUsers = [...users];
    nextUsers[idx] = updated;
    setLocalUsers(nextUsers);
    return res.json(buildAuthResponse(updated));
  } catch (err) {
    next(err);
  }
}

export async function logoutAllSessions(req, res, next) {
  try {
    const userId = req.user.id;
    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId);
      if (user) {
        user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
        await user.save();
      }
      return res.json({ message: 'Signed out from all sessions.' });
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => String(u._id) === userId);
    if (idx !== -1) {
      const nextUsers = [...users];
      nextUsers[idx] = {
        ...nextUsers[idx],
        tokenVersion: (Number(nextUsers[idx].tokenVersion) || 0) + 1,
        updatedAt: new Date().toISOString(),
      };
      setLocalUsers(nextUsers);
    }
    return res.json({ message: 'Signed out from all sessions.' });
  } catch (err) {
    next(err);
  }
}

export async function deactivateAccount(req, res, next) {
  try {
    const userId = req.user.id;
    const { password } = req.body || {};

    if (!password) {
      return res.status(400).json({ message: 'Please enter your current password to deactivate.' });
    }

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId).select('+passwordHash');
      if (!user) return res.status(404).json({ message: 'User not found.' });
      if (!verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Incorrect password.' });
      }
      user.status = 'deactivated';
      user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
      await user.save();
      return res.json({ message: 'Account deactivated. You can reactivate anytime on sign in.' });
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => String(u._id) === userId);
    if (idx === -1) return res.status(404).json({ message: 'User not found.' });
    if (!verifyPassword(password, users[idx].passwordHash)) {
      return res.status(401).json({ message: 'Incorrect password.' });
    }

    const nextUsers = [...users];
    nextUsers[idx] = {
      ...nextUsers[idx],
      status: 'deactivated',
      tokenVersion: (Number(nextUsers[idx].tokenVersion) || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
    setLocalUsers(nextUsers);
    return res.json({ message: 'Account deactivated. You can reactivate anytime on sign in.' });
  } catch (err) {
    next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const userId = req.user.id;
    const { password } = req.body || {};

    if (!password) {
      return res.status(400).json({ message: 'Please enter your current password to permanently delete your account.' });
    }

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(userId).select('+passwordHash');
      if (!user) return res.status(404).json({ message: 'User not found.' });
      if (!verifyPassword(password, user.passwordHash)) {
        return res.status(401).json({ message: 'Incorrect password.' });
      }
      await User.findByIdAndDelete(userId);
    } else {
      const users = getLocalUsers();
      const target = users.find((u) => String(u._id) === userId);
      if (!target) return res.status(404).json({ message: 'User not found.' });
      if (!verifyPassword(password, target.passwordHash)) {
        return res.status(401).json({ message: 'Incorrect password.' });
      }
      setLocalUsers(users.filter((u) => String(u._id) !== userId));
    }

    await Promise.all([deleteAllTasksForUser(userId), deleteAllHabitsForUser(userId)]);
    return res.json({ message: 'Account and all associated data permanently deleted.' });
  } catch (err) {
    next(err);
  }
}
