import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { isAdminEmail, isLifetimeProEmail } from '../middleware/authMiddleware.js';
import { getLocalUsers, setLocalUsers } from './localStore.js';

function getUtcDateISO(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

function parsePositiveEnvInt(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function getLimitsForPlan(plan = 'free', isAdmin = false, lifetimePro = false) {
  if (isAdmin || lifetimePro || String(plan).toLowerCase() === 'pro') {
    return {
      chatCount: parsePositiveEnvInt('AI_PRO_DAILY_CHATS', 500),
      ttsCount: parsePositiveEnvInt('AI_PRO_DAILY_TTS', 500),
      liveSeconds: parsePositiveEnvInt('AI_PRO_DAILY_LIVE_SECONDS', 7200), // 120 min/day
    };
  }
  return {
    chatCount: parsePositiveEnvInt('AI_FREE_DAILY_CHATS', 30),
    ttsCount: parsePositiveEnvInt('AI_FREE_DAILY_TTS', 40),
    liveSeconds: parsePositiveEnvInt('AI_FREE_DAILY_LIVE_SECONDS', 600), // 10 min/day
  };
}

export function normalizeDailyUsage(rawUsage = {}, todayISO = getUtcDateISO()) {
  const src = rawUsage && typeof rawUsage === 'object' ? rawUsage : {};
  if (src.dateISO !== todayISO) {
    return {
      dateISO: todayISO,
      chatCount: 0,
      ttsCount: 0,
      liveSeconds: 0,
    };
  }
  return {
    dateISO: todayISO,
    chatCount: Math.max(0, Math.floor(Number(src.chatCount) || 0)),
    ttsCount: Math.max(0, Math.floor(Number(src.ttsCount) || 0)),
    liveSeconds: Math.max(0, Math.floor(Number(src.liveSeconds) || 0)),
  };
}

function buildQuotaPayload(plan, isAdmin, usage, lifetimePro = false) {
  const resolvedPlan =
    isAdmin || lifetimePro || String(plan || 'free').toLowerCase() === 'pro' ? 'pro' : 'free';
  const limits = getLimitsForPlan(resolvedPlan, isAdmin, lifetimePro);
  return {
    plan: resolvedPlan,
    lifetimePro: Boolean(lifetimePro),
    isAdmin: Boolean(isAdmin),
    dateISO: usage.dateISO,
    usage: {
      chatCount: usage.chatCount,
      ttsCount: usage.ttsCount,
      liveSeconds: usage.liveSeconds,
    },
    limits,
    remaining: {
      chatCount: Math.max(0, limits.chatCount - usage.chatCount),
      ttsCount: Math.max(0, limits.ttsCount - usage.ttsCount),
      liveSeconds: Math.max(0, limits.liveSeconds - usage.liveSeconds),
    },
  };
}

function getUserAccessFlags(user) {
  if (!user) return { isAdmin: false, lifetimePro: false };
  return {
    isAdmin: Boolean(user.isAdmin) || isAdminEmail(user.email),
    lifetimePro: Boolean(user.lifetimePro) || isLifetimeProEmail(user.email),
  };
}

export async function getUserQuotaStatus(userId) {
  const todayISO = getUtcDateISO();
  let user = null;

  if (getDbStatus() === 'mongodb') {
    user = await User.findById(userId).select('plan isAdmin lifetimePro email aiUsage').lean();
  } else {
    user = getLocalUsers().find((u) => String(u._id) === String(userId)) || null;
  }

  if (!user) {
    return buildQuotaPayload('free', false, normalizeDailyUsage({}, todayISO), false);
  }

  const usage = normalizeDailyUsage(user.aiUsage, todayISO);
  const { isAdmin, lifetimePro } = getUserAccessFlags(user);
  return buildQuotaPayload(user.plan, isAdmin, usage, lifetimePro);
}

/**
 * Checks and increments daily AI usage atomically.
 * kind: 'chatCount' | 'ttsCount' | 'liveSeconds'
 */
export async function consumeAiQuota(userId, kind, amount = 1) {
  const validKinds = new Set(['chatCount', 'ttsCount', 'liveSeconds']);
  if (!validKinds.has(kind)) {
    throw new Error(`Invalid AI quota kind: ${kind}`);
  }
  const inc = Math.max(0, Math.floor(Number(amount) || 0));
  const todayISO = getUtcDateISO();

  if (getDbStatus() === 'mongodb') {
    const user = await User.findById(userId).select('plan isAdmin lifetimePro email aiUsage');
    if (!user) return { allowed: false, message: 'User not found.' };

    const { isAdmin: admin, lifetimePro } = getUserAccessFlags(user);
    const limits = getLimitsForPlan(user.plan, admin, lifetimePro);
    const current = normalizeDailyUsage(user.aiUsage, todayISO);

    // liveSeconds are persisted on session close so we record actual time consumed up to the cap
    if (kind !== 'liveSeconds' && current[kind] + inc > limits[kind]) {
      return {
        allowed: false,
        statusCode: 429,
        quota: buildQuotaPayload(user.plan, admin, current, lifetimePro),
        message:
          kind === 'chatCount'
            ? `Daily AI chat limit reached (${limits.chatCount}/day on ${user.plan || 'free'} plan). Resets at 00:00 UTC.`
            : `Daily Gemini voice synthesis limit reached (${limits.ttsCount}/day). Cached audio still plays free.`,
      };
    }

    current[kind] =
      kind === 'liveSeconds'
        ? Math.min(limits.liveSeconds, current[kind] + inc)
        : current[kind] + inc;

    user.aiUsage = current;
    await user.save();

    return {
      allowed: true,
      quota: buildQuotaPayload(user.plan, admin, current, lifetimePro),
    };
  }

  const users = getLocalUsers();
  const idx = users.findIndex((u) => String(u._id) === String(userId));
  if (idx === -1) return { allowed: false, message: 'User not found.' };

  const target = users[idx];
  const { isAdmin: admin, lifetimePro } = getUserAccessFlags(target);
  const limits = getLimitsForPlan(target.plan, admin, lifetimePro);
  const current = normalizeDailyUsage(target.aiUsage, todayISO);

  if (kind !== 'liveSeconds' && current[kind] + inc > limits[kind]) {
    return {
      allowed: false,
      statusCode: 429,
      quota: buildQuotaPayload(target.plan, admin, current, lifetimePro),
      message: `Daily AI limit reached (${limits[kind]}/day). Resets at 00:00 UTC.`,
    };
  }

  current[kind] =
    kind === 'liveSeconds'
      ? Math.min(limits.liveSeconds, current[kind] + inc)
      : current[kind] + inc;
  target.aiUsage = current;
  setLocalUsers(users);

  return {
    allowed: true,
    quota: buildQuotaPayload(target.plan, admin, current, lifetimePro),
  };
}
