import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongoose";
import { AdminNotification } from "@/models/adminNotification.model";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectMongo();
  const docs = await AdminNotification.find({})
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();

  const notifications = docs.map((d) => ({
    id: String(d._id),
    type: d.type,
    deviceId: d.deviceId,
    title: d.title,
    body: d.body,
    readAt: d.readAt ?? null,
    createdAt: d.createdAt,
  }));

  return Response.json({ notifications });
}
