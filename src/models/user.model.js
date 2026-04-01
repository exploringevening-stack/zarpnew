import mongoose from "mongoose";

/** End-user profile; many users may share the same `deviceId` (one physical device). Collection: `users`. */
const userSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true },
    displayName: { type: String, default: null },
    fullName: { type: String, default: null },
    mobileNumber: { type: String, default: null },
    accountNumber: { type: String, default: null },
    dateOfBirth: { type: Date, default: null },
    cardNumber: { type: String, default: null },
  },
  {
    collection: "users",
    timestamps: true,
  },
);

userSchema.index({ deviceId: 1, createdAt: -1 });

export const User = mongoose.models.User || mongoose.model("User", userSchema);
