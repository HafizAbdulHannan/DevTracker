import crypto from 'crypto';
import mongoose from 'mongoose';
import { Router } from 'express';
import Submission from '../models/Submission.js';
import { getDbStatus } from '../config/db.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createRateLimiter } from '../middleware/securityMiddleware.js';

const router = Router();

const VALID_TYPES = new Set(['contact', 'feedback', 'review', 'question', 'suggestion', 'report']);
const PUBLIC_TYPES = new Set(['review', 'suggestion']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', '']);
const VALID_SEVERITIES = new Set(['low', 'medium', 'high', 'critical', '']);

const memorySubmissions = [];

const submitLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 25,
  message: 'Too many submissions in a short time. Please wait a few minutes.',
});

export async function deleteAllSubmissionsForUser(userId) {
  const uid = String(userId);
  if (getDbStatus() === 'mongodb') {
    await Submission.deleteMany({ userId: uid });
    return;
  }
  for (let i = memorySubmissions.length - 1; i >= 0; i -= 1) {
    if (memorySubmissions[i].userId === uid) memorySubmissions.splice(i, 1);
  }
}

export async function getSubmissionsForUserRaw(userId) {
  const uid = String(userId);
  if (getDbStatus() === 'mongodb') {
    return Submission.find({ userId: uid }).sort({ createdAt: -1 }).lean();
  }
  return memorySubmissions
    .filter((s) => s.userId === uid)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function serializeSubmission(doc, viewerUserId, isPublic) {
  const upvotes = Array.isArray(doc.upvotes) ? doc.upvotes.map(String) : [];
  const isMine = String(doc.userId) === String(viewerUserId);
  return {
    id: String(doc._id),
    type: doc.type,
    authorName: doc.authorName || 'DevTracker User',
    authorRole: doc.authorRole || 'Developer',
    ...(isMine || !isPublic ? { authorEmail: doc.authorEmail || '' } : {}),
    category: doc.category || '',
    subject: doc.subject || '',
    message: doc.message,
    rating: doc.rating ?? null,
    priority: doc.priority || '',
    severity: doc.severity || '',
    diagnostics: doc.diagnostics || '',
    status: doc.status || 'open',
    adminReply: doc.adminReply || '',
    repliedAt: doc.repliedAt || null,
    repliedBy: doc.repliedBy || '',
    upvotesCount: upvotes.length,
    hasUpvoted: upvotes.includes(String(viewerUserId)),
    isMine,
    createdAt: doc.createdAt,
  };
}

// Public non-PII reviews showcase for Landing Page SEO & social proof
router.get('/public-reviews', async (_req, res, next) => {
  try {
    let docs = [];
    if (getDbStatus() === 'mongodb') {
      docs = await Submission.find({ type: 'review' })
        .select('authorName authorRole subject message rating createdAt')
        .sort({ createdAt: -1 })
        .limit(40)
        .lean();
    } else {
      docs = memorySubmissions
        .filter((s) => s.type === 'review')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 40);
    }

    const rated = docs.filter((d) => Number(d.rating) >= 1 && Number(d.rating) <= 5);
    const totalReviews = rated.length;
    const sum = rated.reduce((acc, r) => acc + Number(r.rating), 0);
    const averageRating = totalReviews > 0 ? Math.round((sum / totalReviews) * 10) / 10 : 0;

    return res.json({
      averageRating,
      totalReviews,
      reviews: docs.slice(0, 6).map((d) => ({
        id: String(d._id),
        authorName: d.authorName || 'Developer',
        authorRole: d.authorRole || 'Developer',
        subject: d.subject || '',
        message: d.message,
        rating: d.rating || 5,
        createdAt: d.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// All remaining community routes require authentication
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const userId = String(req.user.id);
    const type = String(req.query.type || '').trim().toLowerCase();

    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ message: 'Invalid submission type.' });
    }

    const isPublic = PUBLIC_TYPES.has(type);
    const filter = isPublic ? { type } : { type, userId };

    let docs;
    if (getDbStatus() === 'mongodb') {
      docs = await Submission.find(filter).sort({ createdAt: -1 }).limit(80).lean();
    } else {
      docs = memorySubmissions
        .filter((s) => s.type === type && (isPublic || s.userId === userId))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 80);
    }

    const items = docs.map((d) => serializeSubmission(d, userId, isPublic));

    let averageRating = 0;
    let totalReviews = 0;
    const ratingDistribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };

    if (type === 'review') {
      const rated = docs.filter((d) => Number(d.rating) >= 1 && Number(d.rating) <= 5);
      totalReviews = rated.length;
      if (totalReviews > 0) {
        let sum = 0;
        for (const r of rated) {
          const val = Math.round(Number(r.rating));
          sum += val;
          ratingDistribution[val] = (ratingDistribution[val] || 0) + 1;
        }
        averageRating = Math.round((sum / totalReviews) * 10) / 10;
      }
    }

    return res.json({
      type,
      items,
      ...(type === 'review' ? { averageRating, totalReviews, ratingDistribution } : {}),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', submitLimiter, async (req, res, next) => {
  try {
    const userId = String(req.user.id);
    const type = String(req.body?.type || '').trim().toLowerCase();
    if (!VALID_TYPES.has(type)) {
      return res.status(400).json({ message: 'Invalid submission type.' });
    }

    const message = String(req.body?.message || '').trim().slice(0, 2500);
    if (message.length < 5) {
      return res.status(400).json({ message: 'Please write at least 5 characters.' });
    }

    const subject = String(req.body?.subject || '').trim().slice(0, 140);
    const category = String(req.body?.category || '').trim().slice(0, 60);
    const rawPriority = String(req.body?.priority || '').trim().toLowerCase();
    const priority = VALID_PRIORITIES.has(rawPriority) ? rawPriority : '';
    const rawSeverity = String(req.body?.severity || '').trim().toLowerCase();
    const severity = VALID_SEVERITIES.has(rawSeverity) ? rawSeverity : '';
    const diagnostics = String(req.body?.diagnostics || '').trim().slice(0, 300);

    let rating = null;
    if (req.body?.rating !== undefined && req.body?.rating !== null && req.body?.rating !== '') {
      const num = Math.round(Number(req.body.rating));
      if (Number.isFinite(num) && num >= 1 && num <= 5) {
        rating = num;
      }
    }

    if (type === 'review' && !rating) {
      return res.status(400).json({ message: 'Please select a star rating between 1 and 5.' });
    }

    const authorName = String(req.body?.authorName || req.user.name || 'DevTracker User')
      .trim()
      .slice(0, 80);
    const authorEmail = String(req.body?.authorEmail || req.user.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 120);
    const authorRole = String(req.user.role || 'Developer').trim().slice(0, 60);

    const payload = {
      userId,
      authorName: authorName || 'DevTracker User',
      authorEmail,
      authorRole,
      type,
      category,
      subject,
      message,
      rating,
      priority: type === 'suggestion' ? priority || 'medium' : priority,
      severity: type === 'report' ? severity || 'medium' : '',
      diagnostics: type === 'report' ? diagnostics : '',
      status: 'open',
      upvotes: type === 'suggestion' ? [userId] : [],
    };

    let created;
    if (getDbStatus() === 'mongodb') {
      created = await Submission.create(payload);
    } else {
      const now = new Date().toISOString();
      created = {
        _id: `sub_${crypto.randomBytes(10).toString('hex')}`,
        ...payload,
        createdAt: now,
        updatedAt: now,
      };
      memorySubmissions.unshift(created);
    }

    return res.status(201).json({
      submission: serializeSubmission(created, userId, PUBLIC_TYPES.has(type)),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/upvote', async (req, res, next) => {
  try {
    const userId = String(req.user.id);
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(404).json({ message: 'Suggestion not found.' });
      }
      const doc = await Submission.findById(id);
      if (!doc || doc.type !== 'suggestion') {
        return res.status(404).json({ message: 'Suggestion not found.' });
      }
      const current = new Set((doc.upvotes || []).map(String));
      let hasUpvoted;
      if (current.has(userId)) {
        current.delete(userId);
        hasUpvoted = false;
      } else {
        current.add(userId);
        hasUpvoted = true;
      }
      doc.upvotes = Array.from(current);
      await doc.save();
      return res.json({
        id: String(doc._id),
        upvotesCount: doc.upvotes.length,
        hasUpvoted,
      });
    }

    const doc = memorySubmissions.find((s) => String(s._id) === id && s.type === 'suggestion');
    if (!doc) return res.status(404).json({ message: 'Suggestion not found.' });
    const current = new Set((doc.upvotes || []).map(String));
    let hasUpvoted;
    if (current.has(userId)) {
      current.delete(userId);
      hasUpvoted = false;
    } else {
      current.add(userId);
      hasUpvoted = true;
    }
    doc.upvotes = Array.from(current);
    return res.json({
      id: String(doc._id),
      upvotesCount: doc.upvotes.length,
      hasUpvoted,
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const userId = String(req.user.id);
    const { id } = req.params;

    if (getDbStatus() === 'mongodb') {
      if (!mongoose.isValidObjectId(id)) {
        return res.status(404).json({ message: 'Submission not found.' });
      }
      const deleted = await Submission.findOneAndDelete({ _id: id, userId });
      if (!deleted) {
        return res.status(404).json({ message: 'Submission not found.' });
      }
      return res.json({ message: 'Deleted successfully.', id });
    }

    const idx = memorySubmissions.findIndex((s) => String(s._id) === id && s.userId === userId);
    if (idx === -1) return res.status(404).json({ message: 'Submission not found.' });
    memorySubmissions.splice(idx, 1);
    return res.json({ message: 'Deleted successfully.', id });
  } catch (err) {
    next(err);
  }
});

export default router;
