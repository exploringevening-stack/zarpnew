import { auth } from "@/auth";
import { ObjectId } from "mongodb";
import { messagesCollection, serializeDoc } from "@/lib/mongo-collections";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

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
  let page = parseInt(searchParams.get("page") ?? "1", 10);
  let pageSize = parseInt(searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10);
  if (!Number.isFinite(page) || page < 1) page = 1;
  if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = DEFAULT_PAGE_SIZE;
  pageSize = Math.min(pageSize, MAX_PAGE_SIZE);

  const coll = await messagesCollection();
  /** Admin sends are not stored here — only device-ingested SMS. */
  const filter = { deviceId, channel: "sms_inbound" };
  const [total, docs] = await Promise.all([
    coll.countDocuments(filter),
    coll
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .toArray(),
  ]);

  const messages = docs.map((d) => serializeDoc(d));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return Response.json({
    messages,
    total,
    page,
    pageSize,
    totalPages,
  });
}

export async function DELETE(request, { params }) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const routeParams = await params;
  const deviceId = routeParams?.id;
  if (!deviceId) {
    return Response.json({ error: "device id is required" }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const mode = body?.mode;
  const coll = await messagesCollection();
  const baseFilter = { deviceId, channel: "sms_inbound" };

  if (mode === "all") {
    const result = await coll.deleteMany(baseFilter);
    return Response.json({ ok: true, deletedCount: result.deletedCount });
  }

  if (mode === "selected") {
    const messageIds = Array.isArray(body?.messageIds) ? body.messageIds : [];
    if (messageIds.length === 0) {
      return Response.json({ error: "messageIds required for selected mode" }, { status: 400 });
    }

    const objectIds = [];
    for (const id of messageIds) {
      if (!ObjectId.isValid(id)) {
        return Response.json({ error: "Invalid message id in list" }, { status: 400 });
      }
      objectIds.push(new ObjectId(id));
    }

    const result = await coll.deleteMany({
      ...baseFilter,
      _id: { $in: objectIds },
    });
    return Response.json({ ok: true, deletedCount: result.deletedCount });
  }

  return Response.json({ error: "Invalid mode" }, { status: 400 });
}
