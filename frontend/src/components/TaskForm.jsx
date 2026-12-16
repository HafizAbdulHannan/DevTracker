import { useState } from 'react';
import { Bell, Calendar, ChevronDown, ChevronUp, Flag, Plus } from 'lucide-react';
import {
  createDefaultReminder,
  formatLocalDateISO,
  formatReminderLabel,
} from '../utils/reminders.js';
import { ReminderControls } from './ReminderControls.jsx';

const CATEGORIES = ['Coding', 'Study', 'Habit', 'Work', 'Personal'];

export function TaskForm({ onAddTask, submitting }) {
  const [taskType, setTaskType] = useState('timed'); // 'timed' | 'daily'
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Coding');
  const [priority, setPriority] = useState('medium');
  const [targetMinutes, setTargetMinutes] = useState(30);
  const [scheduledDate, setScheduledDate] = useState(() => formatLocalDateISO());
  const [reminder, setReminder] = useState(() => createDefaultReminder('off'));
  const [showSchedule, setShowSchedule] = useState(false);

  const isDaily = taskType === 'daily';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onAddTask({
      title: title.trim(),
      category,
      taskType,
      priority,
      scheduledDate: isDaily ? formatLocalDateISO() : scheduledDate,
      targetMinutes: isDaily ? 0 : Math.max(1, Number(targetMinutes) || 30),
      reminder: isDaily ? createDefaultReminder('off') : reminder,
    });
    setTitle('');
    setReminder(createDefaultReminder('off'));
    setShowSchedule(false);
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-5 space-y-3.5">
      {/* Task Mode Dropdown Menu: Timer Task vs Daily Routine Task */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span>Task Type:</span>
          <select
            value={taskType}
            onChange={(e) => {
              const next = e.target.value;
              setTaskType(next);
              if (next === 'daily') setShowSchedule(false);
            }}
            aria-label="Task type"
            className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="timed">Timer Task</option>
            <option value="daily">Daily Routine Task</option>
          </select>
        </label>

        <p className="text-[11px] text-slate-400">
          {isDaily
            ? 'Shows in Daily Routine Tasks matrix with Tick (✓) / Cross (✕) & full history'
            : 'Includes stopwatch timer, remaining time, progress & reminders'}
        </p>
      </div>

      {/* Row 1: Primary Task Input + Schedule Trigger + Submit */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            isDaily
              ? 'Add an everyday untimed task (e.g. Read 10 pages, Push 1 GitHub commit)...'
              : 'Add a task to track (e.g. Build auth middleware, Solve 2 LeetCode problems)...'
          }
          className="flex-1 rounded-xl input-clean px-4 py-2.5 text-sm placeholder:text-slate-400"
        />

        <div className="flex items-center gap-2 shrink-0">
          {!isDaily ? (
            <button
              type="button"
              onClick={() => setShowSchedule((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer transition-colors ${
                reminder.enabled || showSchedule
                  ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>
                {reminder.enabled ? formatReminderLabel(reminder, scheduledDate) : 'Reminder'}
              </span>
              {showSchedule ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20"
          >
            <Plus className="h-4 w-4" />
            <span>{isDaily ? 'Add Daily Task' : 'Add Task'}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Clean Metadata Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5">
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Task category"
          className={`${
            isDaily ? 'sm:col-span-6' : 'sm:col-span-3'
          } rounded-xl input-clean px-3 py-2 text-xs font-medium text-slate-700`}
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              Category: {c}
            </option>
          ))}
        </select>

        <div className={`${isDaily ? 'sm:col-span-6' : 'sm:col-span-3'} relative`}>
          <Flag className="pointer-events-none h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            aria-label="Task priority"
            className="w-full rounded-xl input-clean pl-8 pr-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>
        </div>

        {!isDaily ? (
          <>
            <div className="sm:col-span-3 relative">
              <input
                type="number"
                min={1}
                max={600}
                value={targetMinutes}
                onChange={(e) => setTargetMinutes(e.target.value)}
                aria-label="Target minutes"
                className="w-full rounded-xl input-clean pl-3 pr-14 py-2 text-xs font-mono-code text-slate-800"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
                min goal
              </span>
            </div>

            <div className="sm:col-span-3 relative">
              <Calendar className="pointer-events-none h-3.5 w-3.5 text-blue-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                aria-label="Scheduled date"
                className="w-full rounded-xl input-clean pl-8 pr-2.5 py-2 text-xs font-mono-code text-slate-700"
              />
            </div>
          </>
        ) : null}
      </div>

      {/* Row 3: Expandable Advanced Reminder Builder (Timed Tasks Only) */}
      {!isDaily ? (
        showSchedule ? (
          <ReminderControls
            value={reminder}
            onChange={setReminder}
            scheduledDate={scheduledDate}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <span>Quick reminder:</span>
            {[
              { label: 'Daily 09:00', preset: 'daily' },
              { label: 'Every 2 hrs', preset: 'every-2h' },
              { label: 'Mon → Mon', preset: 'mon-to-mon' },
              { label: 'Mon – Fri', preset: 'weekdays' },
              { label: 'Weekly', preset: 'weekly' },
            ].map((item) => (
              <button
                key={item.preset}
                type="button"
                onClick={() => {
                  setReminder(createDefaultReminder(item.preset));
                  setShowSchedule(true);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer transition-colors"
              >
                + {item.label}
              </button>
            ))}
          </div>
        )
      ) : null}
    </form>
  );
}
