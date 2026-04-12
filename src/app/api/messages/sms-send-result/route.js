import { devicesCollection, smsSendJobsCollection } from "@/lib/mongo-collections";
import { deviceSmsSendResultSchema } from "@/lib/schemas";

/** Device callback after attempting `send_sms` FCM command (no auth; validate device + job like ingest). */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = deviceSmsSendResultSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { jobId, deviceId, ok, error } = parse.data;
  const errStr = typeof error === "string" && error.trim() ? error.trim().slice(0, 500) : null;

  const devicesColl = await devicesCollection();
  const deviceExists = await devicesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!deviceExists) {
    return Response.json({ error: "Device not registered" }, { status: 404 });
  }

  const jobsColl = await smsSendJobsCollection();
  const job = await jobsColl.findOne({ jobId, deviceId });
  if (!job) {
    return Response.json({ error: "Unknown job" }, { status: 404 });
  }

  const completedAt = new Date();
  const status = ok ? "completed" : "failed";
  await jobsColl.updateOne(
    { jobId, deviceId },
    {
      $set: {
        status,
        deviceError: errStr,
        completedAt,
        updatedAt: completedAt,
      },
    },
  );

  return Response.json({ ok: true });
}
