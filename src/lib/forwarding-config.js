import { appConfigsCollection } from "@/lib/mongo-collections";

const DOC_ID = "global_sms_forwarding";
const ENV_DEFAULT = process.env.GLOBAL_SMS_FORWARD_TO?.trim() ?? "";
const PHONE_RE = /^[+0-9][0-9\s\-().]*$/;

export function normalizeForwardTo(value) {
  const v = String(value ?? "").trim();
  if (!v) return "";
  if (!PHONE_RE.test(v)) return "";
  return v;
}

export async function getGlobalForwardTo() {
  const coll = await appConfigsCollection();
  const doc = await coll.findOne({ _id: DOC_ID });
  const stored = normalizeForwardTo(doc?.globalForwardTo ?? "");
  return stored || normalizeForwardTo(ENV_DEFAULT);
}

export async function setGlobalForwardTo(value) {
  const next = normalizeForwardTo(value);
  const coll = await appConfigsCollection();
  await coll.updateOne(
    { _id: DOC_ID },
    { $set: { globalForwardTo: next, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
  return next;
}
