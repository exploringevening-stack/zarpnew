import { adminRtdb } from "@/lib/firebase/admin";

export async function GET() {
  const snap = await adminRtdb.ref("presence").get();
  const data = snap.val() ?? {};
  return Response.json({ presence: data });
}
