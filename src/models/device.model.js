import mongoose from "mongoose";
import { DEFAULT_DEVICE_SETTINGS } from "../lib/schemas";

/** Hardware / app registration document. Human profile lives in `User` (`users` collection) keyed by `deviceId`. */
const deviceSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    deviceModel: { type: String, required: true },
    platform: { type: String, required: true },
    fcmToken: { type: String, default: null },
    settings: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({ ...DEFAULT_DEVICE_SETTINGS }),
    },
  },
  {
    collection: "devices",
    timestamps: true,
  },
);

deviceSchema.index({ updatedAt: -1 });

export const Device = mongoose.models.Device || mongoose.model("Device", deviceSchema);
