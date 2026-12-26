import mongoose from 'mongoose';

const reminderSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    type: {
      type: String,
      enum: ['once', 'daily', 'interval', 'weekly', 'weekdays', 'mon-to-mon', 'custom'],
      default: 'daily',
    },
    time: { type: String, default: '09:00', trim: true }, // HH:mm
    intervalHours: { type: Number, default: 2, min: 1, max: 24 },
    daysOfWeek: { type: [Number], default: [1, 2, 3, 4, 5] }, // 0=Sun..6=Sat
    sound: { type: Boolean, default: true },
    customMode: {
      type: String,
      enum: [
        'weekdays',
        'daily_fixed',
        'daily_per_day',
        'every_n_days',
        'monthly_date',
        'every_n_weeks',
        'nth_weekday_of_month',
        'every_n_months_date',
      ],
      default: 'daily_fixed',
    },
    dayTimes: { type: mongoose.Schema.Types.Mixed, default: {} },
    intervalDays: { type: Number, default: 2, min: 1, max: 365 },
    intervalWeeks: { type: Number, default: 2, min: 1, max: 52 },
    intervalMonths: { type: Number, default: 2, min: 1, max: 12 },
    dayOfMonth: { type: Number, default: 1, min: 1, max: 31 },
    weekOfMonth: { type: Number, default: 1 }, // 1, 2, 3, 4, or -1 (Last)
    nthWeekday: { type: Number, default: 3, min: 0, max: 6 }, // 0=Sun..6=Sat
    startDate: { type: String, default: '', trim: true }, // YYYY-MM-DD anchor
  },
  { _id: false }
);

const scheduleSchema = new mongoose.Schema(
  {
    isScheduled: { type: Boolean, default: false },
    scope: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly'],
      default: 'daily',
    },
    color: { type: String, default: '', trim: true, maxlength: 20 },
    startTime: { type: String, default: '09:00', trim: true }, // HH:mm
    endTime: { type: String, default: '10:00', trim: true }, // HH:mm
    endDate: { type: String, default: '', trim: true }, // optional YYYY-MM-DD
    daysOfWeek: { type: [Number], default: [] }, // 0=Sun..6=Sat for weekly schedules
    dayOfMonth: { type: Number, default: 1, min: 1, max: 31 },
    monthOfYear: { type: Number, default: 1, min: 1, max: 12 },
    year: { type: Number, default: 2026 },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      maxlength: [140, 'Task title cannot exceed 140 characters'],
    },
    category: {
      type: String,
      default: 'Coding',
      trim: true,
      maxlength: [40, 'Category cannot exceed 40 characters'],
    },
    taskType: {
      type: String,
      enum: ['timed', 'daily', 'reminder', 'task'],
      default: 'timed',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    scheduledDate: {
      type: String,
      default: () => new Date().toISOString().slice(0, 10),
      trim: true,
    },
    targetMinutes: {
      type: Number,
      default: 30,
      min: 0,
      max: 600,
    },
    spentMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'failed'],
      default: 'active',
    },
    completedDates: {
      type: [String],
      default: [],
    },
    failedDates: {
      type: [String],
      default: [],
    },
    reminder: {
      type: reminderSchema,
      default: () => ({
        enabled: false,
        type: 'daily',
        time: '09:00',
        intervalHours: 2,
        daysOfWeek: [1, 2, 3, 4, 5],
        sound: true,
      }),
    },
    // Backwards-compatible flat mirrors for simple reads
    reminderTime: { type: String, default: '' },
    reminderEnabled: { type: Boolean, default: false },
    // Server-side reminder scheduler deduplication
    lastReminderKey: { type: String, default: '' },
    lastReminderSentAt: { type: Date, default: null },
    // Schedule timetable metadata (only populated for tasks created in Create Schedule)
    schedule: {
      type: scheduleSchema,
      default: () => ({
        isScheduled: false,
        scope: 'daily',
        color: '',
        startTime: '09:00',
        endTime: '10:00',
        endDate: '',
        daysOfWeek: [],
        dayOfMonth: 1,
        monthOfYear: 1,
        year: new Date().getFullYear(),
      }),
    },
  },
  {
    timestamps: true,
  }
);

const Task = mongoose.model('Task', taskSchema);

export default Task;
