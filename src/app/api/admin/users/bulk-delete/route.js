import { ObjectId } from "mongodb";
import { auth } from "@/auth";
import { connectMongo } from "@/lib/mongoose";
import { bulkDeleteUsersSchema } from "@/lib/schemas";
import { User } from "@/models/user.model";

export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parse = bulkDeleteUsersSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const oids = [];
  for (const id of parse.data.userIds) {
    if (ObjectId.isValid(id)) oids.push(new ObjectId(id));
  }
  if (oids.length !== parse.data.userIds.length) {
    return Response.json({ error: "Invalid user id in list" }, { status: 400 });
  }

  await connectMongo();
  const result = await User.deleteMany({ _id: { $in: oids } });

  return Response.json({ ok: true, deletedCount: result.deletedCount });
}
