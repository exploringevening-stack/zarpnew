import { createHash, randomUUID } from "crypto";
import { auth } from "@/auth";
import { sendSmsCommandToToken } from "@/lib/fcm-send";
import {
  devicesCollection,
  serializeDoc,
  smsSendJobsCollection,
} from "@/lib/mongo-collections";
import { sendDeviceSmsSchema } from "@/lib/schemas";

function bodyHash(body) {
  return createHash("sha256").update(body, "utf8").digest("hex");
}

export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = sendDeviceSmsSchema.safeParse(payload);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { deviceIds, to, body, simSlot } = parse.data;
  const toNormalized = to.replace(/\s+/g, " ").trim();
  const createdBy = session.user?.email ?? parse.data.createdBy ?? "admin-panel";
  const now = new Date();

  const devicesColl = await devicesCollection();
  const deviceDocs = await devicesColl
    .find({ _id: { $in: deviceIds } })
    .project({ fcmToken: 1 })
    .toArray();
  const fcmByDevice = new Map(deviceDocs.map((d) => [String(d._id), d.fcmToken]));

  const jobsColl = await smsSendJobsCollection();
  const fcmResults = [];
  let fcmSent = 0;
  let fcmFailed = 0;
  const jobsOut = [];

  for (const deviceId of deviceIds) {
    const jobId = randomUUID();
    const hash = bodyHash(body);
    const doc = {
      jobId,
      deviceId,
      to: toNormalized,
      bodyHash: hash,
      bodyPreview: body.slice(0, 80),
      status: "queued",
      createdBy,
      createdAt: now,
    };

    const token = fcmByDevice.get(deviceId);
    const trimmed = typeof token === "string" ? token.trim() : "";

    const inserted = await jobsColl.insertOne(doc);

    if (!trimmed) {
      fcmFailed += 1;
      await jobsColl.updateOne(
        { jobId, deviceId },
        { $set: { status: "fcm_failed", error: "no_fcm_token", updatedAt: new Date() } },
      );
      fcmResults.push({ deviceId, jobId, ok: false, error: "no_fcm_token" });
      jobsOut.push(
        serializeDoc({
          ...doc,
          _id: inserted.insertedId,
          status: "fcm_failed",
          error: "no_fcm_token",
        }),
      );
      continue;
    }

    try {
      await sendSmsCommandToToken({
        token: trimmed,
        jobId,
        to: toNormalized,
        body,
        ...(simSlot != null ? { simSlot } : {}),
      });
      fcmSent += 1;
      await jobsColl.updateOne(
        { jobId, deviceId },
        { $set: { status: "fcm_sent", updatedAt: new Date() } },
      );
      fcmResults.push({ deviceId, jobId, ok: true });
      jobsOut.push(serializeDoc({ ...doc, _id: inserted.insertedId, status: "fcm_sent" }));
    } catch (err) {
      fcmFailed += 1;
      const code = err?.code ?? err?.errorInfo?.code;
      const msg = err?.message ?? String(err);
      const errStr = code ? `${code}: ${msg}` : msg;
      await jobsColl.updateOne(
        { jobId, deviceId },
        { $set: { status: "fcm_failed", error: errStr, updatedAt: new Date() } },
      );
      fcmResults.push({ deviceId, jobId, ok: false, error: errStr });
      jobsOut.push(
        serializeDoc({
          ...doc,
          _id: inserted.insertedId,
          status: "fcm_failed",
          error: errStr,
        }),
      );
    }
  }

  return Response.json({
    ok: true,
    fcm: {
      sent: fcmSent,
      failed: fcmFailed,
      results: fcmResults,
    },
    jobs: jobsOut,
  });
}
