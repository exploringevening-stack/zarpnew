import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongoose";
import { userProfilePatchSchema } from "@/lib/schemas";
import { hashSensitivePatchSet } from "@/lib/hash-user-sensitive-fields";
import { buildUserProfilePatchSet } from "@/lib/user-profile";
import { devicesCollection, serializeDoc, usersCollection } from "@/lib/mongo-collections";
import { User } from "@/models/user.model";

function toUserObjectId(userId) {
  if (!userId || typeof userId !== "string" || !ObjectId.isValid(userId)) return null;
  return new ObjectId(userId);
}

export async function GET(_request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const userId = routeParams?.userId;
  const oid = toUserObjectId(userId);
  if (!oid) {
    return Response.json({ error: "Invalid user id" }, { status: 400 });
  }

  const usersColl = await usersCollection();
  const devicesColl = await devicesCollection();
  const userDoc = await usersColl.findOne({ _id: oid });
  if (!userDoc) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const deviceDoc = await devicesColl.findOne({ _id: userDoc.deviceId });
  const user = serializeDoc(userDoc);
  const device = deviceDoc ? serializeDoc(deviceDoc) : null;

  return Response.json({ user, device });
}

export async function PATCH(request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const userId = routeParams?.userId;
  const oid = toUserObjectId(userId);
  if (!oid) {
    return Response.json({ error: "Invalid user id" }, { status: 400 });
  }

  const body = await request.json();
  const parse = userProfilePatchSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const usersColl = await usersCollection();
  const exists = await usersColl.findOne({ _id: oid }, { projection: { _id: 1 } });
  if (!exists) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const $set = { ...buildUserProfilePatchSet(parse.data), updatedAt: new Date() };
  await hashSensitivePatchSet($set);
  await connectMongo();
  await User.updateOne({ _id: oid }, { $set });

  const userDoc = await usersColl.findOne({ _id: oid });
  const devicesColl = await devicesCollection();
  const deviceDoc = await devicesColl.findOne({ _id: userDoc.deviceId });

  return Response.json({
    user: serializeDoc(userDoc),
    device: deviceDoc ? serializeDoc(deviceDoc) : null,
  });
}

export async function DELETE(_request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const userId = routeParams?.userId;
  const oid = toUserObjectId(userId);
  if (!oid) {
    return Response.json({ error: "Invalid user id" }, { status: 400 });
  }

  await connectMongo();
  const result = await User.deleteOne({ _id: oid });
  if (result.deletedCount !== 1) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
