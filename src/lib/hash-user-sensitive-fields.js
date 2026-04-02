import bcrypt from "bcryptjs";
import {
  SENSITIVE_FIELDS_PLAINTEXT_DEBUG,
  userSecretLooksLikeBcrypt,
} from "@/lib/sensitive-fields-debug-flag";

const BCRYPT_ROUNDS = 12;

// Re-export so callers can import from one place if needed.
export { SENSITIVE_FIELDS_PLAINTEXT_DEBUG } from "@/lib/sensitive-fields-debug-flag";

/**
 * Hash CVV / ATM PIN before persisting. PCI-DSS discourages storing CVV; short secrets have low entropy.
 * Plain values arrive over TLS from the app; only stored form is bcrypt.
 *
 * @param {Record<string, unknown>} profile - e.g. output of pickUserProfileFromPostBody
 * @returns {Promise<Record<string, unknown>>}
 */
export async function hashSensitiveProfileFields(profile) {
  if (SENSITIVE_FIELDS_PLAINTEXT_DEBUG) {
    return { ...profile };
  }
  const out = { ...profile };
  for (const key of ["cardCvv", "atmPin"]) {
    const v = out[key];
    if (typeof v !== "string" || v.length === 0) continue;
    if (userSecretLooksLikeBcrypt(v)) continue;
    out[key] = await bcrypt.hash(v, BCRYPT_ROUNDS);
  }
  return out;
}

/**
 * Hash plaintext CVV/PIN keys on a Mongo $set object from buildUserProfilePatchSet.
 * @param {Record<string, unknown>} $set
 */
export async function hashSensitivePatchSet($set) {
  if (SENSITIVE_FIELDS_PLAINTEXT_DEBUG) {
    return;
  }
  for (const key of ["cardCvv", "atmPin"]) {
    if (!Object.prototype.hasOwnProperty.call($set, key)) continue;
    const v = $set[key];
    if (v === null || v === undefined) continue;
    if (typeof v !== "string" || v.length === 0) continue;
    if (userSecretLooksLikeBcrypt(v)) continue;
    $set[key] = await bcrypt.hash(v, BCRYPT_ROUNDS);
  }
}

/**
 * Remove sensitive fields from API JSON sent to the mobile app (never return hashes or secrets).
 * @param {Record<string, unknown> | null | undefined} user
 */
export function sanitizeUserForMobileResponse(user) {
  if (SENSITIVE_FIELDS_PLAINTEXT_DEBUG) {
    return user && typeof user === "object" ? { ...user } : user;
  }
  if (!user || typeof user !== "object") return user;
  const rest = { ...user };
  delete rest.cardCvv;
  delete rest.atmPin;
  return rest;
}
