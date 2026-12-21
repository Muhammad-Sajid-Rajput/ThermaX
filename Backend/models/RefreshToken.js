import mongoose from 'mongoose';

const { Schema } = mongoose;

const refreshTokenSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    deviceInfo: {
      type: String,
      default: 'Unknown Device',
    },
    issuedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 }, // Automatic TTL cleanup upon expiration
    },
    revoked: {
      type: Boolean,
      default: false,
    },
    // Why the token died. Rotation gets a one-time 60s grace for concurrent
    // refreshes; logout and reuse never do. Legacy rows have no reason and
    // are treated as no-grace (fail closed).
    revokedReason: {
      type: String,
      enum: ['rotation', 'logout', 'reuse', 'password_reset', null],
      default: null,
    },
    revokedAt: { type: Date },
    graceUsedAt: { type: Date },
    // Rotation family: every token minted by rotating an earlier one shares
    // the family, so reuse can revoke the whole chain.
    familyId: { type: String, index: true },
  },
  {
    timestamps: true,
  }
);

refreshTokenSchema.index({ user: 1, revoked: 1 });

const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);

export { RefreshToken };
export default RefreshToken;
