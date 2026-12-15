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
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model('User', userSchema);

export default User;
