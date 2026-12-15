import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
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
    targetMinutes: {
      type: Number,
      default: 30,
      min: 1,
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
  },
  {
    timestamps: true,
  }
);

const Task = mongoose.model('Task', taskSchema);

export default Task;
