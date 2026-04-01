import { auth } from "@/auth";
import { deviceCallsCollection, serializeDoc } from "@/lib/mongo-collections";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export async function GET(request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const deviceId = routeParams?.id;
  if (!deviceId) {
    return Response.json({ error: "device id is required" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  let limit = parseInt(searchParams.get("limit") ?? String(DEFAULT_LIMIT), 10);
  if (!Number.isFinite(limit) || limit < 1) limit = DEFAULT_LIMIT;
  limit = Math.min(limit, MAX_LIMIT);

  const coll = await deviceCallsCollection();
  const docs = await coll
    .find({ deviceId })
    .sort({ startedAt: -1 })
    .limit(limit)
    .toArray();
  const calls = docs.map((d) => serializeDoc(d));
  return Response.json({ calls });
}
