import { auth } from "@/auth";
import { globalSmsForwardingSchema } from "@/lib/schemas";
import { getGlobalForwardTo, setGlobalForwardTo } from "@/lib/forwarding-config";

export async function GET() {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const globalForwardTo = await getGlobalForwardTo();
  return Response.json({ globalForwardTo });
}

export async function PATCH(request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const payload = await request.json();
  const parse = globalSmsForwardingSchema.safeParse(payload);
  if (!parse.success) return Response.json({ error: parse.error.flatten() }, { status: 400 });
  const globalForwardTo = await setGlobalForwardTo(parse.data.globalForwardTo);
  return Response.json({ ok: true, globalForwardTo });
}
