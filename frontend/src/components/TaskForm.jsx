import { useEffect, useMemo, useState } from 'react';
import { Bell, Calendar, ChevronDown, ChevronUp, Flag, Loader2, Plus, Tag } from 'lucide-react';
import {
  DEFAULT_CATEGORIES,
  createDefaultReminder,
  formatLocalDateISO,
  formatReminderLabel,
} from '../utils/reminders.js';
import { ReminderControls } from './ReminderControls.jsx';

const TASK_TYPE_META = {
  timed: {
    label: 'Timer',
    buttonLabel: 'Add Timer',
    hint: 'Tracks live elapsed time, remaining time, and progress.',
    placeholder: 'e.g. Build auth middleware, Solve 2 LeetCode problems',
  },
  daily: {
    label: 'Daily Routine',
    buttonLabel: 'Add Daily',
    hint: 'Appears in the 6-day tick/cross grid with full history.',
    placeholder: 'e.g. Read 10 pages, Push 1 GitHub commit',
  },
  reminder: {
    label: 'Reminder',
    buttonLabel: 'Add Reminder',
    hint: 'Triggers Push and Email alerts without a stopwatch.',
    placeholder: 'e.g. Pay internet bill, Team standup, Backup database',
  },
  task: {
    label: 'Todo',
    buttonLabel: 'Add Todo',
    hint: 'Single untimed todo with optional due date and alert.',
    placeholder: 'e.g. Update resume, Send project proposal',
  },
};

