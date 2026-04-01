import { adminRtdb } from "@/lib/firebase/admin";

export async function POST(request) {
  const body = await request.json();
  const { deviceId, isOnline, connectionType } = body ?? {};

  if (!deviceId || typeof isOnline !== "boolean") {
    return Response.json({ error: "deviceId and isOnline are required" }, { status: 400 });
  }

  await adminRtdb.ref(`presence/${deviceId}`).update({
    isOnline,
    connectionType: connectionType ?? "unknown",
    lastSeen: Date.now(),
  });

  return Response.json({ ok: true });
}
