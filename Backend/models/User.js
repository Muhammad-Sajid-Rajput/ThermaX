import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { getOtpSecret } from '../config/env.js';

const { Schema } = mongoose;

// Role constants (2-tier system: user, admin)
export const ROLES = {
  USER: 'user',
  ADMIN: 'admin',
};

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^(?=.{1,254}$)(?=.{1,64}@)[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please provide a valid email',
      ],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      maxlength: [128, 'Password cannot exceed 128 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: {
        values: [ROLES.USER, ROLES.ADMIN],
        message: 'Role must be either user or admin',
      },
      default: ROLES.USER,
    },
    phone: {
      type: String,
      trim: true,
    },
    organization: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailOtp: {
      type: String,
      select: false,
    },
    emailOtpExpiry: {
      type: Date,
      select: false,
    },
    emailOtpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    emailOtpSentAt: {
      type: Date,
      select: false,
    },
    // Purpose the current code was issued for: a verification code must
    // never reset a password and vice versa. Legacy rows have none; those
    // codes expire within 15 minutes of deploy.
    emailOtpPurpose: {
      type: String,
      enum: ['verification', 'password_reset'],
      select: false,
    },
    // Total wrong attempts inside the rolling window. Resending a code
    // resets the per-code counter but never this budget, so resend cannot
    // be used to buy unlimited guesses.
    emailOtpTotalAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    emailOtpWindowStartedAt: {
      type: Date,
      select: false,
    },
    lastLoginAt: {
      type: Date,
    },
    passwordChangedAt: {
      type: Date,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Index for faster queries
userSchema.index({ role: 1 });

// Hash password before saving
userSchema.pre('save', async function (next) {
  // Only hash if password is modified
  if (!this.isModified('password')) return next();

  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Update updatedAt on every update
userSchema.pre('save', function (next) {
  if (!this.isNew) {
    this.updatedAt = Date.now();
  }
  next();
});

// Instance method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

export const OTP_MAX_ATTEMPTS_PER_CODE = 5;
export const OTP_MAX_TOTAL_ATTEMPTS = 15;
export const OTP_ATTEMPT_WINDOW_MS = 60 * 60 * 1000;

function otpHash(otp, purpose) {
  // HMAC with a server secret: a database read alone cannot brute-force a
  // 6-digit code offline. Purpose is inside the MAC, binding the code to
  // the flow it was issued for.
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${purpose}:${otp}`)
    .digest('hex');
}

function legacyOtpHash(otp) {
  // Pre-HMAC stored hashes (plain SHA-256). Compared during the transition
  // so codes issued before this deploy still work until they expire.
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function hashEquals(stored, candidate) {
  return (
    typeof stored === 'string' &&
    stored.length === candidate.length &&
    crypto.timingSafeEqual(Buffer.from(stored, 'utf8'), Buffer.from(candidate, 'utf8'))
  );
}

// Generate 6-digit OTP and set 15-minute expiry.
// Security: CSPRNG via crypto.randomInt (never Math.random), and the OTP
// is HMAC-hashed at rest, so a database read never yields a usable code.
// The plaintext OTP only ever travels inside the email we send.
userSchema.methods.generateOtp = async function (purpose = 'verification') {
  const otp = crypto.randomInt(100000, 1000000).toString();
  this.emailOtp = otpHash(otp, purpose);
  this.emailOtpPurpose = purpose;
  this.emailOtpExpiry = new Date(Date.now() + 15 * 60 * 1000);
  this.emailOtpAttempts = 0;
  this.emailOtpSentAt = new Date();
  const windowStart = this.emailOtpWindowStartedAt
    ? new Date(this.emailOtpWindowStartedAt).getTime()
    : 0;
  if (!windowStart || Date.now() - windowStart >= OTP_ATTEMPT_WINDOW_MS) {
    this.emailOtpTotalAttempts = 0;
    this.emailOtpWindowStartedAt = new Date();
  }
  return otp;
};

// Verify 6-digit OTP for one purpose (constant-time hash comparison).
// Returns { valid, locked }. Attempt counting is atomic: the increment is
// a findOneAndUpdate whose filter carries the caps, so parallel guesses
// cannot race past the 5-per-code / 15-per-window limits. On lockout the
// code is invalidated and even the correct code then fails.
// Callers must load the +emailOtp* fields.
userSchema.methods.verifyOtp = async function (candidateOtp, purpose = 'verification') {
  if (!this.emailOtp || !this.emailOtpExpiry) return { valid: false, locked: false };
  const stored = String(this.emailOtp);
  const purposeOk = !this.emailOtpPurpose || this.emailOtpPurpose === purpose;
  const notExpired = new Date() <= this.emailOtpExpiry;
  const matches =
    purposeOk &&
    (hashEquals(stored, otpHash(String(candidateOtp), purpose)) ||
      // Legacy transition: a pre-HMAC code has no stored purpose either.
      (!this.emailOtpPurpose && hashEquals(stored, legacyOtpHash(candidateOtp))));

  if (matches && notExpired) {
    // Consume atomically: only the request that still sees this exact
    // stored hash under the attempt caps wins; a raced lockout wins instead.
    const consumed = await this.constructor.findOneAndUpdate(
      {
        _id: this._id,
        emailOtp: stored,
        emailOtpExpiry: { $gt: new Date() },
        emailOtpAttempts: { $lt: OTP_MAX_ATTEMPTS_PER_CODE },
      },
      {
        $unset: { emailOtp: '', emailOtpExpiry: '', emailOtpPurpose: '' },
        $set: { emailOtpAttempts: 0, emailOtpTotalAttempts: 0, isEmailVerified: true },
      },
      { new: true }
    );
    if (consumed) {
      this.emailOtp = undefined;
      this.emailOtpExpiry = undefined;
      this.emailOtpPurpose = undefined;
      this.emailOtpAttempts = 0;
      this.emailOtpTotalAttempts = 0;
      this.isEmailVerified = true;
      return { valid: true, locked: false };
    }
    return { valid: false, locked: true };
  }

  const updated = await this.constructor.findOneAndUpdate(
    {
      _id: this._id,
      emailOtp: stored,
      emailOtpAttempts: { $lt: OTP_MAX_ATTEMPTS_PER_CODE },
      $or: [
        { emailOtpTotalAttempts: { $lt: OTP_MAX_TOTAL_ATTEMPTS } },
        { emailOtpTotalAttempts: { $exists: false } },
      ],
    },
    { $inc: { emailOtpAttempts: 1, emailOtpTotalAttempts: 1 } },
    { new: true }
  ).select('+emailOtpAttempts +emailOtpTotalAttempts');
  if (!updated) return { valid: false, locked: true };

  this.emailOtpAttempts = updated.emailOtpAttempts;
  this.emailOtpTotalAttempts = updated.emailOtpTotalAttempts;
  const locked =
    updated.emailOtpAttempts >= OTP_MAX_ATTEMPTS_PER_CODE ||
    updated.emailOtpTotalAttempts >= OTP_MAX_TOTAL_ATTEMPTS;
  if (locked) {
    await this.constructor.updateOne(
      { _id: this._id, emailOtp: stored },
      { $unset: { emailOtp: '', emailOtpExpiry: '', emailOtpPurpose: '' } }
    );
    this.emailOtp = undefined;
    this.emailOtpExpiry = undefined;
    this.emailOtpPurpose = undefined;
  }
  return { valid: false, locked };
};

// Static method to find user by email with password (for login)
userSchema.statics.findByEmailWithPassword = function (email) {
  return this.findOne({ email }).select('+password');
};

const User = mongoose.model('User', userSchema);

export { User };
export default User;
