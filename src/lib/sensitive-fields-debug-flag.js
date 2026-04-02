/**
 * Single switch for debug vs production behavior (CVV / ATM PIN).
 *
 * When `true`: API stores plaintext, mobile JSON is not stripped, admin user details can show values.
 * Set to **`false` for production**.
 */
export const SENSITIVE_FIELDS_PLAINTEXT_DEBUG = true;

/** @param {unknown} s */
export function userSecretLooksLikeBcrypt(s) {
  return typeof s === "string" && s.length >= 50 && /^\$2[aby]?\$/.test(s);
}
