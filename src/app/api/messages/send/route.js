import { randomUUID } from "crypto";
import { auth } from "@/auth";
import { sendAdminPushToToken } from "@/lib/fcm-send";
import { devicesCollection, messagesCollection, serializeDoc } from "@/lib/mongo-collections";
import { pushAdminMessageEvent } from "@/lib/rtdb-admin-events";
import { sendMessageSchema } from "@/lib/schemas";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const coll = await messagesCollection();
  const docs = await coll
    .find({ channel: "sms_inbound" })
    .sort({ createdAt: -1 })
    .limit(100)
    .toArray();
  const messages = docs.map((d) => serializeDoc(d));
  return Response.json({ messages });
}

/** Delivers push / dashboard events only — does not persist to `messages` (SMS ingest only). */
export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = await request.json();
  const parse = sendMessageSchema.safeParse(payload);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { deviceIds, title, content, imageUrl } = parse.data;
  const createdBy = session.user?.email ?? parse.data.createdBy;
  const ts = Date.now();
  const messageIds = deviceIds.map(() => randomUUID());
  const eventId = randomUUID();

  await pushAdminMessageEvent({
    eventId,
    messageIds,
    deviceIds,
    title,
    content,
    createdBy,
    imageUrl: imageUrl ?? null,
    ts,
  });

  const devicesColl = await devicesCollection();
  const deviceDocs = await devicesColl
    .find({ _id: { $in: deviceIds } })
    .project({ fcmToken: 1 })
    .toArray();
  const fcmByDevice = new Map(deviceDocs.map((d) => [String(d._id), d.fcmToken]));

  const fcmResults = [];
  let fcmSent = 0;
  let fcmFailed = 0;

  for (const deviceId of deviceIds) {
    const token = fcmByDevice.get(deviceId);
    const trimmed = typeof token === "string" ? token.trim() : "";
    if (!trimmed) {
      fcmFailed += 1;
      fcmResults.push({ deviceId, ok: false, error: "no_fcm_token" });
      continue;
    }
    try {
      await sendAdminPushToToken({
        token: trimmed,
        title,
        body: content,
        imageUrl: imageUrl ?? null,
      });
      fcmSent += 1;
      fcmResults.push({ deviceId, ok: true });
    } catch (err) {
      fcmFailed += 1;
      const code = err?.code ?? err?.errorInfo?.code;
      const msg = err?.message ?? String(err);
      fcmResults.push({ deviceId, ok: false, error: code ? `${code}: ${msg}` : msg });
    }
  }

  return Response.json({
    ok: true,
    messageId: messageIds.length === 1 ? messageIds[0] : undefined,
    messageIds,
    count: messageIds.length,
    fcm: {
      sent: fcmSent,
      failed: fcmFailed,
      results: fcmResults,
    },
  });
}
