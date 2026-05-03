import { randomUUID } from "crypto";
import { adminRtdb } from "@/lib/firebase/admin";

/**
 * Live signal only: overwrites `messages/latest` (no append-only log in RTDB).
 * Dashboard listens for updates; Mongo is not used here.
 */
export async function pushAdminMessageEvent(payload) {
  const eventId = payload.eventId ?? randomUUID();
  await adminRtdb.ref("adminEvents/messages/latest").set({
    ...payload,
    eventId,
    ts: payload.ts ?? Date.now(),
  });
}

/** Per-device slot: SMS ingest → admin UI refetches messages (overwrite, not a log). */
export async function pushDeviceSmsIngestSignal({ deviceId, messageId }) {
  const eventId = randomUUID();
  await adminRtdb.ref(`adminEvents/deviceInbox/${deviceId}/latest`).set({
    eventId,
    deviceId,
    messageId,
    ts: Date.now(),
  });
}

/** Global messages event: new message ingested → all messages page updates. */
export async function pushAllMessagesSignal({ deviceId, messageId, content, fromAddress, createdAt }) {
  const eventId = randomUUID();
  await adminRtdb.ref("adminEvents/allMessages").push({
    eventId,
    deviceId,
    messageId,
    content: content.slice(0, 200), // truncated for RTDB
    fromAddress,
    createdAt,
    ts: Date.now(),
  });
}

export async function pushAdminFormEvent(payload) {
  await adminRtdb.ref("adminEvents/forms").push({
    ...payload,
    ts: payload.ts ?? Date.now(),
  });
}

export async function pushAdminRegistrationEvent(payload) {
  await adminRtdb.ref("adminEvents/registrations").push({
    ...payload,
    ts: payload.ts ?? Date.now(),
  });
}
