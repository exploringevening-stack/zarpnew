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
