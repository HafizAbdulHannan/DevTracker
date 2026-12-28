import mongoose from 'mongoose';
import { Router } from 'express';
import User from '../models/User.js';
import Task from '../models/Task.js';
import Habit from '../models/Habit.js';
import Snippet from '../models/Snippet.js';
import Submission from '../models/Submission.js';
import { getDbStatus } from '../config/db.js';
import { isAdminEmail, isLifetimeProEmail } from '../middleware/authMiddleware.js';
import { getLocalUsers, setLocalUsers } from '../utils/localStore.js';
import { normalizeDailyUsage } from '../utils/aiQuota.js';

const router = Router();
const VALID_STATUSES = new Set(['open', 'reviewed', 'planned', 'answered']);
const VALID_TYPES = new Set(['report', 'contact', 'feedback', 'review', 'question', 'suggestion']);

router.get('/overview', async (_req, res, next) => {
  try {
    const todayISO = new Date().toISOString().slice(0, 10);

    if (getDbStatus() !== 'mongodb') {
      const users = getLocalUsers();
      return res.json({
        users: users.length,
        proUsers: users.filter(
          (u) => u.plan === 'pro' || u.lifetimePro || u.isAdmin || isLifetimeProEmail(u.email)
        ).length,
        tasks: 0,
        habits: 0,
        snippets: 0,
        openReports: 0,
        totalSubmissions: 0,
        submissionsByType: {},
        averageRating: 0,
        todayAiChats: 0,
        todayLiveSeconds: 0,
      });
    }

    const [
      usersCount,
      proUsersCount,
      tasksCount,
      habitsCount,
      snippetsCount,
      submissions,
      aiUsers,
    ] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ $or: [{ plan: 'pro' }, { lifetimePro: true }, { isAdmin: true }] }),
      Task.countDocuments({}),
      Habit.countDocuments({}),
      Snippet.countDocuments({}),
      Submission.find({}).select('type status rating').lean(),
      User.find({ 'aiUsage.dateISO': todayISO }).select('aiUsage').lean(),
    ]);

    const submissionsByType = {};
    let openReports = 0;
    let ratingSum = 0;
    let ratingCount = 0;

    for (const s of submissions) {
      submissionsByType[s.type] = (submissionsByType[s.type] || 0) + 1;
      if (s.type === 'report' && s.status === 'open') openReports += 1;
      if (s.type === 'review' && Number(s.rating) >= 1 && Number(s.rating) <= 5) {
        ratingSum += Number(s.rating);
        ratingCount += 1;
      }
    }

    let todayAiChats = 0;
    let todayLiveSeconds = 0;
    for (const u of aiUsers) {
      const norm = normalizeDailyUsage(u.aiUsage, todayISO);
      todayAiChats += norm.chatCount;
      todayLiveSeconds += norm.liveSeconds;
    }

    return res.json({
      users: usersCount,
      proUsers: proUsersCount,
      tasks: tasksCount,
      habits: habitsCount,
      snippets: snippetsCount,
      openReports,
      totalSubmissions: submissions.length,
      submissionsByType,
      averageRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0,
      todayAiChats,
      todayLiveSeconds,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/submissions', async (req, res, next) => {
  try {
    const type = String(req.query.type || 'all').trim().toLowerCase();
    const status = String(req.query.status || 'all').trim().toLowerCase();
    const filter = {};
    if (type !== 'all' && VALID_TYPES.has(type)) filter.type = type;
    if (status !== 'all' && VALID_STATUSES.has(status)) filter.status = status;

    if (getDbStatus() !== 'mongodb') {
      return res.json({ items: [] });
    }

    const docs = await Submission.find(filter).sort({ createdAt: -1 }).limit(150).lean();
    const items = docs.map((d) => ({
      id: String(d._id),
      type: d.type,
      authorName: d.authorName || 'DevTracker User',
      authorEmail: d.authorEmail || '',
      authorRole: d.authorRole || 'Developer',
      category: d.category || '',
      subject: d.subject || '',
      message: d.message,
      rating: d.rating ?? null,
      priority: d.priority || '',
      severity: d.severity || '',
      diagnostics: d.diagnostics || '',
      status: d.status || 'open',
      adminReply: d.adminReply || '',
      repliedAt: d.repliedAt || null,
      repliedBy: d.repliedBy || '',
      upvotesCount: Array.isArray(d.upvotes) ? d.upvotes.length : 0,
      createdAt: d.createdAt,
    }));

    return res.json({ items });
  } catch (err) {
    return next(err);
  }
});

