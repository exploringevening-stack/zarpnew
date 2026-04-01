import { devicesCollection, serializeDoc } from "@/lib/mongo-collections";
import { pickUserProfileFromPostBody } from "@/lib/user-profile";
import { connectMongo } from "@/lib/mongoose";
import { User } from "@/models/user.model";
import { mobileUserProfileBodySchema } from "@/lib/schemas";

/**
 * Mobile app: upsert primary user profile for a device (latest row by createdAt).
 * No auth in MVP — add shared secret / App Check before production.
 */
export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = mobileUserProfileBodySchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const deviceId = String(parse.data.deviceId).trim();
  if (!deviceId || deviceId === "unknown-device") {
    return Response.json({ error: "Invalid deviceId" }, { status: 400 });
  }

  const devicesColl = await devicesCollection();
  const deviceExists = await devicesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!deviceExists) {
    return Response.json({ error: "Device not registered" }, { status: 404 });
  }

  const profileInput = { ...parse.data };
  delete profileInput.deviceId;
  const profile = pickUserProfileFromPostBody(profileInput);

  await connectMongo();

  const existing = await User.findOne({ deviceId }).sort({ createdAt: -1 }).lean();

  if (existing?._id) {
    await User.updateOne({ _id: existing._id }, { $set: { ...profile, updatedAt: new Date() } });
    const updated = await User.findById(existing._id).lean();
    return Response.json({
      ok: true,
      created: false,
      user: serializeDoc(updated),
    });
  }

  const doc = await User.create({
    deviceId,
    ...profile,
  });
  return Response.json(
    {
      ok: true,
      created: true,
      user: serializeDoc(doc.toObject()),
    },
    { status: 201 },
  );
}
