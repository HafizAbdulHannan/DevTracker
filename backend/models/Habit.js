import mongoose from 'mongoose';

const habitSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      default: 'guest',
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Habit name is required'],
      trim: true,
      maxlength: [140, 'Habit name cannot exceed 140 characters'],
    },
    mode: {
      type: String,
      enum: ['adopt', 'lose'],
      required: true,
      default: 'adopt',
    },
    trigger: {
      type: String,
      default: '',
      trim: true,
    },
    replacement: {
      type: String,
      default: '',
      trim: true,
    },
    targetDays: {
      type: Number,
      default: 21,
      min: 1,
      max: 365,
    },
    streakDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    bestStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCheckedDate: {
      type: String,
      default: '',
    },
    completedDates: {
      type: [String],
      default: [],
    },
    slipDates: {
      type: [String],
      default: [],
    },
    slipCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

const Habit = mongoose.model('Habit', habitSchema);

export default Habit;