router.patch('/submissions/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (getDbStatus() !== 'mongodb' || !mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: 'Submission not found.' });
    }

    const updates = {};
    if (req.body?.status !== undefined) {
      const st = String(req.body.status).trim().toLowerCase();
      if (!VALID_STATUSES.has(st)) {
        return res.status(400).json({ message: 'Invalid submission status.' });
      }
      updates.status = st;
    }
    if (req.body?.adminReply !== undefined) {
      const reply = String(req.body.adminReply || '').trim().slice(0, 2000);
      updates.adminReply = reply;
      if (reply) {
        updates.repliedAt = new Date();
        updates.repliedBy = req.user.name || 'DevTracker Owner';
        if (!updates.status) updates.status = 'answered';
      } else {
        updates.repliedAt = null;
        updates.repliedBy = '';
      }
    }

    const updated = await Submission.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Submission not found.' });

    return res.json({
      submission: {
        id: String(updated._id),
        status: updated.status,
        adminReply: updated.adminReply || '',
        repliedAt: updated.repliedAt || null,
        repliedBy: updated.repliedBy || '',
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/submissions/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (getDbStatus() !== 'mongodb' || !mongoose.isValidObjectId(id)) {
      return res.status(404).json({ message: 'Submission not found.' });
    }
    const deleted = await Submission.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ message: 'Submission not found.' });
    return res.json({ message: 'Submission deleted.', id });
  } catch (err) {
    return next(err);
  }
});

router.get('/users', async (_req, res, next) => {
  try {
    const todayISO = new Date().toISOString().slice(0, 10);
    let docs;
    if (getDbStatus() === 'mongodb') {
      docs = await User.find({})
        .select('name email role status plan lifetimePro isAdmin oauthProviders aiUsage createdAt')
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();
    } else {
      docs = getLocalUsers();
    }

    const users = docs.map((u) => {
      const admin = Boolean(u.isAdmin) || isAdminEmail(u.email);
      const lifetimePro = Boolean(u.lifetimePro) || isLifetimeProEmail(u.email);
      return {
        id: String(u._id),
        name: u.name,
        email: u.email,
        role: u.role || 'Developer',
        status: u.status || 'active',
        plan: admin || lifetimePro || u.plan === 'pro' ? 'pro' : 'free',
        lifetimePro,
        isAdmin: admin,
        oauthGithub: Boolean(u.oauthProviders?.githubId),
        oauthGoogle: Boolean(u.oauthProviders?.googleId),
        aiUsage: normalizeDailyUsage(u.aiUsage, todayISO),
        createdAt: u.createdAt,
      };
    });

    return res.json({ users });
  } catch (err) {
    return next(err);
  }
});

router.patch('/users/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const isMongo = getDbStatus() === 'mongodb';

    let target = null;
    let localList = null;
    if (isMongo) {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(404).json({ message: 'User not found.' });
      }
      target = await User.findById(id).select('name email plan lifetimePro isAdmin').lean();
    } else {
      localList = getLocalUsers();
      target = localList.find((u) => String(u._id) === String(id)) || null;
    }
    if (!target) return res.status(404).json({ message: 'User not found.' });

    const updates = {};

    if (req.body?.lifetimePro !== undefined) {
      const nextLifetime = Boolean(req.body.lifetimePro);
      if (!nextLifetime && isLifetimeProEmail(target.email)) {
        return res.status(400).json({ message: 'This owner account has protected Lifetime Pro status.' });
      }
      updates.lifetimePro = nextLifetime;
      if (nextLifetime) {
        updates.plan = 'pro';
      }
    }

    if (req.body?.plan !== undefined) {
      const p = String(req.body.plan).trim().toLowerCase();
      if (p !== 'free' && p !== 'pro') {
        return res.status(400).json({ message: 'Plan must be free or pro.' });
      }
      if (p === 'free') {
        if (isLifetimeProEmail(target.email)) {
          return res.status(400).json({ message: 'This owner account has protected Lifetime Pro status.' });
        }
        if (target.lifetimePro && req.body?.lifetimePro !== false) {
          updates.lifetimePro = false;
        }
      }
      if (!(updates.lifetimePro === true && p === 'free')) {
        updates.plan = p;
      }
    }

    if (req.body?.isAdmin !== undefined) {
      const nextAdmin = Boolean(req.body.isAdmin);
      if (String(id) === String(req.user.id) && !nextAdmin) {
        return res.status(400).json({ message: 'You cannot revoke your own admin access.' });
      }
      if (!nextAdmin && isAdminEmail(target.email)) {
        return res.status(400).json({ message: 'Cannot revoke owner admin access configured via ADMIN_EMAILS.' });
      }
      updates.isAdmin = nextAdmin;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'No valid update fields provided.' });
    }

    if (isMongo) {
      const updated = await User.findByIdAndUpdate(id, { $set: updates }, { new: true })
        .select('name email plan lifetimePro isAdmin')
        .lean();
      if (!updated) return res.status(404).json({ message: 'User not found.' });
      const admin = Boolean(updated.isAdmin) || isAdminEmail(updated.email);
      const lifetimePro = Boolean(updated.lifetimePro) || isLifetimeProEmail(updated.email);
      return res.json({
        user: {
          id: String(updated._id),
          name: updated.name,
          email: updated.email,
          plan: admin || lifetimePro || updated.plan === 'pro' ? 'pro' : 'free',
          lifetimePro,
          isAdmin: admin,
        },
      });
    }

    Object.assign(target, updates);
    setLocalUsers(localList);
    const admin = Boolean(target.isAdmin) || isAdminEmail(target.email);
    const lifetimePro = Boolean(target.lifetimePro) || isLifetimeProEmail(target.email);
    return res.json({
      user: {
        id: String(target._id),
        name: target.name,
        email: target.email,
        plan: admin || lifetimePro || target.plan === 'pro' ? 'pro' : 'free',
        lifetimePro,
        isAdmin: admin,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
