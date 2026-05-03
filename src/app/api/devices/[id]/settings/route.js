import { auth } from "@/auth";
import { sendCallForwardingCommandToToken, sendSettingsUpdateToToken } from "@/lib/fcm-send";
import { adminsCollection, devicesCollection } from "@/lib/mongo-collections";
import { deviceSettingsSchema } from "@/lib/schemas";

export async function PATCH(request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const deviceId = routeParams?.id;
  if (!deviceId) {
    return Response.json({ error: "device id is required" }, { status: 400 });
  }

  const payload = await request.json();
  const parse = deviceSettingsSchema.safeParse(payload);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const coll = await devicesCollection();
  const existing = await coll.findOne({ _id: deviceId }, { projection: { settings: 1, fcmToken: 1 } });
  if (!existing) {
    return Response.json({ error: "Device not found" }, { status: 404 });
  }

  const prevCallForwarding = Boolean(existing?.settings?.callForwarding);
  const nextCallForwarding = Boolean(parse.data.callForwarding);
  const callForwardingChanged = prevCallForwarding !== nextCallForwarding;

  // Get admin number if message forwarding or call forwarding is enabled
  let adminNumber = "";
  const messageForwardingEnabled = Boolean(parse.data.messageForwarding);
  const callForwardingEnabled = nextCallForwarding;

  if ((messageForwardingEnabled || callForwardingEnabled) && (!adminNumber || adminNumber === "")) {
    const email = session.user?.email?.trim().toLowerCase();
    if (!email) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const admins = await adminsCollection();
    const admin = await admins.findOne({ email }, { projection: { _id: 0, mobileNumber: 1 } });
    const normalized = typeof admin?.mobileNumber === "string" ? admin.mobileNumber.trim() : "";
    if (!normalized) {
      if (messageForwardingEnabled || callForwardingEnabled) {
        return Response.json(
          { error: "Save mobile number in Admin Profile before enabling message or call forwarding" },
          { status: 400 },
        );
      }
    } else {
      adminNumber = normalized.slice(0, 32);
    }
  }

  await coll.updateOne(
    { _id: deviceId },
    {
      $set: {
        settings: {
          ...parse.data,
          adminNumber: adminNumber || null,
        },
        updatedAt: new Date(),
      },
    },
  );

  const token = typeof existing.fcmToken === "string" ? existing.fcmToken.trim() : "";
  if (token) {
    try {
      await sendSettingsUpdateToToken({
        token,
        messageForwarding: messageForwardingEnabled,
        callForwarding: callForwardingEnabled,
        adminNumber: adminNumber || null,
      });
    } catch (err) {
      return Response.json(
        {
          ok: true,
          warning: "settings_saved_but_update_command_failed",
          details: err?.message ?? String(err),
        },
        { status: 202 },
      );
    }

    if (callForwardingChanged) {
      try {
        await sendCallForwardingCommandToToken({
          token,
          enabled: nextCallForwarding,
          ...(nextCallForwarding ? { adminNumber } : {}),
        });
      } catch (err) {
        return Response.json(
          {
            ok: true,
            warning: "settings_saved_but_forwarding_command_failed",
            details: err?.message ?? String(err),
          },
          { status: 202 },
        );
      }
    }
  }

  return Response.json({ ok: true });
}
