import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { verifyJwt } from '../utils/authCrypto.js';
import { getLocalUsers } from '../utils/localStore.js';

function extractToken(req) {
  const header = req.headers?.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

export function isAdminEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  const list = String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (list.length > 0) {
    return list.includes(clean);
  }
  const smtpOwner = String(process.env.SMTP_USER || '').trim().toLowerCase();
  return Boolean(smtpOwner) && clean === smtpOwner;
}

export function isLifetimeProEmail(email = '') {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  const list = String(process.env.LIFETIME_PRO_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(clean) || isAdminEmail(clean);
}

async function resolveUserFromToken(token) {
  if (!token) return { error: 'Please login to continue.' };
  const payload = verifyJwt(token);
  if (!payload?.sub) {
    return { error: 'Session expired or invalid. Please login again.' };
  }

  const userId = String(payload.sub);
  let user = null;

  if (getDbStatus() === 'mongodb') {
    user = await User.findById(userId).lean();
  } else {
    user = getLocalUsers().find((u) => String(u._id) === userId) || null;
  }

  if (!user || user.status !== 'active') {
    return { error: 'Account is inactive or no longer exists. Please login again.' };
  }

  if ((Number(user.tokenVersion) || 0) !== (Number(payload.tv) || 0)) {
    return { error: 'Session was revoked. Please login again.' };
  }

  const isAdmin = Boolean(user.isAdmin) || isAdminEmail(user.email);
  const lifetimePro = Boolean(user.lifetimePro) || isLifetimeProEmail(user.email);
  const plan = isAdmin || lifetimePro || user.plan === 'pro' ? 'pro' : 'free';
  return {
    user: {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role || 'Developer',
      plan,
      lifetimePro,
      isAdmin,
    },
  };
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    const result = await resolveUserFromToken(token);
    if (!result.user) {
      return res.status(401).json({ message: result.error });
    }
    req.user = result.user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    const result = await resolveUserFromToken(token);
    req.user = result.user || null;
    return next();
  } catch {
    req.user = null;
    return next();
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: 'Owner admin access required.' });
  }
  return next();
}
