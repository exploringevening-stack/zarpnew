import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongoose";
import { AdminNotification } from "@/models/adminNotification.model";

export async function DELETE(_request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const rawId = routeParams?.id;
  if (!rawId || typeof rawId !== "string" || !ObjectId.isValid(rawId)) {
    return Response.json({ error: "Invalid notification id" }, { status: 400 });
  }

  await connectMongo();
  const result = await AdminNotification.deleteOne({ _id: new ObjectId(rawId) });
  if (result.deletedCount !== 1) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
