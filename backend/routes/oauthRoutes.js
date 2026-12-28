import crypto from 'crypto';
import { Router } from 'express';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { hashPassword } from '../utils/authCrypto.js';
import { getLocalUsers, setLocalUsers } from '../utils/localStore.js';
import { buildAuthResponse } from '../controllers/authController.js';

const router = Router();

function getClientOrigin() {
  const first = String(process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean)[0];
  return first || 'http://localhost:5173';
}

function getCallbackBase(req) {
  const configured = String(process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || 5000}`;
  return `${proto}://${host}`;
}

function getStateSecret() {
  return String(process.env.JWT_SECRET || process.env.MONGO_URI || 'devtracker-oauth-state-secret');
}

function signOAuthState(provider) {
  const ts = Date.now();
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = `${provider}.${ts}.${nonce}`;
  const sig = crypto.createHmac('sha256', getStateSecret()).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function verifyOAuthState(state, expectedProvider) {
  const parts = String(state || '').split('.');
  if (parts.length !== 4) return false;
  const [provider, tsStr, nonce, sig] = parts;
  if (provider !== expectedProvider || !nonce || !sig) return false;
  const ts = Number(tsStr);
  if (!Number.isFinite(ts) || Date.now() - ts > 10 * 60 * 1000 || ts > Date.now() + 60000) {
    return false;
  }
  const expectedSig = crypto
    .createHmac('sha256', getStateSecret())
    .update(`${provider}.${tsStr}.${nonce}`)
    .digest('hex');
  if (expectedSig.length !== sig.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expectedSig, 'hex'), Buffer.from(sig, 'hex'));
  } catch {
    return false;
  }
}

function redirectWithError(res, message) {
  const url = `${getClientOrigin()}/?oauth_error=${encodeURIComponent(message)}`;
  return res.redirect(url);
}

async function upsertOAuthUser({ provider, providerId, email, name, username = '' }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || username || 'DevTracker User').trim().slice(0, 80);
  const idField = provider === 'github' ? 'githubId' : 'googleId';

  if (getDbStatus() === 'mongodb') {
    let user = await User.findOne({
      $or: [
        { [`oauthProviders.${idField}`]: String(providerId) },
        ...(cleanEmail ? [{ email: cleanEmail }] : []),
      ],
    });

    if (user) {
      user.oauthProviders = {
        ...(user.oauthProviders?.toObject?.() || user.oauthProviders || {}),
        [idField]: String(providerId),
        ...(provider === 'github' && username ? { githubUsername: username } : {}),
      };
      if (user.status === 'deactivated') user.status = 'active';
      await user.save();
      return user;
    }

    const randomPassword = crypto.randomBytes(32).toString('hex');
    return User.create({
      name: cleanName,
      email: cleanEmail,
      passwordHash: hashPassword(randomPassword),
      tokenVersion: 0,
      role: 'Developer',
      bio: '',
      status: 'active',
      emailRemindersEnabled: true,
      timezone: 'Asia/Karachi',
      oauthProviders: {
        githubId: provider === 'github' ? String(providerId) : '',
        googleId: provider === 'google' ? String(providerId) : '',
        githubUsername: provider === 'github' ? username : '',
      },
      pushSubscriptions: [],
    });
  }

  // localStore fallback
  const users = getLocalUsers();
  let user = users.find(
    (u) =>
      u.oauthProviders?.[idField] === String(providerId) ||
      (cleanEmail && u.email === cleanEmail)
  );
  const now = new Date().toISOString();
  if (user) {
    user.oauthProviders = {
      ...(user.oauthProviders || {}),
      [idField]: String(providerId),
      ...(provider === 'github' && username ? { githubUsername: username } : {}),
    };
    if (user.status === 'deactivated') user.status = 'active';
    user.updatedAt = now;
    setLocalUsers(users);
    return user;
  }

  user = {
    _id: `usr_${crypto.randomBytes(10).toString('hex')}`,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(crypto.randomBytes(32).toString('hex')),
    tokenVersion: 0,
    role: 'Developer',
    bio: '',
    status: 'active',
    emailRemindersEnabled: true,
    timezone: 'Asia/Karachi',
    oauthProviders: {
      githubId: provider === 'github' ? String(providerId) : '',
      googleId: provider === 'google' ? String(providerId) : '',
      githubUsername: provider === 'github' ? username : '',
    },
    pushSubscriptions: [],
    createdAt: now,
    updatedAt: now,
  };
  users.push(user);
  setLocalUsers(users);
  return user;
}

