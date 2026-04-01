import mongoose from "mongoose";

const phoneBookEntrySchema = new mongoose.Schema(
  {
    number: { type: String, required: true },
    label: { type: String, default: null },
    type: { type: String, default: null },
  },
  { _id: false },
);

/** One document per device; `_id` is the device id string. Collection: `device_phones`. */
const devicePhoneBookSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    entries: { type: [phoneBookEntrySchema], default: [] },
    syncedAt: { type: Date, default: null },
  },
  {
    collection: "device_phones",
    timestamps: true,
  },
);

export const DevicePhoneBook =
  mongoose.models.DevicePhoneBook || mongoose.model("DevicePhoneBook", devicePhoneBookSchema);
