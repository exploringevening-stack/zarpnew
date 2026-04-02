import { auth } from "@/auth";
import { adminRtdb } from "@/lib/firebase/admin";
import { hashSensitiveProfileFields } from "@/lib/hash-user-sensitive-fields";
import { pickUserProfileFromPostBody } from "@/lib/user-profile";
import { createUserBodySchema } from "@/lib/schemas";
import { devicesCollection, serializeDoc, usersCollection } from "@/lib/mongo-collections";
import { upsertUserProfileByDeviceId } from "@/lib/upsert-user-by-device";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

async function loadPresenceMap() {
  const snap = await adminRtdb.ref("presence").get();
  return snap.val() ?? {};
}

function countOnlineFromPresenceMap(val) {
  let n = 0;
  for (const key of Object.keys(val ?? {})) {
    if (val[key]?.isOnline) n += 1;
  }
  return n;
}

export async function GET(request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let page = parseInt(searchParams.get("page") ?? "1", 10);
    let pageSize = parseInt(searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10);
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = DEFAULT_PAGE_SIZE;
    pageSize = Math.min(pageSize, MAX_PAGE_SIZE);

    const usersColl = await usersCollection();
    const devicesColl = await devicesCollection();

    const [totalUsers, totalDevices, userDocs, presenceVal, duplicateDeviceAgg] = await Promise.all([
      usersColl.countDocuments({}),
      devicesColl.countDocuments({}),
      usersColl
        .find({})
        .sort({ updatedAt: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .toArray(),
      loadPresenceMap(),
      usersColl
        .aggregate([
          { $group: { _id: "$deviceId", c: { $sum: 1 } } },
          { $match: { c: { $gt: 1 } } },
          { $count: "n" },
        ])
        .toArray(),
    ]);
    const duplicateDeviceGroups = duplicateDeviceAgg[0]?.n ?? 0;
    const onlineUsers = countOnlineFromPresenceMap(presenceVal);
    const offlineUsers = Math.max(0, totalDevices - onlineUsers);

    const deviceIds = [...new Set(userDocs.map((u) => String(u.deviceId)).filter(Boolean))];
    const deviceDocs =
      deviceIds.length > 0
        ? await devicesColl.find({ _id: { $in: deviceIds } }).toArray()
        : [];
    const deviceById = new Map(deviceDocs.map((d) => [String(d._id), d]));

    const users = userDocs.map((u) => {
      const serialized = serializeDoc(u);
      const dev = deviceById.get(String(u.deviceId));
      const deviceModel = dev?.deviceModel ?? null;
      const isOnline = Boolean(presenceVal[String(u.deviceId)]?.isOnline);
      return {
        ...serialized,
        deviceId: String(u.deviceId),
        deviceModel,
        isOnline,
      };
    });

    const totalPages = Math.max(1, Math.ceil(totalUsers / pageSize));

    return Response.json({
      users,
      totalUsers,
      totalDevices,
      onlineUsers,
      offlineUsers,
      page,
      pageSize,
      totalPages,
      duplicateDeviceGroups,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load users";
    console.error("[GET /api/admin/users]", err);
    return Response.json({ error: message }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parse = createUserBodySchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const deviceId = String(parse.data.deviceId).trim();
  const devicesColl = await devicesCollection();
  const deviceExists = await devicesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!deviceExists) {
    return Response.json({ error: "Device not found for deviceId" }, { status: 400 });
  }

  const profileInput = { ...parse.data };
  delete profileInput.deviceId;
  const profile = pickUserProfileFromPostBody(profileInput);
  const toStore = await hashSensitiveProfileFields(profile);

  const { doc, created } = await upsertUserProfileByDeviceId(deviceId, toStore);
  if (!doc) {
    return Response.json({ error: "Failed to save user" }, { status: 500 });
  }

  return Response.json(
    { user: serializeDoc(doc), created },
    { status: created ? 201 : 200 },
  );
}
