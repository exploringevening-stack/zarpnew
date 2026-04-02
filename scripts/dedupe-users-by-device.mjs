/**
 * Merge duplicate `users` rows that share the same `deviceId`: keeps the row with the latest
 * `updatedAt` (fallback `createdAt`), deletes the rest. Run before `ensureMongoIndexes()` so the
 * unique index on `deviceId` can be created.
 *
 * Loads `.env.local` / `.env` from the admin-panel root.
 *
 * Run: pnpm dedupe:users
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { MongoClient } from "mongodb";

function loadDotEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const text = readFileSync(filePath, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

const root = resolve(process.cwd());
loadDotEnvFile(resolve(root, ".env.local"));
loadDotEnvFile(resolve(root, ".env"));

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "admin_panel";

function sortKey(doc) {
  const u = doc.updatedAt ? new Date(doc.updatedAt).getTime() : 0;
  const c = doc.createdAt ? new Date(doc.createdAt).getTime() : 0;
  return Math.max(u, c);
}

async function main() {
  if (!uri) {
    console.error("MONGODB_URI is not set");
    process.exit(1);
  }

  const client = new MongoClient(uri);
  await client.connect();
  const users = client.db(dbName).collection("users");

  const groups = await users
    .aggregate([
      { $group: { _id: "$deviceId", ids: { $push: "$_id" }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } },
    ])
    .toArray();

  if (groups.length === 0) {
    console.log("No duplicate deviceId groups found.");
    await client.close();
    return;
  }

  let deleted = 0;
  for (const g of groups) {
    const deviceId = g._id;
    const docs = await users.find({ _id: { $in: g.ids } }).toArray();
    docs.sort((a, b) => sortKey(b) - sortKey(a));
    const [winner, ...rest] = docs;
    for (const d of rest) {
      await users.deleteOne({ _id: d._id });
      console.log(`Removed duplicate user ${String(d._id)} (kept ${String(winner._id)}) deviceId=${deviceId}`);
      deleted += 1;
    }
  }

  console.log(`Done. Removed ${deleted} duplicate user document(s) across ${groups.length} deviceId(s).`);
  await client.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
