import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDB, getDbStatus } from './config/db.js';
import { optionalAuth } from './middleware/authMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import habitRoutes from './routes/habitRoutes.js';
import calendarRoutes from './routes/calendarRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import quotesRoutes from './routes/quotesRoutes.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    stack: 'MERN (MongoDB, Express.js, React.js, Node.js)',
    database: getDbStatus(),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/tasks', optionalAuth, taskRoutes);
app.use('/api/habits', optionalAuth, habitRoutes);
app.use('/api/calendar', optionalAuth, calendarRoutes);
app.use('/api/analytics', optionalAuth, analyticsRoutes);
app.use('/api/ai', optionalAuth, aiRoutes);
app.use('/api/quotes', quotesRoutes);

app.use((err, _req, res, _next) => {
  console.error('[Server Error]', err);
  res.status(500).json({ message: err.message || 'Internal server error' });
});

async function startServer() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`[DevTracker API] Running on http://localhost:${PORT}`);
  });
}

startServer();
