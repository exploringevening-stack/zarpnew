import { adminRtdb } from "@/lib/firebase/admin";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { deviceId, connectionType } = body ?? {};
  const id = String(deviceId ?? "").trim();

  if (!id || id === "unknown-device") {
    return Response.json({ error: "Invalid deviceId" }, { status: 400 });
  }
  if (id.length > 128 || /[.#$\[\]\/]/.test(id)) {
    return Response.json({ error: "Invalid deviceId" }, { status: 400 });
  }

  const now = Date.now();
  await adminRtdb.ref(`presence/${id}`).update({
    connectionType: connectionType ?? "unknown",
    lastSeen: now,
    // Legacy presence cleanup (old clients wrote isOnline via RTDB onDisconnect).
    isOnline: null,
  });

  return Response.json({ ok: true, lastSeen: now });
}
