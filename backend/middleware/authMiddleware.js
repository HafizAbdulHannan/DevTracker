import { verifyJwt } from '../utils/authCrypto.js';

function extractToken(req) {
  const header = req.headers?.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

export function optionalAuth(req, _res, next) {
  const token = extractToken(req);
  if (token) {
    const payload = verifyJwt(token);
    if (payload?.sub) {
      req.user = {
        id: String(payload.sub),
        email: payload.email || '',
        name: payload.name || '',
      };
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Authentication required. Please sign in.' });
  }
  const payload = verifyJwt(token);
  if (!payload?.sub) {
    return res.status(401).json({ message: 'Session expired or invalid. Please sign in again.' });
  }
  req.user = {
    id: String(payload.sub),
    email: payload.email || '',
    name: payload.name || '',
  };
  next();
}
