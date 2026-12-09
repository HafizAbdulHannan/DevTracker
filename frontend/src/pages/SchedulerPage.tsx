import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useTracker } from '../context/TrackerContext';
import { ReminderItem, ScheduleBlock, TaskCategory } from '../types';
import { getTodayISO } from '../data/seedData';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function SchedulerPage() {
  const {
    workspace,
    addScheduleBlock,
    toggleScheduleBlock,
    deleteScheduleBlock,
    addReminder,
    toggleReminder,
    snoozeReminder,
    deleteReminder,
    testReminderAlert,
    pushToast,
  } = useTracker();

  const todayWeekday = DAYS[(new Date().getDay() + 6) % 7] ?? 'Wed';
  const [selectedDay, setSelectedDay] = useState<string>(todayWeekday);

  const [blockTitle, setBlockTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [blockCat, setBlockCat] = useState<TaskCategory>('Coding');
  const [blockColor, setBlockColor] = useState<ScheduleBlock['color']>('sky');

  const [remTitle, setRemTitle] = useState('');
  const [remTime, setRemTime] = useState('18:00');
  const [remRecurring, setRemRecurring] = useState<ReminderItem['recurring']>('daily');
  const [remChannel, setRemChannel] = useState<ReminderItem['channel']>('both');
  const [remCategory, setRemCategory] = useState<ReminderItem['category']>('task');

  const dayBlocks = useMemo(
    () =>
      workspace.schedule
        .filter((s) => s.day === selectedDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [workspace.schedule, selectedDay]
  );

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockTitle.trim()) return;
    addScheduleBlock({
      title: blockTitle.trim(),
      day: selectedDay,
      startTime,
      endTime,
      category: blockCat,
      color: blockColor,
    });
    setBlockTitle('');
  };

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    addReminder({
      title: remTitle.trim(),
      time: remTime,
      date: getTodayISO(),
      recurring: remRecurring,
      channel: remChannel,
      category: remCategory,
    });
    setRemTitle('');
  };

  const requestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast({ title: 'Not supported', tone: 'warning' });
      return;
    }
    const perm = await Notification.requestPermission();
    pushToast({
      title: perm === 'granted' ? 'Notifications enabled' : 'Permission declined',
      tone: perm === 'granted' ? 'success' : 'info',
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-ink">Scheduler &amp; Reminders</h1>
          <p className="text-sm text-ink-secondary mt-1">
            Plan calm time blocks for your week and set recurring audio or browser reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={requestBrowserNotifications}
          className="inline-flex items-center gap-2 rounded-xl border border-subtle bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-surface-raised self-start cursor-pointer"
        >
          <Bell className="h-4 w-4 text-brand" /> Enable Desktop Alerts
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT: Weekly Schedule */}
        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-7 gap-1.5 rounded-2xl card-clean p-1.5">
            {DAYS.map((day) => {
              const count = workspace.schedule.filter((s) => s.day === day).length;
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-xl py-2.5 flex flex-col items-center gap-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-ink-secondary hover:bg-surface-raised hover:text-ink'
                  }`}
                >
                  <span className="text-xs">{day}</span>
                  <span className={`font-mono-code text-[10px] ${active ? 'text-blue-100' : 'text-ink-muted'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddBlock} className="rounded-2xl card-clean p-5 space-y-3">
            <h2 className="font-display text-sm font-bold text-ink">
              Add time block for {selectedDay}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                value={blockTitle}
                onChange={(e) => setBlockTitle(e.target.value)}
                placeholder="e.g. Deep Work — Build API endpoints"
                className="sm:col-span-6 rounded-xl border border-subtle bg-surface-raised px-3.5 py-2 text-xs text-ink"
              />
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="sm:col-span-3 rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs font-mono-code text-ink"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="sm:col-span-3 rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs font-mono-code text-ink"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  value={blockCat}
                  onChange={(e) => setBlockCat(e.target.value as TaskCategory)}
                  className="rounded-lg border border-subtle bg-surface-raised px-3 py-1.5 text-xs text-ink"
                >
                  <option>Coding</option>
                  <option>DSA &amp; Prep</option>
                  <option>System Design</option>
                  <option>Learning</option>
                  <option>Deep Work</option>
                  <option>Health</option>
                  <option>Personal</option>
                </select>
                <select
                  value={blockColor}
                  onChange={(e) => setBlockColor(e.target.value as ScheduleBlock['color'])}
                  className="rounded-lg border border-subtle bg-surface-raised px-3 py-1.5 text-xs text-ink"
                >
                  <option value="sky">Blue tag</option>
                  <option value="emerald">Green tag</option>
                  <option value="amber">Amber tag</option>
                  <option value="rose">Rose tag</option>
                  <option value="violet">Indigo tag</option>
                </select>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add block
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {dayBlocks.length === 0 ? (
              <div className="rounded-2xl card-clean p-10 text-center text-sm text-ink-muted">
                No time blocks scheduled for {selectedDay}.
              </div>
            ) : (
              dayBlocks.map((block) => (
                <div
                  key={block.id}
                  className="flex items-center justify-between gap-4 rounded-2xl card-clean p-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleScheduleBlock(block.id)}
                      className="cursor-pointer shrink-0"
                    >
                      {block.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-blue-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-ink-muted hover:text-brand" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold text-ink truncate ${
                          block.completed ? 'line-through text-ink-muted' : ''
                        }`}
                      >
                        {block.title}
                      </p>
                      <p className="text-xs font-mono-code text-ink-muted mt-0.5">
                        {block.startTime} — {block.endTime} · {block.category}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteScheduleBlock(block.id)}
                    className="rounded-lg p-1.5 text-ink-muted hover:text-rose-600 cursor-pointer shrink-0"
                    aria-label="Delete block"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* RIGHT: Reminders */}
        <div className="lg:col-span-5 space-y-5">
          <form onSubmit={handleAddReminder} className="rounded-2xl card-clean p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-ink">New Reminder</h2>

            <div>
              <label className="block text-xs font-medium text-ink-secondary mb-1.5">Title</label>
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="e.g. Push daily Git commit"
                className="w-full rounded-xl border border-subtle bg-surface-raised px-3.5 py-2.5 text-sm text-ink"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Time</label>
                <input
                  type="time"
                  required
                  value={remTime}
                  onChange={(e) => setRemTime(e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-sm font-mono-code text-ink"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Repeat</label>
                <select
                  value={remRecurring}
                  onChange={(e) => setRemRecurring(e.target.value as ReminderItem['recurring'])}
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
                >
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                  <option value="weekly">Weekly</option>
                  <option value="none">Once</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Alert</label>
                <select
                  value={remChannel}
                  onChange={(e) => setRemChannel(e.target.value as ReminderItem['channel'])}
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
                >
                  <option value="both">Chime + Alert</option>
                  <option value="sound">Chime only</option>
                  <option value="browser">Notification</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-secondary mb-1.5">Type</label>
                <select
                  value={remCategory}
                  onChange={(e) => setRemCategory(e.target.value as ReminderItem['category'])}
                  className="w-full rounded-xl border border-subtle bg-surface-raised px-3 py-2 text-xs text-ink"
                >
                  <option value="task">Task</option>
                  <option value="habit">Habit</option>
                  <option value="health">Health</option>
                  <option value="deploy">Deploy</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Add reminder
            </button>
          </form>

          <div className="space-y-3">
            {workspace.reminders.map((rem) => (
              <div
                key={rem.id}
                className={`rounded-2xl card-clean p-4 space-y-3 ${rem.enabled ? '' : 'opacity-60'}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{rem.title}</p>
                    <p className="text-xs font-mono-code text-brand mt-1 flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5" /> {rem.time}
                      <span className="font-sans text-ink-muted capitalize">· {rem.recurring}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleReminder(rem.id)}
                      className="rounded-lg p-1.5 bg-surface-raised text-ink-secondary hover:text-brand cursor-pointer"
                      aria-label="Toggle reminder"
                    >
                      {rem.enabled ? <Bell className="h-4 w-4 text-brand" /> : <BellOff className="h-4 w-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReminder(rem.id)}
                      className="rounded-lg p-1.5 text-ink-muted hover:text-rose-600 cursor-pointer"
                      aria-label="Delete reminder"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-subtle">
                  <button
                    type="button"
                    onClick={() => testReminderAlert(rem.title)}
                    className="inline-flex items-center gap-1 rounded-lg bg-brand-soft px-2.5 py-1 text-[11px] font-semibold text-brand cursor-pointer"
                  >
                    <Volume2 className="h-3 w-3" /> Chime
                  </button>
                  <button
                    type="button"
                    onClick={() => snoozeReminder(rem.id, 10)}
                    className="rounded-lg bg-surface-raised px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    +10m
                  </button>
                  <button
                    type="button"
                    onClick={() => snoozeReminder(rem.id, 30)}
                    className="rounded-lg bg-surface-raised px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink cursor-pointer"
                  >
                    +30m
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
