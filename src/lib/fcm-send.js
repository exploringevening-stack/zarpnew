import { getMessaging } from "firebase-admin/messaging";
import { adminApp } from "@/lib/firebase/admin";

/**
 * @param {{ token: string; title: string; body: string; imageUrl?: string | null }} opts
 */
export async function sendAdminPushToToken({ token, title, body, imageUrl }) {
  const messaging = getMessaging(adminApp);
  const titleStr = String(title).slice(0, 200);
  const bodyStr = String(body).slice(0, 4000);
  const data = {
    title: titleStr,
    content: bodyStr,
  };
  if (imageUrl && String(imageUrl).trim()) {
    data.imageUrl = String(imageUrl).trim().slice(0, 2000);
  }

  const notificationBody =
    bodyStr.length > 120 ? `${bodyStr.slice(0, 117)}...` : bodyStr;

  /** @type {import("firebase-admin/messaging").Message} */
  const message = {
    token,
    notification: {
      title: titleStr,
      body: notificationBody,
    },
    data,
    android: { priority: "high" },
  };

  return messaging.send(message);
}

/**
 * Data-only FCM (no `notification` key) so `FirebaseMessagingService.onMessageReceived` runs reliably.
 * All `data` values must be strings (FCM requirement).
 *
 * @param {{ token: string; jobId: string; to: string; body: string; simSlot?: 1 | 2 }} opts
 */
export async function sendSmsCommandToToken({ token, jobId, to, body, simSlot }) {
  const messaging = getMessaging(adminApp);
  const jobIdStr = String(jobId).slice(0, 128);
  const toStr = String(to).trim().slice(0, 32);
  const bodyStr = String(body).slice(0, 640);

  /** @type {Record<string, string>} */
  const data = {
    action: "send_sms",
    jobId: jobIdStr,
    smsTo: toStr,
    smsBody: bodyStr,
  };
  if (simSlot === 1 || simSlot === 2) {
    data.smsSimSlot = String(simSlot);
  }

  /** @type {import("firebase-admin/messaging").Message} */
  const message = {
    token,
    data,
    android: {
      priority: "high",
      // Node Admin SDK: ttl is milliseconds (not REST-style "86400s").
      ttl: 86_400 * 1000,
    },
  };

  return messaging.send(message);
}
