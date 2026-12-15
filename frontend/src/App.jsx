import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { createTask, deleteTask, fetchTasks, updateTask } from './services/api.js';
import { Navbar } from './components/Navbar.jsx';
import { StatsBar } from './components/StatsBar.jsx';
import { TaskForm } from './components/TaskForm.jsx';
import { TaskItem } from './components/TaskItem.jsx';
import { Footer } from './components/Footer.jsx';

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({
    totalTasks: 0,
    completedTasks: 0,
    totalMinutesSpent: 0,
    totalMinutesTarget: 0,
    consistencyScore: 0,
  });
  const [dbMode, setDbMode] = useState('mongodb');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Live Task Stopwatch
  const [activeTimer, setActiveTimer] = useState(null);
  const activeTimerRef = useRef(null);
  useEffect(() => {
    activeTimerRef.current = activeTimer;
  }, [activeTimer]);

  const loadTasks = useCallback(async () => {
    try {
      setError('');
      const data = await fetchTasks();
      setTasks(data.tasks || []);
      if (data.summary) setSummary(data.summary);
      if (data.dbMode) setDbMode(data.dbMode);
    } catch (err) {
      setError(err.message || 'Could not reach DevTracker Express API on port 5000.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    if (!activeTimer) return;
    const id = window.setInterval(() => {
      setActiveTimer((prev) => (prev ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : null));
    }, 1000);
    return () => window.clearInterval(id);
  }, [Boolean(activeTimer)]);

  const handleAddTask = async (payload) => {
    try {
      setSubmitting(true);
      await createTask(payload);
      await loadTasks();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleComplete = async (task) => {
    try {
      await updateTask(task._id, { completed: !task.completed });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddMinutes = async (taskId, minutes) => {
    try {
      await updateTask(taskId, { addMinutes: minutes });
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleStopTimer = async () => {
    const running = activeTimerRef.current;
    if (!running) return;
    setActiveTimer(null);
    const earnedMinutes = Math.max(1, Math.round(running.elapsedSeconds / 60));
    await handleAddMinutes(running.taskId, earnedMinutes);
  };

  const handleStartTimer = async (taskId) => {
    if (activeTimerRef.current && activeTimerRef.current.taskId !== taskId) {
      await handleStopTimer();
    }
    setActiveTimer({ taskId, elapsedSeconds: 0 });
  };

  const handleDelete = async (taskId) => {
    if (activeTimerRef.current?.taskId === taskId) {
      setActiveTimer(null);
    }
    try {
      await deleteTask(taskId);
      await loadTasks();
    } catch (err) {
      setError(err.message);
    }
  };

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filter === 'active' && t.completed) return false;
      if (filter === 'completed' && !t.completed) return false;
      if (q && !`${t.title} ${t.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tasks, filter, search]);

  const activeTaskTitle = activeTimer
    ? tasks.find((t) => t._id === activeTimer.taskId)?.title
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar
        dbMode={dbMode}
        activeTimer={activeTimer}
        activeTaskTitle={activeTaskTitle}
        onStopTimer={handleStopTimer}
      />

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-10 space-y-7">
        {/* Clean Heading */}
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold text-slate-900">Simple DevTracker</h1>
          <p className="text-sm text-slate-500">
            Clean MERN Stack tracker (MongoDB · Express.js · React.js · Node.js). Add tasks, track
            real minutes, and stay consistent.
          </p>
        </div>

        {/* Summary Stats */}
        <StatsBar summary={summary} />

        {/* Add Task Form */}
        <TaskForm onAddTask={handleAddTask} submitting={submitting} />

        {/* Error Banner */}
        {error ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <span>{error}</span>
            <button
              type="button"
              onClick={loadTasks}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 font-semibold hover:bg-rose-100 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" /> Retry
            </button>
          </div>
        ) : null}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start">
            {[
              { id: 'all', label: `All (${tasks.length})` },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Task List */}
        {loading ? (
          <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
            Loading tasks from Express API...
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="rounded-2xl card-clean p-12 text-center text-sm text-slate-500">
            No tasks match this view. Add your first task above to start tracking.
          </div>
        ) : (
          <section className="space-y-3">
            {visibleTasks.map((task) => (
              <TaskItem
                key={task._id}
                task={task}
                isRunning={activeTimer?.taskId === task._id}
                onToggleComplete={handleToggleComplete}
                onAddMinutes={handleAddMinutes}
                onStartTimer={handleStartTimer}
                onStopTimer={handleStopTimer}
                onDelete={handleDelete}
              />
            ))}
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
