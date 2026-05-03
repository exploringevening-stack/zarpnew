import { devicesCollection, messagesCollection } from "@/lib/mongo-collections";
import { pushDeviceSmsIngestSignal, pushAllMessagesSignal } from "@/lib/rtdb-admin-events";
import { smsIngestSchema } from "@/lib/schemas";

/** Auth to be added before production. */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = smsIngestSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { deviceId: rawId, content, fromAddress, receivedAt } = parse.data;
  const deviceId = String(rawId).trim();
  if (!deviceId || deviceId === "unknown-device") {
    return Response.json({ error: "Invalid deviceId" }, { status: 400 });
  }

  const devicesColl = await devicesCollection();
  const deviceExists = await devicesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!deviceExists) {
    return Response.json({ error: "Device not registered" }, { status: 404 });
  }

  const from = (fromAddress && String(fromAddress).trim()) || "unknown";
  const coll = await messagesCollection();
  const now = new Date();
  let clientReceivedAt = null;
  if (receivedAt) {
    const d = new Date(receivedAt);
    if (!Number.isNaN(d.getTime())) clientReceivedAt = d;
  }

  const doc = {
    deviceId,
    content: content.trim().slice(0, 4000),
    fromAddress: from,
    channel: "sms_inbound",
    status: "received",
    createdAt: now,
    ...(clientReceivedAt ? { clientReceivedAt } : {}),
  };

  const result = await coll.insertOne(doc);
  const messageId = result.insertedId.toString();
  try {
    await Promise.all([
      pushDeviceSmsIngestSignal({ deviceId, messageId }),
      pushAllMessagesSignal({ deviceId, messageId, content: doc.content, fromAddress: doc.fromAddress, createdAt: doc.createdAt }),
    ]);
  } catch {
    /* SMS stored; live UI refresh is best-effort */
  }
  return Response.json({
    ok: true,
    messageId,
  });
}
