import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import { connectDB, getDbStatus } from './config/db.js';
import { requireAuth } from './middleware/authMiddleware.js';
import { securityHeaders } from './middleware/securityMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import habitRoutes from './routes/habitRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import quotesRoutes from './routes/quotesRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import { startReminderScheduler } from './services/reminderScheduler.js';
import { attachGeminiLiveBridge } from './services/geminiLiveBridge.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders);
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
);
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    stack: 'MERN (MongoDB, Express.js, React.js, Node.js)',
    database: getDbStatus(),
    geminiLive: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/tasks', requireAuth, taskRoutes);
app.use('/api/habits', requireAuth, habitRoutes);
app.use('/api/calendar', requireAuth, calendarRoutes);
app.use('/api/analytics', requireAuth, analyticsRoutes);
app.use('/api/ai', requireAuth, aiRoutes);
app.use('/api/quotes', requireAuth, quotesRoutes);
app.use('/api/reminders', requireAuth, reminderRoutes);

app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ message: err.message || 'Internal server error' });
});

async function startServer() {
  await connectDB();
  startReminderScheduler();
  const httpServer = http.createServer(app);
  attachGeminiLiveBridge(httpServer);
  httpServer.listen(PORT, () => {
    console.log(`[DevTracker API] Running on http://localhost:${PORT}`);
  });
}

startServer();
