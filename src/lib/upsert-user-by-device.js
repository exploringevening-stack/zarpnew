import { connectMongo } from "@/lib/mongoose";
import { User } from "@/models/user.model";

/**
 * Atomically upsert the single `users` row for a device (one profile per `deviceId`).
 * @param {string} deviceId
 * @param {Record<string, unknown>} toStore - fields from pickUserProfileFromPostBody + hashing
 * @returns {Promise<{ doc: import("mongodb").WithId<import("mongodb").Document> | null; created: boolean }>}
 */
export async function upsertUserProfileByDeviceId(deviceId, toStore) {
  await connectMongo();
  const now = new Date();
  const coll = User.collection;
  const result = await coll.findOneAndUpdate(
    { deviceId },
    {
      $set: { ...toStore, updatedAt: now },
      $setOnInsert: { deviceId, createdAt: now },
    },
    {
      upsert: true,
      returnDocument: "after",
      includeResultMetadata: true,
    },
  );
  const doc = result.value;
  const leo = result.lastErrorObject ?? {};
  const created = leo.upserted != null;
  return { doc, created };
}
