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
import { deleteAllTasksForUser, getAllTasksRaw } from './taskController.js';
import { deleteAllHabitsForUser, getAllHabitsRaw } from './habitController.js';
import { deleteAllSnippetsForUser } from '../routes/compilerRoutes.js';
import { deleteAllSubmissionsForUser } from '../routes/communityRoutes.js';
import Snippet from '../models/Snippet.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../services/notificationService.js';
import { isAdminEmail, isLifetimeProEmail } from '../middleware/authMiddleware.js';
import { normalizeDailyUsage } from '../utils/aiQuota.js';
import { getSubmissionsForUserRaw } from '../routes/communityRoutes.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

function hashResetOtp(email, otp) {
  const secret = String(process.env.JWT_SECRET || 'devtracker-reset-salt');
  return crypto
    .createHmac('sha256', secret)
    .update(`${String(email).toLowerCase()}|${String(otp).trim()}`)
    .digest('hex');
}

function safeHexEqual(a = '', b = '') {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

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

function normalizePreferences(raw = {}, existing = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const prev = existing && typeof existing === 'object' ? existing : {};
  const focusNum = Number(src.defaultFocusMinutes ?? prev.defaultFocusMinutes ?? 30);
  const clampedFocus = Number.isFinite(focusNum)
    ? Math.max(5, Math.min(240, Math.round(focusNum)))
    : 30;
  const weekRaw = src.weekStartsOn ?? prev.weekStartsOn ?? 'monday';
  const timeRaw = src.timeFormat ?? prev.timeFormat ?? '12h';
  return {
    aiContextAccess:
      src.aiContextAccess !== undefined
        ? Boolean(src.aiContextAccess)
        : prev.aiContextAccess !== false,
    rememberCompilerDrafts:
      src.rememberCompilerDrafts !== undefined
        ? Boolean(src.rememberCompilerDrafts)
        : prev.rememberCompilerDrafts !== false,
    cacheDailyQuotes:
      src.cacheDailyQuotes !== undefined
        ? Boolean(src.cacheDailyQuotes)
        : prev.cacheDailyQuotes !== false,
    defaultFocusMinutes: clampedFocus,
    weekStartsOn: weekRaw === 'sunday' ? 'sunday' : 'monday',
    timeFormat: timeRaw === '24h' ? '24h' : '12h',
  };
}

function sanitizeUser(user) {
  if (!user) return null;
  const isAdmin = Boolean(user.isAdmin) || isAdminEmail(user.email);
  const lifetimePro = Boolean(user.lifetimePro) || isLifetimeProEmail(user.email);
  const plan = isAdmin || lifetimePro || user.plan === 'pro' ? 'pro' : 'free';
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role || 'Developer',
    bio: user.bio || '',
    status: user.status || 'active',
    isAdmin,
    plan,
    lifetimePro,
    oauthLinked: {
      github: Boolean(user.oauthProviders?.githubId),
      google: Boolean(user.oauthProviders?.googleId),
      githubUsername: user.oauthProviders?.githubUsername || '',
    },
    aiUsage: normalizeDailyUsage(user.aiUsage),
    emailRemindersEnabled: user.emailRemindersEnabled !== false,
    timezone: user.timezone || 'Asia/Karachi',
    preferences: normalizePreferences(user.preferences),
    pushSubscriptionsCount: Array.isArray(user.pushSubscriptions)
      ? user.pushSubscriptions.length
      : 0,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function buildAuthResponse(user) {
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
    const { name, role, bio, timezone, preferences, currentPassword, newPassword } = req.body || {};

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
      if (timezone !== undefined) user.timezone = normalizeTimezone(timezone, user.timezone || 'Asia/Karachi');
      if (preferences && typeof preferences === 'object') {
        user.preferences = normalizePreferences(preferences, user.preferences?.toObject?.() || user.preferences || {});
      }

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
      timezone: timezone !== undefined ? normalizeTimezone(timezone, current.timezone || 'Asia/Karachi') : current.timezone,
      preferences:
        preferences && typeof preferences === 'object'
          ? normalizePreferences(preferences, current.preferences || {})
          : normalizePreferences(current.preferences || {}),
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

    await Promise.all([
      deleteAllTasksForUser(userId),
      deleteAllHabitsForUser(userId),
      deleteAllSnippetsForUser(userId),
      deleteAllSubmissionsForUser(userId),
    ]);
    return res.json({ message: 'Account and all associated data permanently deleted.' });
  } catch (err) {
    next(err);
  }
}

export async function exportUserData(req, res, next) {
  try {
    const userId = String(req.user.id);
    let user = null;
    if (getDbStatus() === 'mongodb') {
      user = await User.findById(userId).lean();
    } else {
      user = getLocalUsers().find((u) => String(u._id) === userId) || null;
    }
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const [tasks, habits, submissions, snippets] = await Promise.all([
      getAllTasksRaw(userId),
      getAllHabitsRaw(userId),
      getSubmissionsForUserRaw(userId),
      getDbStatus() === 'mongodb' ? Snippet.find({ userId }).lean() : Promise.resolve([]),
    ]);

    return res.json({
      exportedAt: new Date().toISOString(),
      account: sanitizeUser(user),
      stats: {
        totalTasks: tasks.length,
        totalHabits: habits.length,
        totalSnippets: snippets.length,
        totalSubmissions: submissions.length,
      },
      tasks,
      habits,
      snippets,
      submissions,
    });
  } catch (err) {
    next(err);
  }
}

export async function requestPasswordReset(req, res, next) {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (!isEmailConfigured()) {
      return res.status(503).json({
        message: 'Email delivery is not configured on this server yet.',
      });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashResetOtp(cleanEmail, otp);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
    const genericMsg =
      'If an account exists for that email, a 6-digit reset code has been sent (valid for 10 minutes).';

    if (getDbStatus() === 'mongodb') {
      const user = await User.findOne({ email: cleanEmail });
      if (!user) {
        return res.json({ message: genericMsg, expiresMinutes: OTP_EXPIRY_MINUTES });
      }
      user.resetCodeHash = otpHash;
      user.resetCodeExpiresAt = expiresAt;
      user.resetCodeAttempts = 0;
      await user.save();

      const mail = await sendPasswordResetEmail({
        to: user.email,
        userName: user.name,
        otp,
        expiresMinutes: OTP_EXPIRY_MINUTES,
      });
      if (!mail.sent) {
        return res.status(502).json({
          message: mail.reason || 'Could not send reset email. Please try again.',
        });
      }
      return res.json({ message: genericMsg, expiresMinutes: OTP_EXPIRY_MINUTES });
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => u.email === cleanEmail);
    if (idx === -1) {
      return res.json({ message: genericMsg, expiresMinutes: OTP_EXPIRY_MINUTES });
    }
    const nextUsers = [...users];
    nextUsers[idx] = {
      ...nextUsers[idx],
      resetCodeHash: otpHash,
      resetCodeExpiresAt: expiresAt.toISOString(),
      resetCodeAttempts: 0,
    };
    setLocalUsers(nextUsers);

    const mail = await sendPasswordResetEmail({
      to: nextUsers[idx].email,
      userName: nextUsers[idx].name,
      otp,
      expiresMinutes: OTP_EXPIRY_MINUTES,
    });
    if (!mail.sent) {
      return res.status(502).json({
        message: mail.reason || 'Could not send reset email. Please try again.',
      });
    }
    return res.json({ message: genericMsg, expiresMinutes: OTP_EXPIRY_MINUTES });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordWithOtp(req, res, next) {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').replace(/\s+/g, '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword =
      req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : newPassword;

    if (!EMAIL_RE.test(cleanEmail)) {
      return res.status(400).json({ message: 'Valid email address is required.' });
    }
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ message: 'Please enter the 6-digit code sent to your email.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' });
    }
    const pwError = validatePasswordStrength(newPassword);
    if (pwError) {
      return res.status(400).json({ message: pwError });
    }

    const incomingHash = hashResetOtp(cleanEmail, otp);

    if (getDbStatus() === 'mongodb') {
      const user = await User.findOne({ email: cleanEmail }).select(
        '+passwordHash +resetCodeHash +resetCodeExpiresAt +resetCodeAttempts'
      );
      if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt) {
        return res.status(400).json({ message: 'Invalid or expired verification code.' });
      }
      if (Date.now() > new Date(user.resetCodeExpiresAt).getTime()) {
        user.resetCodeHash = '';
        user.resetCodeExpiresAt = null;
        user.resetCodeAttempts = 0;
        await user.save();
        return res.status(400).json({ message: 'Verification code has expired. Request a new code.' });
      }
      if ((Number(user.resetCodeAttempts) || 0) >= MAX_OTP_ATTEMPTS) {
        user.resetCodeHash = '';
        user.resetCodeExpiresAt = null;
        await user.save();
        return res.status(429).json({ message: 'Too many wrong attempts. Request a new reset code.' });
      }
      if (!safeHexEqual(incomingHash, user.resetCodeHash)) {
        user.resetCodeAttempts = (Number(user.resetCodeAttempts) || 0) + 1;
        await user.save();
        return res.status(400).json({ message: 'Incorrect verification code.' });
      }

      user.passwordHash = hashPassword(newPassword);
      user.tokenVersion = (Number(user.tokenVersion) || 0) + 1;
      user.status = 'active';
      user.resetCodeHash = '';
      user.resetCodeExpiresAt = null;
      user.resetCodeAttempts = 0;
      const saved = await user.save();
      return res.json({
        message: 'Password updated successfully.',
        ...buildAuthResponse(saved),
      });
    }

    const users = getLocalUsers();
    const idx = users.findIndex((u) => u.email === cleanEmail);
    const target = idx !== -1 ? users[idx] : null;
    if (!target || !target.resetCodeHash || !target.resetCodeExpiresAt) {
      return res.status(400).json({ message: 'Invalid or expired verification code.' });
    }
    if (Date.now() > new Date(target.resetCodeExpiresAt).getTime()) {
      return res.status(400).json({ message: 'Verification code has expired. Request a new code.' });
    }
    if ((Number(target.resetCodeAttempts) || 0) >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many wrong attempts. Request a new reset code.' });
    }
    if (!safeHexEqual(incomingHash, target.resetCodeHash)) {
      const nextUsers = [...users];
      nextUsers[idx] = { ...target, resetCodeAttempts: (Number(target.resetCodeAttempts) || 0) + 1 };
      setLocalUsers(nextUsers);
      return res.status(400).json({ message: 'Incorrect verification code.' });
    }

    const updated = {
      ...target,
      passwordHash: hashPassword(newPassword),
      tokenVersion: (Number(target.tokenVersion) || 0) + 1,
      status: 'active',
      resetCodeHash: '',
      resetCodeExpiresAt: null,
      resetCodeAttempts: 0,
      updatedAt: new Date().toISOString(),
    };
    const nextUsers = [...users];
    nextUsers[idx] = updated;
    setLocalUsers(nextUsers);
    return res.json({
      message: 'Password updated successfully.',
      ...buildAuthResponse(updated),
    });
  } catch (err) {
    next(err);
  }
}
