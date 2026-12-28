import './config/loadEnv.js';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import { connectDB, getDbStatus } from './config/db.js';
import { optionalAuth, requireAdmin, requireAuth } from './middleware/authMiddleware.js';
import { securityHeaders } from './middleware/securityMiddleware.js';
import { captureServerException, isSentryConfigured } from './utils/sentry.js';
import authRoutes from './routes/authRoutes.js';
import oauthRoutes from './routes/oauthRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import habitRoutes from './routes/habitRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import quotesRoutes, { startDailyQuoteScheduler } from './routes/quotesRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import compilerRoutes from './routes/compilerRoutes.js';
import devNewsRoutes from './routes/devNewsRoutes.js';
import devHubRoutes from './routes/devHubRoutes.js';
import communityRoutes from './routes/communityRoutes.js';
import { startReminderScheduler } from './services/reminderScheduler.js';
import { attachGeminiLiveBridge } from './services/geminiLiveBridge.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = String(process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin, server-to-server, and health-check requests without an Origin header
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, '');
      if (allowedOrigins.includes('*') || allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
  })
);
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    stack: 'MERN (MongoDB, Express.js, React.js, Node.js)',
    database: getDbStatus(),
    geminiLive: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
    sentryConfigured: isSentryConfigured(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth/oauth', oauthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/admin', requireAuth, requireAdmin, adminRoutes);
app.use('/api/tasks', requireAuth, taskRoutes);
app.use('/api/habits', requireAuth, habitRoutes);
app.use('/api/calendar', requireAuth, calendarRoutes);
app.use('/api/analytics', requireAuth, analyticsRoutes);
app.use('/api/ai', requireAuth, aiRoutes);
app.use('/api/quotes', requireAuth, quotesRoutes);
app.use('/api/reminders', requireAuth, reminderRoutes);
app.use('/api/compiler', optionalAuth, compilerRoutes);
app.use('/api/dev-news', optionalAuth, devNewsRoutes);
app.use('/api/dev-hub', optionalAuth, devHubRoutes);
app.use('/api/community', communityRoutes);

// Single-origin production frontend serving (when built frontend/dist exists)
const frontendDistDir = path.resolve(__dirname, '..', 'frontend', 'dist');
const frontendIndexFile = path.join(frontendDistDir, 'index.html');
const shouldServeFrontend =
  (process.env.NODE_ENV === 'production' || process.env.SERVE_FRONTEND === 'true') &&
  fs.existsSync(frontendIndexFile);

if (shouldServeFrontend) {
  app.get('/sw.js', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(frontendDistDir, 'sw.js'));
  });

  app.get('/manifest.webmanifest', (_req, res) => {
    res.setHeader('Content-Type', 'application/manifest+json');
    res.sendFile(path.join(frontendDistDir, 'manifest.webmanifest'));
  });

  app.use(
    '/assets',
    express.static(path.join(frontendDistDir, 'assets'), {
      maxAge: '7d',
      immutable: true,
    })
  );

  app.use(express.static(frontendDistDir, { index: false }));

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(frontendIndexFile);
  });

  console.log(`[DevTracker] Serving production frontend from ${frontendDistDir}`);
}

app.use((err, req, res, _next) => {
  console.error('[Server Error]', err);
  captureServerException(err, req);
  res.status(500).json({ message: err.message || 'Internal server error' });
});

async function startServer() {
  await connectDB();
  startReminderScheduler();
  startDailyQuoteScheduler();
  const httpServer = http.createServer(app);
  attachGeminiLiveBridge(httpServer);
  httpServer.listen(PORT, () => {
    console.log(`[DevTracker API] Running on http://localhost:${PORT}`);
  });
}

startServer();
