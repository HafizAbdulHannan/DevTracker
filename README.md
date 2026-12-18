# DevTracker — Simple MERN Stack Tracker

> **Developed by Hafiz Abdul Hannan** • **Built in Pakistan**

A clean, minimal full-stack **MERN** (**MongoDB, Express.js, React.js, Node.js**) task & time tracker built strictly in JavaScript (`.js` / `.jsx`).

## Stack
- **MongoDB + Mongoose** (`backend/models/Task.js`, `backend/models/Habit.js`, `backend/config/db.js`)
- **Express.js + Node.js** (`backend/server.js`, `backend/routes/taskRoutes.js`, `backend/routes/habitRoutes.js`, `backend/routes/calendarRoutes.js`)
- **React.js + Vite + Tailwind CSS** (`frontend/src/`)

## Features
- **Tasks & Live Focus Timer**: Track task priorities (`low`, `medium`, `high`), scheduled dates, target vs. logged minutes, and a live stopwatch.
- **Advanced Reminders**: Configure per-task alerts (`Once`, `Daily`, `Every 1/2/3/4/6/8/12 Hours`, `Weekdays Mon–Fri`, `Mon → Mon`, `Weekly`, `Custom Days`) with optional audio chime and desktop notifications.
- **Calendar-Based Tracking**: Monthly activity intensity grid powered by `/api/calendar`, with a selected-day inspector to schedule tasks and toggle completions or habit check-ins on any date.
- **Adopt & Lose Habits**: Daily streak tracking, trigger/replacement notes, and interactive 7-day check-in strips.

## Running Locally

### 1. Start the Backend API (`http://localhost:5000`)
```bash
cd backend
cp .env.example .env   # Configure MONGO_URI (local MongoDB or MongoDB Atlas)
npm install
npm run dev
```

### 2. Start the React.js Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

## REST API Endpoints
- `GET /api/health` — API & MongoDB connection status
- `POST /api/auth/signup` — Register a new user account (`name`, `email`, `password`, `role`)
- `POST /api/auth/login` — Sign in with email & password (supports `reactivate: true` for deactivated accounts)
- `GET /api/auth/me` — Fetch the authenticated user's profile
- `PATCH /api/auth/profile` — Update name, role, bio, or password
- `POST /api/auth/deactivate` — Deactivate current account (reversible on next sign in)
- `DELETE /api/auth/account` — Permanently delete current account and all associated tasks & habits
- `GET /api/tasks` — List user's tasks + consistency summary
- `POST /api/tasks` — Create a task (`title`, `category`, `priority`, `scheduledDate`, `targetMinutes`, `reminder`)
- `PATCH /api/tasks/:id` — Toggle complete, toggle date completion (`toggleDate`), log minutes, or update advanced `reminder` schedule
- `DELETE /api/tasks/:id` — Delete a task
- `GET /api/calendar?month=YYYY-MM` — Monthly day-by-day activity summary across scheduled tasks, recurring reminders, and habits
- `GET /api/analytics` — Full performance analytics (overall performance score, permanent tasks score, 14-day trends, weekday & category breakdowns)
- `POST /api/ai/chat` — Live stats-aware AI coach chat (`roast`, `motivate`, `guide`, `support`, `tareef`, `wisdom`, `auto`; optional `GEMINI_API_KEY`)
- `GET /api/habits` — List habits (`adopt` & `lose`) + streak summary
- `POST /api/habits` — Add a habit to adopt or lose (`name`, `mode`, `trigger`, `replacement`, `targetDays`)
- `PATCH /api/habits/:id/checkin` — Toggle habit check-in / clean day (supports optional `{ date: 'YYYY-MM-DD' }`)
- `PATCH /api/habits/:id/slip` — Log a slip on a habit to lose (resets streak cleanly)
- `DELETE /api/habits/:id` — Delete a habit
