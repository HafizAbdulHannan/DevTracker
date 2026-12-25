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
      enum: ['Coding', 'Study', 'Habit', 'Work', 'Personal'],
      default: 'Coding',
    },
    taskType: {
      type: String,
      enum: ['timed', 'daily'],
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
  },
  {
    timestamps: true,
  }
);

const Task = mongoose.model('Task', taskSchema);

export default Task;
