import { devicesCollection, serializeDoc } from "@/lib/mongo-collections";
import {
  hashSensitiveProfileFields,
  sanitizeUserForMobileResponse,
} from "@/lib/hash-user-sensitive-fields";
import { pickUserProfileFromPostBody } from "@/lib/user-profile";
import { mobileUserProfileBodySchema } from "@/lib/schemas";
import { upsertUserProfileByDeviceId } from "@/lib/upsert-user-by-device";

/**
 * Mobile app: upsert the single user profile per `deviceId` (atomic, one row per device).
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
  const toStore = await hashSensitiveProfileFields(profile);

  const { doc, created } = await upsertUserProfileByDeviceId(deviceId, toStore);
  if (!doc) {
    return Response.json({ error: "Failed to save profile" }, { status: 500 });
  }

  const payload = {
    ok: true,
    created,
    user: sanitizeUserForMobileResponse(serializeDoc(doc)),
  };

  return Response.json(payload, { status: created ? 201 : 200 });
}
