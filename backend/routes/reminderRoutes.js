import { Router } from 'express';
import User from '../models/User.js';
import { getDbStatus } from '../config/db.js';
import { getLocalUsers, setLocalUsers } from '../utils/localStore.js';
import {
  getVapidPublicKey,
  isEmailConfigured,
  sendReminderEmail,
  sendWebPushNotifications,
} from '../services/notificationService.js';

import { normalizeTimezone } from '../controllers/authController.js';

const router = Router();

async function getUserRecord(userId) {
  if (getDbStatus() === 'mongodb') {
    return User.findById(userId);
  }
  return getLocalUsers().find((u) => String(u._id) === String(userId)) || null;
}

async function saveLocalUserMutation(userId, updater) {
  const users = getLocalUsers();
  const idx = users.findIndex((u) => String(u._id) === String(userId));
  if (idx === -1) return null;
  const next = [...users];
  next[idx] = updater(next[idx]);
  setLocalUsers(next);
  return next[idx];
}

router.get('/status', async (req, res, next) => {
  try {
    const user = await getUserRecord(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    res.json({
      vapidPublicKey: getVapidPublicKey(),
      emailConfigured: isEmailConfigured(),
      emailRemindersEnabled: user.emailRemindersEnabled !== false,
      timezone: user.timezone || 'Asia/Karachi',
      pushSubscriptionsCount: (user.pushSubscriptions || []).length,
      userEmail: user.email,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/push-subscribe', async (req, res, next) => {
  try {
    const { subscription } = req.body || {};
    if (
      !subscription ||
      typeof subscription.endpoint !== 'string' ||
      !subscription.keys?.p256dh ||
      !subscription.keys?.auth
    ) {
      return res.status(400).json({ message: 'Valid Web Push subscription object is required.' });
    }

    const cleanSub = {
      endpoint: subscription.endpoint.trim(),
      expirationTime: subscription.expirationTime ?? null,
      keys: {
        p256dh: String(subscription.keys.p256dh),
        auth: String(subscription.keys.auth),
      },
      userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
      createdAt: new Date().toISOString(),
    };

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(req.user.id);
      if (!user) return res.status(404).json({ message: 'User not found.' });
      const filtered = (user.pushSubscriptions || []).filter(
        (s) => s.endpoint !== cleanSub.endpoint
      );
      user.pushSubscriptions = [...filtered.slice(-4), cleanSub];
      await user.save();
      return res.status(201).json({
        message: 'Background push notifications enabled for this browser.',
        pushSubscriptionsCount: user.pushSubscriptions.length,
      });
    }

    const updated = await saveLocalUserMutation(req.user.id, (u) => {
      const filtered = (u.pushSubscriptions || []).filter(
        (s) => s.endpoint !== cleanSub.endpoint
      );
      return {
        ...u,
        pushSubscriptions: [...filtered.slice(-4), cleanSub],
        updatedAt: new Date().toISOString(),
      };
    });
    if (!updated) return res.status(404).json({ message: 'User not found.' });

    return res.status(201).json({
      message: 'Background push notifications enabled for this browser.',
      pushSubscriptionsCount: updated.pushSubscriptions.length,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/push-unsubscribe', async (req, res, next) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(req.user.id);
      if (!user) return res.status(404).json({ message: 'User not found.' });
      user.pushSubscriptions = endpoint
        ? (user.pushSubscriptions || []).filter((s) => s.endpoint !== endpoint)
        : [];
      await user.save();
      return res.json({
        message: 'Background push notifications disabled.',
        pushSubscriptionsCount: user.pushSubscriptions.length,
      });
    }

    const updated = await saveLocalUserMutation(req.user.id, (u) => ({
      ...u,
      pushSubscriptions: endpoint
        ? (u.pushSubscriptions || []).filter((s) => s.endpoint !== endpoint)
        : [],
      updatedAt: new Date().toISOString(),
    }));
    if (!updated) return res.status(404).json({ message: 'User not found.' });

    return res.json({
      message: 'Background push notifications disabled.',
      pushSubscriptionsCount: updated.pushSubscriptions.length,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/preferences', async (req, res, next) => {
  try {
    const hasEmailPref = req.body?.emailRemindersEnabled !== undefined;
    const hasTz = req.body?.timezone !== undefined;
    const nextEmail = hasEmailPref ? Boolean(req.body.emailRemindersEnabled) : undefined;
    const nextTz = hasTz ? normalizeTimezone(req.body.timezone, '') : '';

    if (getDbStatus() === 'mongodb') {
      const user = await User.findById(req.user.id);
      if (!user) return res.status(404).json({ message: 'User not found.' });
      if (nextEmail !== undefined) user.emailRemindersEnabled = nextEmail;
      if (nextTz) user.timezone = nextTz;
      await user.save();
      return res.json({
        emailRemindersEnabled: user.emailRemindersEnabled,
        timezone: user.timezone || 'Asia/Karachi',
      });
    }

    const updated = await saveLocalUserMutation(req.user.id, (u) => ({
      ...u,
      ...(nextEmail !== undefined ? { emailRemindersEnabled: nextEmail } : {}),
      ...(nextTz ? { timezone: nextTz } : {}),
      updatedAt: new Date().toISOString(),
    }));
    if (!updated) return res.status(404).json({ message: 'User not found.' });

    return res.json({
      emailRemindersEnabled: updated.emailRemindersEnabled !== false,
      timezone: updated.timezone || 'Asia/Karachi',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/test', async (req, res, next) => {
  try {
    const user = await getUserRecord(req.user.id);
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const pushResult = await sendWebPushNotifications(user.pushSubscriptions || [], {
      title: 'DevTracker · Background Push Active',
      body: `Hi ${user.name.split(' ')[0]}, background notifications work even when the browser is closed.`,
      tag: `devtracker-test-${Date.now()}`,
      url: '/',
    });

    const emailResult =
      user.emailRemindersEnabled === false
        ? { sent: false, reason: 'Email reminders are turned off in your preferences.', to: user.email }
        : await sendReminderEmail({
            to: user.email,
            userName: user.name,
            taskTitle: 'DevTracker Test Reminder',
            category: 'System',
            priority: 'high',
            targetMinutes: 0,
            triggerLabel: 'Test Reminder',
            isTest: true,
          });

    return res.json({
      push: pushResult,
      email: emailResult,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
