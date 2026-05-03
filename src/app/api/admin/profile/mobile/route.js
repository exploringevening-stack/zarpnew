import { auth } from "@/auth";
import { adminsCollection } from "@/lib/mongo-collections";
import { adminMobileNumberSchema } from "@/lib/schemas";

function sanitizeMobileNumber(value) {
  const t = value.trim();
  return t.length > 0 ? t.slice(0, 32) : null;
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const email = session.user.email.trim().toLowerCase();
  const coll = await adminsCollection();
  const admin = await coll.findOne({ email }, { projection: { _id: 0, mobileNumber: 1 } });
  if (!admin) {
    return Response.json({ error: "Admin not found" }, { status: 404 });
  }

  return Response.json({ mobileNumber: typeof admin.mobileNumber === "string" ? admin.mobileNumber : "" });
}

export async function PATCH(request) {
  const session = await auth();
  if (!session?.user?.email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parse = adminMobileNumberSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const email = session.user.email.trim().toLowerCase();
  const coll = await adminsCollection();
  const update = await coll.updateOne(
    { email },
    { $set: { mobileNumber: sanitizeMobileNumber(parse.data.mobileNumber), updatedAt: new Date() } },
  );

  if (update.matchedCount === 0) {
    return Response.json({ error: "Admin not found" }, { status: 404 });
  }

  return Response.json({ ok: true });
}
