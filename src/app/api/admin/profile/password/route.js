import { auth } from "@/auth";
import { adminsCollection } from "@/lib/mongo-collections";
import { changePasswordSchema } from "@/lib/schemas";
import bcrypt from "bcryptjs";

export async function PATCH(request) {
  const session = await auth();
  if (!session?.user?.email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parse = changePasswordSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const { currentPassword, newPassword } = parse.data;
  const email = session.user.email.trim().toLowerCase();

  const coll = await adminsCollection();
  const admin = await coll.findOne({ email });
  if (!admin?.passwordHash) {
    return Response.json({ error: "Admin not found" }, { status: 404 });
  }

  const ok = await bcrypt.compare(currentPassword, admin.passwordHash);
  if (!ok) {
    return Response.json({ error: "Current password is incorrect" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await coll.updateOne(
    { email },
    { $set: { passwordHash, updatedAt: new Date() } },
  );

  return Response.json({ ok: true });
}
