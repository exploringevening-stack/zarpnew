import { adminRtdb } from "@/lib/firebase/admin";
import {
  deviceCallsCollection,
  devicePhonesCollection,
  devicesCollection,
  messagesCollection,
  usersCollection,
} from "@/lib/mongo-collections";

/**
 * Deletes device doc and related Mongo + RTDB presence. Returns true if device existed and was removed.
 * @param {string} deviceId
 */
export async function deleteDeviceAndRelatedData(deviceId) {
  const messages = await messagesCollection();
  const calls = await deviceCallsCollection();
  const phones = await devicePhonesCollection();
  const devices = await devicesCollection();
  const users = await usersCollection();

  await messages.deleteMany({ deviceId });
  await calls.deleteMany({ deviceId });
  await phones.deleteOne({ _id: deviceId });
  await users.deleteMany({ deviceId });

  const result = await devices.deleteOne({ _id: deviceId });

  try {
    await adminRtdb.ref(`presence/${deviceId}`).remove();
  } catch {
    /* RTDB cleanup is best-effort */
  }

  return result.deletedCount === 1;
}
