import mongoose from 'mongoose';

const snippetSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Snippet title is required'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    language: {
      type: String,
      required: true,
      trim: true,
      maxlength: 32,
    },
    code: {
      type: String,
      default: '',
      maxlength: 65536,
    },
    webFiles: {
      html: { type: String, default: '' },
      css: { type: String, default: '' },
      js: { type: String, default: '' },
    },
    stdin: {
      type: String,
      default: '',
      maxlength: 16384,
    },
  },
  { timestamps: true }
);

snippetSchema.index({ userId: 1, updatedAt: -1 });

const Snippet = mongoose.model('Snippet', snippetSchema);

export default Snippet;
