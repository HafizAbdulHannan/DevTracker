import { Bell, BellOff, Volume2, VolumeX } from 'lucide-react';
import {
  INTERVAL_HOURS_OPTIONS,
  WEEKDAYS,
  formatReminderLabel,
} from '../utils/reminders.js';
import { playReminderChime } from '../utils/chime.js';

const PRESET_TABS = [
  { id: 'off', label: 'Off' },
  { id: 'daily', label: 'Daily' },
  { id: 'interval', label: 'Every N hrs' },
  { id: 'mon-to-mon', label: 'Mon → Mon' },
  { id: 'weekdays', label: 'Mon – Fri' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'custom', label: 'Custom Days' },
  { id: 'once', label: 'Once' },
];

export function ReminderControls({ value, onChange, scheduledDate = '', compact = false }) {
  const activeTab = !value.enabled ? 'off' : value.type || 'daily';

  const selectMode = (mode) => {
    if (mode === 'off') {
      onChange({ ...value, enabled: false });
      return;
    }

    const base = {
      ...value,
      enabled: true,
      type: mode,
      time: value.time || '09:00',
      intervalHours: value.intervalHours || 2,
      sound: value.sound !== false,
    };

    if (mode === 'mon-to-mon') {
      base.daysOfWeek = [1];
    } else if (mode === 'weekdays') {
      base.daysOfWeek = [1, 2, 3, 4, 5];
    } else if (mode === 'weekly') {
      const currentFirst = value.daysOfWeek?.[0];
      base.daysOfWeek = [currentFirst !== undefined ? currentFirst : new Date().getDay()];
    } else if (mode === 'custom') {
      base.daysOfWeek =
        value.daysOfWeek && value.daysOfWeek.length > 0 ? value.daysOfWeek : [1, 3, 5];
    }

    onChange(base);
  };

  const toggleDay = (dayId) => {
    if (value.type === 'weekly') {
      onChange({ ...value, daysOfWeek: [dayId] });
      return;
    }
    const existing = new Set(value.daysOfWeek || []);
    if (existing.has(dayId)) {
      if (existing.size === 1) return; // keep at least one day active
      existing.delete(dayId);
    } else {
      existing.add(dayId);
    }
    onChange({ ...value, daysOfWeek: Array.from(existing).sort() });
  };

  return (
    <div
      className={`rounded-xl border border-slate-200/90 bg-slate-50/70 ${
        compact ? 'p-3 space-y-2.5' : 'p-3.5 space-y-3'
      }`}
    >
      {/* Top Bar: Title + Live Preview Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          {value.enabled ? (
            <Bell className="h-3.5 w-3.5 text-blue-600" />
          ) : (
            <BellOff className="h-3.5 w-3.5 text-slate-400" />
          )}
          <span>Reminder Schedule</span>
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            value.enabled
              ? 'bg-blue-50 text-blue-700 border border-blue-200'
              : 'bg-white text-slate-500 border border-slate-200'
          }`}
        >
          {formatReminderLabel(value, scheduledDate)}
        </span>
      </div>

      {/* Schedule Type Pills */}
      <div className="flex flex-wrap gap-1.5">
        {PRESET_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectMode(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300 hover:text-blue-700'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Contextual Schedule Parameters */}
      {value.enabled ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-200/70">
          <div className="flex flex-wrap items-center gap-2.5">
            {value.type === 'interval' ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-slate-500 font-medium">Repeat every:</span>
                {INTERVAL_HOURS_OPTIONS.map((hrs) => {
                  const selected = Number(value.intervalHours) === hrs;
                  return (
                    <button
                      key={hrs}
                      type="button"
                      onClick={() => onChange({ ...value, intervalHours: hrs })}
                      className={`rounded-lg px-2 py-1 font-mono-code text-xs font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:border-blue-300'
                      }`}
                    >
                      {hrs}h
                    </button>
                  );
                })}
              </div>
            ) : (
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 font-medium">
                <span>Time:</span>
                <input
                  type="time"
                  required
                  value={value.time || '09:00'}
                  onChange={(e) => onChange({ ...value, time: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </label>
            )}

            {value.type === 'weekly' || value.type === 'custom' ? (
              <div className="flex items-center gap-1">
                {WEEKDAYS.map((day) => {
                  const picked = (value.daysOfWeek || []).includes(day.id);
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => toggleDay(day.id)}
                      title={day.short}
                      className={`h-7 w-7 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                        picked
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-500 hover:border-blue-300 hover:text-blue-600'
                      }`}
                    >
                      {day.short.slice(0, 2)}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {value.type === 'mon-to-mon' ? (
              <span className="text-[11px] text-slate-500">
                Repeats every Monday (full weekly cycle)
              </span>
            ) : null}

            {value.type === 'once' ? (
              <span className="text-[11px] text-slate-500">
                Fires once on the task&apos;s scheduled date
              </span>
            ) : null}
          </div>

          {/* Sound Toggle + Preview */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...value, sound: value.sound === false })}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                value.sound !== false
                  ? 'border-blue-200 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
              title="Toggle reminder audio chime"
            >
              {value.sound !== false ? (
                <>
                  <Volume2 className="h-3 w-3" /> Chime ON
                </>
              ) : (
                <>
                  <VolumeX className="h-3 w-3" /> Silent
                </>
              )}
            </button>

            <button
              type="button"
              onClick={playReminderChime}
              className="text-[11px] font-medium text-slate-500 hover:text-blue-600 cursor-pointer"
            >
              Test
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
