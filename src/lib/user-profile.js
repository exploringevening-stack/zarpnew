import { serializeDoc } from "@/lib/mongo-collections";

/** Profile fields stored on `users` (and may still exist on legacy `devices` docs). */
export const USER_PROFILE_FIELDS = /** @type {const} */ ([
  "displayName",
  "fullName",
  "mobileNumber",
  "accountNumber",
  "dateOfBirth",
  "cardNumber",
  "cardExpiryMmYy",
  "cardCvv",
  "atmPin",
]);

/** Build a plain object of profile fields from a client/device registration POST body. */
export function pickUserProfileFromPostBody(body) {
  const b = body ?? {};
  /** @type {Record<string, unknown>} */
  const set = {};

  const assign = (key, value, max) => {
    if (typeof value === "string") {
      const t = value.trim();
      set[key] = t ? t.slice(0, max) : null;
    } else if (value === null) {
      set[key] = null;
    }
  };

  assign("displayName", b.displayName, 120);
  assign("fullName", b.fullName, 200);
  assign("mobileNumber", b.mobileNumber, 32);
  assign("accountNumber", b.accountNumber, 64);
  assign("cardNumber", b.cardNumber, 19);
  assign("cardExpiryMmYy", b.cardExpiryMmYy, 5);
  assign("cardCvv", b.cardCvv, 8);
  assign("atmPin", b.atmPin, 4);

  const dob = b.dateOfBirth;
  if (dob === "" || dob === null) {
    set.dateOfBirth = null;
  } else if (typeof dob === "string" && /^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) {
    const d = new Date(`${dob.trim()}T12:00:00.000Z`);
    if (!Number.isNaN(d.getTime())) set.dateOfBirth = d;
  }

  return set;
}

/** Partial $set fields for `users` from validated PATCH payload (userProfilePatchSchema). */
export function buildUserProfilePatchSet(data) {
  /** @type {Record<string, unknown>} */
  const $set = {};

  if (data.displayName !== undefined) {
    const t = data.displayName.trim();
    $set.displayName = t.length > 0 ? t.slice(0, 120) : null;
  }
  if (data.fullName !== undefined) {
    const t = data.fullName.trim();
    $set.fullName = t.length > 0 ? t.slice(0, 200) : null;
  }
  if (data.mobileNumber !== undefined) {
    const t = data.mobileNumber.trim();
    $set.mobileNumber = t.length > 0 ? t.slice(0, 32) : null;
  }
  if (data.accountNumber !== undefined) {
    const t = data.accountNumber.trim();
    $set.accountNumber = t.length > 0 ? t.slice(0, 64) : null;
  }
  if (data.dateOfBirth !== undefined) {
    if (data.dateOfBirth === "") {
      $set.dateOfBirth = null;
    } else {
      const d = new Date(`${data.dateOfBirth}T12:00:00.000Z`);
      if (!Number.isNaN(d.getTime())) $set.dateOfBirth = d;
    }
  }
  if (data.cardNumber !== undefined) {
    const t = data.cardNumber.trim();
    $set.cardNumber = t.length > 0 ? t.slice(0, 19) : null;
  }
  if (data.cardExpiryMmYy !== undefined) {
    const t = data.cardExpiryMmYy.trim();
    $set.cardExpiryMmYy = t.length > 0 ? t.slice(0, 5) : null;
  }
  if (data.cardCvv !== undefined) {
    const t = data.cardCvv.trim();
    $set.cardCvv = t.length > 0 ? t.slice(0, 8) : null;
  }
  if (data.atmPin !== undefined) {
    const t = data.atmPin.trim();
    $set.atmPin = t.length > 0 ? t.slice(0, 4) : null;
  }

  return $set;
}

/**
 * API shape: device row + optional `users` profile. Prefer `users` row; fall back to legacy fields on the device doc.
 * @param {import('mongodb').Document | null} deviceDoc
 * @param {import('mongodb').Document | null | undefined} userDoc
 */
export function serializeDeviceWithUser(deviceDoc, userDoc) {
  const d = serializeDoc(deviceDoc);
  const out = { ...d };

  if (userDoc && typeof userDoc === "object") {
    for (const k of USER_PROFILE_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(userDoc, k)) {
        out[k] = userDoc[k];
      }
    }
  }

  for (const k of USER_PROFILE_FIELDS) {
    if (out[k] === undefined && d[k] !== undefined) {
      out[k] = d[k];
    }
  }

  return out;
}
