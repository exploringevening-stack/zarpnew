/**
 * Create or update an admin in MongoDB (`admins` collection) with a bcrypt password hash.
 * Loads `.env.local` / `.env` from the admin-panel root.
 *
 * Defaults: admin@gmail.com / 12345678 — override with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 *
 * Run: pnpm seed:admin
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";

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
const email = (process.env.SEED_ADMIN_EMAIL || "admin@gmail.com").trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD || "12345678";
const saltRounds = 12;

if (!uri) {
  console.error("Missing MONGODB_URI (from .env.local).");
  process.exit(1);
}

const { Admin } = await import("../src/models/admin.model.js");
const { Device } = await import("../src/models/device.model.js");
const { User } = await import("../src/models/user.model.js");
const { DevicePhoneBook } = await import("../src/models/devicePhoneBook.model.js");

try {
  await mongoose.connect(uri, { dbName, bufferCommands: false });

  await Admin.syncIndexes();
  await Device.syncIndexes();
  await User.syncIndexes();
  await DevicePhoneBook.syncIndexes();

  const db = mongoose.connection.db;
  await db.collection("devices").createIndex({ updatedAt: -1 });
  for (const name of ["deviceId_1_createdAt_-1", "deviceId_1"]) {
    try {
      await db.collection("users").dropIndex(name);
    } catch {
      /* index may not exist */
    }
  }
  await db.collection("users").createIndex({ deviceId: 1 }, { unique: true });
  await db.collection("messages").createIndex({ createdAt: -1 });
  await db.collection("messages").createIndex({ deviceId: 1, createdAt: -1 });
  await db.collection("device_calls").createIndex({ deviceId: 1, startedAt: -1 });
  await db.collection("admin_notifications").createIndex({ createdAt: -1 });
  await db.collection("admin_notifications").createIndex({ deviceId: 1 });

  const passwordHash = await bcrypt.hash(password, saltRounds);
  await Admin.updateOne(
    { email },
    {
      $set: { email, passwordHash, updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );

  console.log(`Upserted admin: ${email}`);
  console.log("Done. Sign in at /login with NextAuth (credentials).");
} finally {
  await mongoose.disconnect();
}
