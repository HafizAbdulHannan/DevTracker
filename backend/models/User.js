import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    resetCodeHash: {
      type: String,
      default: '',
      select: false,
    },
    resetCodeExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
    resetCodeAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    role: {
      type: String,
      default: 'Developer',
      trim: true,
      maxlength: [60, 'Role cannot exceed 60 characters'],
    },
    bio: {
      type: String,
      default: '',
      trim: true,
      maxlength: [240, 'Bio cannot exceed 240 characters'],
    },
    status: {
      type: String,
      enum: ['active', 'deactivated'],
      default: 'active',
    },
    isAdmin: {
      type: Boolean,
      default: false,
    },
    plan: {
      type: String,
      enum: ['free', 'pro'],
      default: 'free',
    },
    lifetimePro: {
      type: Boolean,
      default: false,
    },
    oauthProviders: {
      githubId: { type: String, default: '' },
      googleId: { type: String, default: '' },
      githubUsername: { type: String, default: '' },
    },
    aiUsage: {
      dateISO: { type: String, default: '' },
      chatCount: { type: Number, default: 0 },
      ttsCount: { type: Number, default: 0 },
      liveSeconds: { type: Number, default: 0 },
    },
    emailRemindersEnabled: {
      type: Boolean,
      default: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Karachi',
      trim: true,
      maxlength: 64,
    },
    preferences: {
      aiContextAccess: { type: Boolean, default: true },
      rememberCompilerDrafts: { type: Boolean, default: true },
      cacheDailyQuotes: { type: Boolean, default: true },
      defaultFocusMinutes: { type: Number, default: 30, min: 5, max: 240 },
      weekStartsOn: { type: String, enum: ['monday', 'sunday'], default: 'monday' },
      timeFormat: { type: String, enum: ['12h', '24h'], default: '12h' },
    },
    pushSubscriptions: {
      type: [
        {
          endpoint: { type: String, required: true },
          expirationTime: { type: Number, default: null },
          keys: {
            p256dh: { type: String, required: true },
            auth: { type: String, required: true },
          },
          userAgent: { type: String, default: '' },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model('User', userSchema);

export default User;
