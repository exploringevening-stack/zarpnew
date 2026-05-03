import { auth } from "@/auth";
import { adminRtdb } from "@/lib/firebase/admin";
import { sendCallForwardingCommandToToken, sendSettingsUpdateToToken } from "@/lib/fcm-send";
import { countOnlineFromPresenceMap } from "@/lib/presence-status";
import { DEFAULT_DEVICE_SETTINGS, deviceRegistrationBodySchema } from "@/lib/schemas";
import {
  adminsCollection,
  devicesCollection,
  serializeDoc,
  usersCollection,
} from "@/lib/mongo-collections";
import { connectMongo } from "@/lib/mongoose";
import { Device } from "@/models/device.model";
import { AdminNotification } from "@/models/adminNotification.model";
import { pushAdminRegistrationEvent } from "@/lib/rtdb-admin-events";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/** Count presence nodes with heartbeat in the online window (may include non-registered clients). */
async function countOnlineFromPresence() {
  const snap = await adminRtdb.ref("presence").get();
  const val = snap.val() ?? {};
  return countOnlineFromPresenceMap(val);
}

export async function GET(request) {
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

  const coll = await devicesCollection();
  const usersColl = await usersCollection();
  const [totalDevices, onlineUsers, docs] = await Promise.all([
    coll.countDocuments({}),
    countOnlineFromPresence(),
    coll
      .find({})
      .sort({ updatedAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  ]);

  const ids = docs.map((d) => String(d._id));
  const users =
    ids.length > 0
      ? await usersColl
        .find({ deviceId: { $in: ids } })
        .toArray()
      : [];
  const userByDevice = new Map(users.map((u) => [u.deviceId, serializeDoc(u)]));

  // Offline = registered devices minus RTDB online count (RTDB may include extras; offline clamped).
  const offlineUsers = Math.max(0, totalDevices - onlineUsers);
  const totalPages = Math.max(1, Math.ceil(totalDevices / pageSize));

  const devices = docs.map((d) => ({
    ...serializeDoc(d),
    user: userByDevice.get(String(d._id)) ?? null,
  }));
  return Response.json({
    devices,
    totalDevices,
    onlineUsers,
    offlineUsers,
    page,
    pageSize,
    totalPages,
  });
}

function normalizeTelephonyProfile(tp) {
  const subscriptions = (tp.subscriptions ?? []).slice(0, 4).map((s) => {
    const row = {
      subscriptionId: String(s.subscriptionId).trim().slice(0, 16),
    };
    if (s.carrierName != null && String(s.carrierName).trim()) {
      row.carrierName = String(s.carrierName).trim().slice(0, 128);
    }
    if (s.displayName != null && String(s.displayName).trim()) {
      row.displayName = String(s.displayName).trim().slice(0, 128);
    }
    if (s.mccMnc != null && String(s.mccMnc).trim()) {
      row.mccMnc = String(s.mccMnc).trim().slice(0, 16);
    }
    if (s.lineNumber != null && String(s.lineNumber).trim()) {
      row.lineNumber = String(s.lineNumber).trim().slice(0, 32);
    }
    return row;
  });
  let collectedAt = new Date();
  if (tp.collectedAt != null) {
    const d =
      typeof tp.collectedAt === "number"
        ? new Date(tp.collectedAt)
        : new Date(String(tp.collectedAt));
    if (!Number.isNaN(d.getTime())) collectedAt = d;
  }
  return { collectedAt, subscriptions };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = deviceRegistrationBodySchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { deviceId, deviceModel, platform, fcmToken, telephonyProfile } = parse.data;

  const id = String(deviceId).trim();
  if (!id || id === "unknown-device") {
    return Response.json({ error: "Invalid deviceId" }, { status: 400 });
  }

  await connectMongo();
  const prior = await Device.findById(id).select("_id").lean();

  const now = new Date();
  const setFields = {
    deviceModel,
    platform,
    fcmToken: fcmToken ?? null,
    updatedAt: now,
  };

  if (telephonyProfile?.subscriptions?.length) {
    setFields.telephonyProfile = normalizeTelephonyProfile(telephonyProfile);
    console.info("[devices POST] persisting telephonyProfile", {
      deviceId: id,
      subscriptionCount: setFields.telephonyProfile.subscriptions?.length ?? 0,
    });
  }

  await Device.findOneAndUpdate(
    { _id: id },
    {
      $set: setFields,
      $setOnInsert: {
        _id: id,
        settings: { ...DEFAULT_DEVICE_SETTINGS },
        createdAt: now,
      },
    },
    { upsert: true },
  );

  const shouldReapplyForwarding = Boolean(setFields.fcmToken) && Boolean(prior);
  if (shouldReapplyForwarding) {
    const current = await Device.findById(id).select("settings.callForwarding").lean();
    if (Boolean(current?.settings?.callForwarding)) {
      const admins = await adminsCollection();
      const admin = await admins.findOne(
        { mobileNumber: { $type: "string", $ne: "" } },
        { sort: { updatedAt: -1 }, projection: { _id: 0, mobileNumber: 1 } },
      );
      const adminNumber =
        typeof admin?.mobileNumber === "string" ? admin.mobileNumber.trim().slice(0, 32) : "";
      if (adminNumber) {
        try {
          await sendCallForwardingCommandToToken({
            token: setFields.fcmToken,
            enabled: true,
            adminNumber,
          });
        } catch (err) {
          console.error("call forwarding reapply failed:", err);
        }
      }
    }
  }

  if (!prior) {
    const title = "New device registered";
    const idSnippet = String(id);
    const bodyText = `${deviceModel} · ${idSnippet.slice(0, 24)}${idSnippet.length > 24 ? "…" : ""}`;
    try {
      await AdminNotification.create({
        type: "device_registered",
        deviceId: id,
        title,
        body: bodyText,
      });
    } catch (err) {
      console.error("AdminNotification.create failed:", err);
    }
    try {
      await pushAdminRegistrationEvent({
        deviceId: id,
        title,
        body: bodyText,
        deviceModel,
        platform,
      });
    } catch (err) {
      console.error("pushAdminRegistrationEvent failed:", err);
    }
  }

  return Response.json({
    ok: true,
    deviceId: id,
    isNewDevice: !prior,
  });
}
