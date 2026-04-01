import mongoose from "mongoose";

const adminNotificationSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      enum: ["device_registered"],
    },
    deviceId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, default: "" },
    readAt: { type: Date, default: null },
  },
  {
    collection: "admin_notifications",
    timestamps: { createdAt: true, updatedAt: false },
  },
);

adminNotificationSchema.index({ createdAt: -1 });

export const AdminNotification =
  mongoose.models.AdminNotification ||
  mongoose.model("AdminNotification", adminNotificationSchema);
