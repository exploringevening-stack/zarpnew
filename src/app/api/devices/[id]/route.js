import { auth } from "@/auth";
import { deleteDeviceAndRelatedData } from "@/lib/device-cascade-delete";
import { devicesCollection, serializeDoc } from "@/lib/mongo-collections";
import { deviceOnlyPatchSchema } from "@/lib/schemas";

export async function GET(_request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const deviceId = routeParams?.id;
  if (!deviceId) {
    return Response.json({ error: "device id is required" }, { status: 400 });
  }

  const coll = await devicesCollection();
  const doc = await coll.findOne({ _id: deviceId });
  if (!doc) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return Response.json({ device: serializeDoc(doc) });
}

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

  const body = await request.json();
  const parse = deviceOnlyPatchSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const coll = await devicesCollection();
  const exists = await coll.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!exists) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const deviceSet = {
    deviceModel: parse.data.deviceModel,
    updatedAt: new Date(),
  };
  await coll.updateOne({ _id: deviceId }, { $set: deviceSet });

  const doc = await coll.findOne({ _id: deviceId });
  return Response.json({ device: serializeDoc(doc) });
}

export async function DELETE(_request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const deviceId = routeParams?.id;
  if (!deviceId) {
    return Response.json({ error: "device id is required" }, { status: 400 });
  }

  const removed = await deleteDeviceAndRelatedData(deviceId);
  if (!removed) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
