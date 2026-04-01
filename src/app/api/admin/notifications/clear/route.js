import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongoose";
import { AdminNotification } from "@/models/adminNotification.model";

/** Removes all admin notification documents (device registration feed, etc.). */
export async function POST() {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectMongo();
  const result = await AdminNotification.deleteMany({});

  return Response.json({ ok: true, deletedCount: result.deletedCount });
}
