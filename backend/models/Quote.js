import mongoose from 'mongoose';

const quoteSchema = new mongoose.Schema(
  {
    quoteKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ['quote', 'poetry'],
      default: 'quote',
    },
    theme: {
      type: String,
      default: 'Hardworking',
      trim: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    urdu: {
      type: String,
      default: '',
      trim: true,
    },
    roman: {
      type: String,
      default: '',
      trim: true,
    },
    author: {
      type: String,
      default: 'Unknown',
      trim: true,
    },
    addedDate: {
      type: String, // YYYY-MM-DD when ingested
      default: () => new Date().toISOString().slice(0, 10),
      index: true,
    },
    source: {
      type: String,
      default: 'online',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const Quote = mongoose.model('Quote', quoteSchema);

export default Quote;
