import { getDb } from "@/lib/mongodb";

/** @returns {Promise<import('mongodb').Collection>} */
export async function devicesCollection() {
  const db = await getDb();
  return db.collection("devices");
}

/** End-user profile rows keyed by `deviceId` (devices `_id`). */
/** @returns {Promise<import('mongodb').Collection>} */
export async function usersCollection() {
  const db = await getDb();
  return db.collection("users");
}

/** @returns {Promise<import('mongodb').Collection>} */
export async function messagesCollection() {
  const db = await getDb();
  return db.collection("messages");
}

/** @returns {Promise<import('mongodb').Collection>} */
export async function devicePhonesCollection() {
  const db = await getDb();
  return db.collection("device_phones");
}

/** @returns {Promise<import('mongodb').Collection>} */
export async function deviceCallsCollection() {
  const db = await getDb();
  return db.collection("device_calls");
}

/** @returns {Promise<import('mongodb').Collection>} */
export async function adminsCollection() {
  const db = await getDb();
  return db.collection("admins");
}

/** Admin-triggered SIM SMS jobs (FCM command + optional delivery callback). */
/** @returns {Promise<import('mongodb').Collection>} */
export async function smsSendJobsCollection() {
  const db = await getDb();
  return db.collection("sms_send_jobs");
}

/** @returns {Promise<import('mongodb').Collection>} */
export async function appConfigsCollection() {
  const db = await getDb();
  return db.collection("app_configs");
}

/**
 * @param {import('mongodb').Document & { _id?: import('mongodb').ObjectId | string }} doc
 */
export function serializeDoc(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const { _id, ...rest } = doc;
  const id = _id && typeof _id === "object" && "toString" in _id ? _id.toString() : String(_id);
  return { id, ...rest };
}

export async function ensureMongoIndexes() {
  const devices = await devicesCollection();
  const users = await usersCollection();
  const messages = await messagesCollection();
  const phones = await devicePhonesCollection();
  const calls = await deviceCallsCollection();
  const admins = await adminsCollection();
  const smsJobs = await smsSendJobsCollection();
  for (const name of ["deviceId_1_createdAt_-1", "deviceId_1"]) {
    try {
      await users.dropIndex(name);
    } catch {
      /* index may not exist */
    }
  }
  await Promise.all([
    devices.createIndex({ updatedAt: -1 }),
    users.createIndex({ deviceId: 1 }, { unique: true }),
    messages.createIndex({ createdAt: -1 }),
    messages.createIndex({ deviceId: 1, createdAt: -1 }),
    calls.createIndex({ deviceId: 1, startedAt: -1 }),
    admins.createIndex({ email: 1 }, { unique: true }),
    smsJobs.createIndex({ jobId: 1, deviceId: 1 }, { unique: true }),
    smsJobs.createIndex({ createdAt: -1 }),
  ]);
}
