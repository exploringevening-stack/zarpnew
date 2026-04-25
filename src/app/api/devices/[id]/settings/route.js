import { auth } from "@/auth";
import { devicesCollection } from "@/lib/mongo-collections";
import { deviceSettingsSchema } from "@/lib/schemas";
import { getGlobalForwardTo } from "@/lib/forwarding-config";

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
  await coll.updateOne(
    { _id: deviceId },
    {
      $set: {
        settings: parse.data,
        updatedAt: new Date(),
      },
    },
  );

  const globalForwardTo = await getGlobalForwardTo();
  return Response.json({ ok: true, settings: parse.data, globalForwardTo });
}
