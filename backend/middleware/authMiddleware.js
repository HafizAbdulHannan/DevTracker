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

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ message: 'Please login to continue.' });
    }

    const payload = verifyJwt(token);
    if (!payload?.sub) {
      return res.status(401).json({ message: 'Session expired or invalid. Please login again.' });
    }

    const userId = String(payload.sub);
    let user = null;

    if (getDbStatus() === 'mongodb') {
      user = await User.findById(userId).lean();
    } else {
      user = getLocalUsers().find((u) => String(u._id) === userId) || null;
    }

    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'Account is inactive or no longer exists. Please login again.' });
    }

    if ((Number(user.tokenVersion) || 0) !== (Number(payload.tv) || 0)) {
      return res.status(401).json({ message: 'Session was revoked. Please login again.' });
    }

    req.user = {
      id: String(user._id),
      email: user.email,
      name: user.name,
      role: user.role || 'Developer',
    };
    next();
  } catch (err) {
    next(err);
  }
}
