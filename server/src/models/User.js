import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';

const refreshTokenSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    userAgent: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const passwordResetSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    requestedAt: { type: Date, required: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, required: true, select: false },
    refreshTokens: { type: [refreshTokenSchema], default: [], select: false },
    // A pending password reset: one at a time, single use, hashed, short-lived.
    passwordReset: { type: passwordResetSchema, select: false },
    settings: {
      reminders: {
        enabled: { type: Boolean, default: true },
        followUps: { type: Boolean, default: true },
        interviews: { type: Boolean, default: true },
        interviewLeadHours: { type: Number, default: 24, min: 1, max: 72 },
      },
    },
  },
  { timestamps: true }
);

const SALT_ROUNDS = 12;

userSchema.statics.hashPassword = (plain) => bcrypt.hash(plain, SALT_ROUNDS);

userSchema.methods.verifyPassword = function verifyPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.set('toJSON', {
  versionKey: false,
  transform: (_doc, ret) => {
    ret.id = ret._id;
    delete ret._id;
    delete ret.passwordHash;
    delete ret.refreshTokens;
    delete ret.passwordReset;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
