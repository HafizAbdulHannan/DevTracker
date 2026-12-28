import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    authorName: {
      type: String,
      default: 'DevTracker User',
      trim: true,
      maxlength: 80,
    },
    authorEmail: {
      type: String,
      default: '',
      trim: true,
      lowercase: true,
      maxlength: 120,
    },
    authorRole: {
      type: String,
      default: 'Developer',
      trim: true,
      maxlength: 60,
    },
    type: {
      type: String,
      required: true,
      enum: ['contact', 'feedback', 'review', 'question', 'suggestion', 'report'],
      index: true,
    },
    category: {
      type: String,
      default: '',
      trim: true,
      maxlength: 60,
    },
    subject: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
      maxlength: 2500,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', ''],
      default: '',
    },
    severity: {
      type: String,
      enum: ['low', 'medium', 'high', 'critical', ''],
      default: '',
    },
    diagnostics: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    status: {
      type: String,
      enum: ['open', 'reviewed', 'planned', 'answered'],
      default: 'open',
    },
    adminReply: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    repliedAt: {
      type: Date,
      default: null,
    },
    repliedBy: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    upvotes: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ type: 1, createdAt: -1 });

const Submission = mongoose.model('Submission', submissionSchema);

export default Submission;