export function TaskForm({
  onAddTask,
  submitting,
  existingCategories = [],
  taskTypeSeed = null,
  defaultFocusMinutes = 30,
  timeFormat = '12h',
}) {
  const [taskType, setTaskType] = useState('timed'); // 'timed' | 'daily' | 'reminder' | 'task'
  const [title, setTitle] = useState('');
  const [categorySelect, setCategorySelect] = useState('Coding');
  const [customCategory, setCustomCategory] = useState('');
  const [priority, setPriority] = useState('medium');
  const [targetMinutes, setTargetMinutes] = useState(Number(defaultFocusMinutes) || 30);
  const [scheduledDate, setScheduledDate] = useState(() => formatLocalDateISO());
  const [reminder, setReminder] = useState(() => createDefaultReminder('off'));
  const [showSchedule, setShowSchedule] = useState(false);

  useEffect(() => {
    const mins = Number(defaultFocusMinutes);
    if (Number.isFinite(mins) && mins >= 5 && mins <= 240) {
      setTargetMinutes(mins);
    }
  }, [defaultFocusMinutes]);

  const isTimed = taskType === 'timed';
  const isDaily = taskType === 'daily';
  const isReminderTask = taskType === 'reminder';
  const isCustomCat = categorySelect === '__custom__';

  const savedCategories = useMemo(() => {
    const merged = [...DEFAULT_CATEGORIES];
    for (const c of existingCategories) {
      const clean = String(c || '').trim();
      if (clean && !merged.some((m) => m.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    }
    return merged;
  }, [existingCategories]);

  const meta = TASK_TYPE_META[taskType] || TASK_TYPE_META.timed;

  const handleTaskTypeChange = (next) => {
    setTaskType(next);
    if (next === 'daily') {
      setShowSchedule(false);
    } else if (next === 'reminder') {
      setShowSchedule(true);
      if (!reminder.enabled) {
        setReminder(createDefaultReminder('daily'));
      }
    }
  };

  useEffect(() => {
    if (taskTypeSeed?.type && TASK_TYPE_META[taskTypeSeed.type]) {
      handleTaskTypeChange(taskTypeSeed.type);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskTypeSeed?.nonce]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    const finalCategory = isCustomCat
      ? customCategory.trim() || 'Personal'
      : categorySelect;

    const finalReminder = isDaily
      ? createDefaultReminder('off')
      : isReminderTask && !reminder.enabled
      ? createDefaultReminder('daily')
      : reminder;

    await onAddTask({
      title: title.trim(),
      category: finalCategory,
      taskType,
      priority,
      scheduledDate: isDaily ? formatLocalDateISO() : scheduledDate,
      targetMinutes: isTimed ? Math.max(1, Number(targetMinutes) || 30) : 0,
      reminder: finalReminder,
    });

    setTitle('');
    if (isCustomCat && customCategory.trim()) {
      setCategorySelect(customCategory.trim());
      setCustomCategory('');
    }
    if (isReminderTask) {
      setReminder(createDefaultReminder('daily'));
      setShowSchedule(true);
    } else {
      setReminder(createDefaultReminder('off'));
      setShowSchedule(false);
    }
    setTargetMinutes(Number(defaultFocusMinutes) || 30);
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl card-clean p-4 sm:p-5 space-y-3.5">
      {/* Task Mode Dropdown Menu: Timer Task | Daily Routine Task | Reminder Task | Task */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
          <span>Task Type:</span>
          <select
            value={taskType}
            onChange={(e) => handleTaskTypeChange(e.target.value)}
            aria-label="Task type"
            className="rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-1.5 text-xs font-semibold text-blue-800 focus:border-blue-500 focus:bg-white focus:outline-none cursor-pointer"
          >
            <option value="timed">Timer</option>
            <option value="daily">Daily Routine</option>
            <option value="reminder">Reminder</option>
            <option value="task">Todo</option>
          </select>
        </label>

        <p className="text-[11px] text-slate-400">{meta.hint}</p>
      </div>

      {/* Row 1: Primary Task Input + Schedule Trigger + Submit */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={meta.placeholder}
          className="flex-1 min-w-0 rounded-xl input-clean px-3.5 sm:px-4 py-2.5 text-sm placeholder:text-slate-400"
        />

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {!isDaily ? (
            <button
              type="button"
              onClick={() => setShowSchedule((prev) => !prev)}
              className={`flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 rounded-xl border px-3 sm:px-3.5 py-2.5 text-xs font-semibold cursor-pointer transition-colors min-w-0 ${
                reminder.enabled || showSchedule
                  ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600'
              }`}
            >
              <Bell className="h-3.5 w-3.5 shrink-0" />
              <span className="max-w-[160px] truncate">
                {reminder.enabled ? formatReminderLabel(reminder, scheduledDate, timeFormat) : 'Reminder'}
              </span>
              {showSchedule ? (
                <ChevronUp className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
              )}
            </button>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 sm:px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer shadow-xs shadow-blue-600/20 whitespace-nowrap"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            <span>{submitting ? 'Adding...' : meta.buttonLabel}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Clean Metadata Controls (No repeat "Category:" / "Priority" prefixes) */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-12 gap-2.5 sm:gap-3">
        <select
          value={categorySelect}
          onChange={(e) => setCategorySelect(e.target.value)}
          aria-label="Category"
          className={`${
            isDaily ? 'sm:col-span-6' : isTimed ? 'sm:col-span-3' : 'sm:col-span-4'
          } min-w-0 w-full rounded-xl input-clean px-3 py-2 text-xs font-medium text-slate-800`}
        >
          {savedCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
          <option value="__custom__">+ Custom Category...</option>
        </select>

        <div
          className={`${
            isDaily ? 'sm:col-span-6' : isTimed ? 'sm:col-span-3' : 'sm:col-span-4'
          } relative min-w-0`}
        >
          <Flag className="pointer-events-none h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            aria-label="Priority"
            className="w-full min-w-0 rounded-xl input-clean pl-8 pr-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {isTimed ? (
          <div className="sm:col-span-3 relative min-w-0">
            <input
              type="number"
              min={1}
              max={600}
              value={targetMinutes}
              onChange={(e) => setTargetMinutes(e.target.value)}
              aria-label="Target minutes"
              className="w-full min-w-0 rounded-xl input-clean pl-3 pr-14 py-2 text-xs font-mono-code text-slate-800"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400">
              min goal
            </span>
          </div>
        ) : null}

        {!isDaily ? (
          <div className={`${isTimed ? 'sm:col-span-3' : 'sm:col-span-4'} relative min-w-0`}>
            <Calendar className="pointer-events-none h-3.5 w-3.5 text-blue-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="date"
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              aria-label="Scheduled date"
              className="w-full min-w-0 rounded-xl input-clean pl-8 pr-2.5 py-2 text-xs font-mono-code text-slate-700"
            />
          </div>
        ) : null}
      </div>

      {/* Custom Category Input (shown when user picks "+ Custom Category...") */}
      {isCustomCat ? (
        <div className="relative">
          <Tag className="pointer-events-none h-3.5 w-3.5 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            required
            maxLength={40}
            value={customCategory}
            onChange={(e) => setCustomCategory(e.target.value)}
            placeholder="Enter custom category name (e.g. Fitness, Quran, Freelance, University)..."
            aria-label="Custom category name"
            className="w-full rounded-xl input-clean pl-9 pr-3 py-2 text-xs placeholder:text-slate-400"
          />
        </div>
      ) : null}

      {/* Row 3: Expandable Advanced Reminder Builder (Timer, Reminder, and Simple Tasks) */}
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
              { label: 'Custom Schedule', preset: 'custom' },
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
