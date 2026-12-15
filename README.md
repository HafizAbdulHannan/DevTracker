# DevTracker — Simple MERN Stack Tracker

> **Developed by Hafiz Abdul Hannan** • **Built in Pakistan**

A clean, minimal full-stack **MERN** (**MongoDB, Express.js, React.js, Node.js**) task & time tracker built strictly in JavaScript (`.js` / `.jsx`).

## Stack
- **MongoDB + Mongoose** (`backend/models/Task.js`, `backend/config/db.js`)
- **Express.js + Node.js** (`backend/server.js`, `backend/routes/taskRoutes.js`, `backend/controllers/taskController.js`)
- **React.js + Vite + Tailwind CSS** (`frontend/src/`)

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
- `GET /api/tasks` — List tasks + consistency summary
- `POST /api/tasks` — Create a task (`title`, `category`, `targetMinutes`)
- `PATCH /api/tasks/:id` — Toggle complete or log minutes (`completed`, `addMinutes`, `spentMinutes`)
- `DELETE /api/tasks/:id` — Delete a task