router.get('/providers', (_req, res) => {
  res.json({
    github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
    google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  });
});

// === GITHUB OAUTH 2.0 ===
router.get('/github', (req, res) => {
  const clientId = String(process.env.GITHUB_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GITHUB_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.status(503).json({
      message: 'GitHub OAuth is not configured yet. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in backend/.env.',
    });
  }
  const state = signOAuthState('github');
  const redirectUri = `${getCallbackBase(req)}/api/auth/oauth/github/callback`;
  const authUrl =
    `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&scope=${encodeURIComponent('read:user user:email')}` +
    `&state=${encodeURIComponent(state)}`;
  return res.redirect(authUrl);
});

router.get('/github/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error || !code) return redirectWithError(res, 'GitHub login was cancelled.');
    if (!verifyOAuthState(state, 'github')) {
      return redirectWithError(res, 'Invalid or expired GitHub login state.');
    }

    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code: String(code),
      }),
    });
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson?.access_token;
    if (!accessToken) {
      return redirectWithError(res, 'Could not exchange GitHub authorization code.');
    }

    const ghHeaders = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'DevTracker/1.0',
    };
    const [profileRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', { headers: ghHeaders }),
      fetch('https://api.github.com/user/emails', { headers: ghHeaders }),
    ]);
    const profile = await profileRes.json();
    const emails = await emailsRes.json().catch(() => []);
    const primaryEmail =
      (Array.isArray(emails) &&
        (emails.find((e) => e.primary && e.verified)?.email ||
          emails.find((e) => e.verified)?.email)) ||
      profile?.email;

    if (!profile?.id || !primaryEmail) {
      return redirectWithError(res, 'Could not read a verified email from your GitHub account.');
    }

    const user = await upsertOAuthUser({
      provider: 'github',
      providerId: profile.id,
      email: primaryEmail,
      name: profile.name || profile.login,
      username: profile.login || '',
    });

    const { token } = buildAuthResponse(user);
    return res.redirect(
      `${getClientOrigin()}/?oauth_token=${encodeURIComponent(token)}&oauth_provider=github`
    );
  } catch (err) {
    console.error('[GitHub OAuth Error]', err);
    return redirectWithError(res, 'GitHub authentication failed. Please try again.');
  }
});

// === GOOGLE OAUTH 2.0 ===
router.get('/google', (req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    return res.status(503).json({
      message: 'Google OAuth is not configured yet. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend/.env.',
    });
  }
  const state = signOAuthState('google');
  const redirectUri = `${getCallbackBase(req)}/api/auth/oauth/google/callback`;
  const authUrl =
    `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent('openid email profile')}` +
    `&prompt=select_account` +
    `&state=${encodeURIComponent(state)}`;
  return res.redirect(authUrl);
});

router.get('/google/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query;
    if (error || !code) return redirectWithError(res, 'Google login was cancelled.');
    if (!verifyOAuthState(state, 'google')) {
      return redirectWithError(res, 'Invalid or expired Google login state.');
    }

    const redirectUri = `${getCallbackBase(req)}/api/auth/oauth/google/callback`;
    const body = new URLSearchParams({
      code: String(code),
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const tokenJson = await tokenRes.json();
    const accessToken = tokenJson?.access_token;
    if (!accessToken) {
      return redirectWithError(res, 'Could not exchange Google authorization code.');
    }

    const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const info = await infoRes.json();
    if (!info?.sub || !info?.email) {
      return redirectWithError(res, 'Could not read email profile from Google.');
    }

    const user = await upsertOAuthUser({
      provider: 'google',
      providerId: info.sub,
      email: info.email,
      name: info.name || info.email.split('@')[0],
    });

    const { token } = buildAuthResponse(user);
    return res.redirect(
      `${getClientOrigin()}/?oauth_token=${encodeURIComponent(token)}&oauth_provider=google`
    );
  } catch (err) {
    console.error('[Google OAuth Error]', err);
    return redirectWithError(res, 'Google authentication failed. Please try again.');
  }
});

export default router;
