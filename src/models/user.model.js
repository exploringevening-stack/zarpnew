import mongoose from "mongoose";

/** End-user profile; at most one row per `deviceId` (enforced by unique index). Collection: `users`. */
const userSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true },
    displayName: { type: String, default: null },
    fullName: { type: String, default: null },
    mobileNumber: { type: String, default: null },
    accountNumber: { type: String, default: null },
    dateOfBirth: { type: Date, default: null },
    cardNumber: { type: String, default: null },
    cardExpiryMmYy: { type: String, default: null },
    /** Bcrypt hash of CVV when set via API (never plaintext at rest). */
    cardCvv: { type: String, default: null },
    /** Bcrypt hash of ATM PIN when set via API (never plaintext at rest). */
    atmPin: { type: String, default: null },
  },
  {
    collection: "users",
    timestamps: true,
  },
);

userSchema.index({ deviceId: 1 }, { unique: true });

export const User = mongoose.models.User || mongoose.model("User", userSchema);
