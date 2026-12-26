import { Bell, BellOff, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import {
  CUSTOM_SCHEDULE_MODES,
  INTERVAL_HOURS_OPTIONS,
  WEEK_ORDINALS,
  WEEKDAYS,
  formatLocalDateISO,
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
  { id: 'custom', label: 'Custom' },
  { id: 'once', label: 'Once' },
];

export function ReminderControls({ value, onChange, scheduledDate = '', compact = false }) {
  const activeTab = !value.enabled ? 'off' : value.type || 'daily';
  const customMode = value.customMode || 'daily_fixed';

  const selectMode = (mode) => {
    if (mode === 'off') {
      onChange({ ...value, enabled: false });
      return;
    }

    const defaultTime = value.time || '09:00';
    const base = {
      ...value,
      enabled: true,
      type: mode,
      time: defaultTime,
      intervalHours: value.intervalHours || 2,
      sound: value.sound !== false,
      startDate: value.startDate || scheduledDate || formatLocalDateISO(),
      dayOfMonth: value.dayOfMonth || new Date().getDate(),
      intervalDays: value.intervalDays || 2,
      intervalWeeks: value.intervalWeeks || 2,
      intervalMonths: value.intervalMonths || 2,
      weekOfMonth: value.weekOfMonth ?? 2,
      nthWeekday: value.nthWeekday ?? 3,
      dayTimes:
        value.dayTimes && Object.keys(value.dayTimes).length > 0
          ? value.dayTimes
          : {
              0: defaultTime,
              1: defaultTime,
              2: defaultTime,
              3: defaultTime,
              4: defaultTime,
              5: defaultTime,
              6: defaultTime,
            },
    };

    if (mode === 'mon-to-mon') {
      base.daysOfWeek = [1];
    } else if (mode === 'weekdays') {
      base.daysOfWeek = [1, 2, 3, 4, 5];
    } else if (mode === 'weekly') {
      const currentFirst = value.daysOfWeek?.[0];
      base.daysOfWeek = [currentFirst !== undefined ? currentFirst : new Date().getDay()];
    } else if (mode === 'custom') {
      base.customMode = value.customMode || 'daily_per_day';
      base.daysOfWeek =
        value.daysOfWeek && value.daysOfWeek.length > 0 ? value.daysOfWeek : [1, 2, 3, 4, 5];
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

  const updateDayTime = (dayId, nextTime) => {
    onChange({
      ...value,
      dayTimes: {
        ...(value.dayTimes || {}),
        [String(dayId)]: nextTime,
      },
    });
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
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium max-w-full truncate ${
            value.enabled
              ? 'bg-blue-50 text-blue-700 border border-blue-200'
              : 'bg-white text-slate-500 border border-slate-200'
          }`}
        >
          {formatReminderLabel(value, scheduledDate)}
        </span>
      </div>

      {/* Schedule Type Pills */}
      <div className="flex flex-nowrap overflow-x-auto no-scrollbar sm:flex-wrap gap-1.5">
        {PRESET_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectMode(tab.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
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
        <div className="space-y-3 pt-2 border-t border-slate-200/70">
          {/* FULL CUSTOM REMINDER BUILDER */}
          {value.type === 'custom' ? (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <label className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-700 w-full min-w-0">
                  <span className="inline-flex items-center gap-1.5 shrink-0">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-blue-600" />
                    <span>Custom Rule:</span>
                  </span>
                  <select
                    value={customMode}
                    onChange={(e) => {
                      const nextMode = e.target.value;
                      onChange({
                        ...value,
                        customMode: nextMode,
                        daysOfWeek:
                          nextMode === 'daily_per_day' && (!value.daysOfWeek || value.daysOfWeek.length === 0)
                            ? [1, 2, 3, 4, 5, 6, 0]
                            : value.daysOfWeek || [1, 3, 5],
                      });
                    }}
                    aria-label="Custom reminder rule"
                    className="w-full sm:w-auto max-w-full min-w-0 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {CUSTOM_SCHEDULE_MODES.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Custom Mode 1: Daily Fixed Timing */}
              {customMode === 'daily_fixed' ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 font-medium">
                    <span>Fixed daily time:</span>
                    <input
                      type="time"
                      required
                      value={value.time || '09:00'}
                      onChange={(e) => onChange({ ...value, time: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Fires every single day at this exact time.
                  </span>
                </div>
              ) : null}

              {/* Custom Mode 2: Daily with Different Timing per Day */}
              {customMode === 'daily_per_day' ? (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500">
                    Toggle days ON/OFF and set a custom time for each day:
                  </p>
                  <div className="grid grid-cols-2 min-[460px]:grid-cols-4 lg:grid-cols-7 gap-1.5">
                    {WEEKDAYS.map((day) => {
                      const active = (value.daysOfWeek || []).includes(day.id);
                      const dayTime = value.dayTimes?.[String(day.id)] || value.time || '09:00';
                      return (
                        <div
                          key={day.id}
                          className={`rounded-lg border p-1.5 flex flex-col gap-1 transition-colors ${
                            active
                              ? 'border-blue-200 bg-blue-50/60'
                              : 'border-slate-200 bg-white/70 opacity-60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleDay(day.id)}
                            className={`w-full rounded-md py-0.5 text-[11px] font-bold cursor-pointer transition-colors ${
                              active
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {day.short}
                          </button>
                          <input
                            type="time"
                            disabled={!active}
                            value={dayTime}
                            onChange={(e) => updateDayTime(day.id, e.target.value)}
                            aria-label={`${day.full} reminder time`}
                            className="w-full rounded border border-slate-200 bg-white px-1 py-0.5 font-mono-code text-[10px] text-slate-800 disabled:opacity-40 focus:border-blue-500 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Custom Mode 3: Every N Days */}
              {customMode === 'every_n_days' ? (
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 font-medium">
                  <label className="inline-flex items-center gap-1.5">
                    <span>Every</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={value.intervalDays ?? 2}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          intervalDays: Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <span>day(s)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>at</span>
                    <input
                      type="time"
                      required
                      value={value.time || '09:00'}
                      onChange={(e) => onChange({ ...value, time: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>starting</span>
                    <input
                      type="date"
                      value={value.startDate || scheduledDate || formatLocalDateISO()}
                      onChange={(e) => onChange({ ...value, startDate: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                </div>
              ) : null}

              {/* Custom Mode 4: Every Nth Date of Every Month */}
              {customMode === 'monthly_date' ? (
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 font-medium">
                  <label className="inline-flex items-center gap-1.5">
                    <span>On date</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={value.dayOfMonth ?? 1}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          dayOfMonth: Math.max(1, Math.min(31, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <span>of every month</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>at</span>
                    <input
                      type="time"
                      required
                      value={value.time || '09:00'}
                      onChange={(e) => onChange({ ...value, time: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                </div>
              ) : null}

              {/* Custom Mode 5: Every N Weeks (Selected Weekdays) */}
              {customMode === 'every_n_weeks' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 font-medium">
                    <label className="inline-flex items-center gap-1.5">
                      <span>Every</span>
                      <input
                        type="number"
                        min={1}
                        max={52}
                        value={value.intervalWeeks ?? 2}
                        onChange={(e) =>
                          onChange({
                            ...value,
                            intervalWeeks: Math.max(1, Math.min(52, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                      <span>week(s)</span>
                    </label>

                    <label className="inline-flex items-center gap-1.5">
                      <span>at</span>
                      <input
                        type="time"
                        required
                        value={value.time || '09:00'}
                        onChange={(e) => onChange({ ...value, time: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                      />
                    </label>

                    <label className="inline-flex items-center gap-1.5">
                      <span>starting</span>
                      <input
                        type="date"
                        value={value.startDate || scheduledDate || formatLocalDateISO()}
                        onChange={(e) => onChange({ ...value, startDate: e.target.value })}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] text-slate-500 mr-1">On:</span>
                    {WEEKDAYS.map((day) => {
                      const picked = (value.daysOfWeek || []).includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => toggleDay(day.id)}
                          title={day.full}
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
                </div>
              ) : null}

              {/* Custom Mode 6: Every Nth Week's Day of Month (e.g. Every 2nd week's Wednesday) */}
              {customMode === 'nth_weekday_of_month' ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium">
                  <span>Every</span>
                  <select
                    value={value.weekOfMonth ?? 2}
                    onChange={(e) => onChange({ ...value, weekOfMonth: Number(e.target.value) })}
                    aria-label="Week ordinal of month"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {WEEK_ORDINALS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={value.nthWeekday ?? 3}
                    onChange={(e) => onChange({ ...value, nthWeekday: Number(e.target.value) })}
                    aria-label="Weekday of month"
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full}
                      </option>
                    ))}
                  </select>

                  <span>of every month at</span>
                  <input
                    type="time"
                    required
                    value={value.time || '09:00'}
                    onChange={(e) => onChange({ ...value, time: e.target.value })}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              ) : null}

              {/* Custom Mode 7: Every Nth Date of Every N Months */}
              {customMode === 'every_n_months_date' ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 font-medium">
                  <label className="inline-flex items-center gap-1.5">
                    <span>On date</span>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={value.dayOfMonth ?? 1}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          dayOfMonth: Math.max(1, Math.min(31, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>of every</span>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={value.intervalMonths ?? 2}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          intervalMonths: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                    <span>month(s)</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>at</span>
                    <input
                      type="time"
                      required
                      value={value.time || '09:00'}
                      onChange={(e) => onChange({ ...value, time: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                    />
                  </label>

                  <label className="inline-flex items-center gap-1.5">
                    <span>starting</span>
                    <input
                      type="date"
                      value={value.startDate || scheduledDate || formatLocalDateISO()}
                      onChange={(e) => onChange({ ...value, startDate: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono-code text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                </div>
              ) : null}

              {/* Custom Mode 8: Specific Days of Week (Fixed Time) */}
              {customMode === 'weekdays' ? (
                <div className="flex flex-wrap items-center gap-2.5">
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
                  <div className="flex flex-wrap items-center gap-1">
                    {WEEKDAYS.map((day) => {
                      const picked = (value.daysOfWeek || []).includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          onClick={() => toggleDay(day.id)}
                          title={day.full}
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
                </div>
              ) : null}
            </div>
          ) : (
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

              {value.type === 'weekly' ? (
                <div className="flex flex-wrap items-center gap-1">
                  {WEEKDAYS.map((day) => {
                    const picked = (value.daysOfWeek || []).includes(day.id);
                    return (
                      <button
                        key={day.id}
                        type="button"
                        onClick={() => toggleDay(day.id)}
                        title={day.full}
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
          )}

          {/* Bottom Bar: Sound Toggle + Test */}
          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/50">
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
