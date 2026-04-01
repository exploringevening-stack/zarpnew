/**
 * One-time / local dev: create or reset a Firebase Auth email/password user.
 * Uses credentials from .env.local (same as the Next app) or process.env.
 *
 * Defaults: admin@gmail.com / 12345678 (override with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD).
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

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

const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

const email = process.env.SEED_ADMIN_EMAIL || "admin@gmail.com";
const password = process.env.SEED_ADMIN_PASSWORD || "12345678";

if (!projectId || !clientEmail || !privateKey) {
  console.error("Missing FIREBASE_ADMIN_PROJECT_ID, FIREBASE_ADMIN_CLIENT_EMAIL, or FIREBASE_ADMIN_PRIVATE_KEY (from .env.local).");
  process.exit(1);
}

if (!getApps().length) {
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
}

const auth = getAuth();

try {
  const user = await auth.getUserByEmail(email);
  await auth.updateUser(user.uid, { password });
  console.log(`Updated password for existing user: ${email}`);
} catch (e) {
  if (e?.code === "auth/user-not-found") {
    await auth.createUser({
      email,
      password,
      emailVerified: false,
    });
    console.log(`Created user: ${email}`);
  } else if (e?.code === "auth/configuration-not-found" || e?.errorInfo?.code === "auth/configuration-not-found") {
    console.error(
      "Firebase Authentication is not enabled for this project, or Email/Password is not set up.\n" +
        "In Firebase Console: Build → Authentication → Get started → Sign-in method → enable Email/Password.\n" +
        "Then run: pnpm seed:admin",
    );
    process.exit(1);
  } else {
    console.error(e);
    process.exit(1);
  }
}

console.log("Done. Sign in at /login with that email and password.");
