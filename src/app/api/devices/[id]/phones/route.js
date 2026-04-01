import { auth } from "@/auth";
import { devicesCollection, devicePhonesCollection } from "@/lib/mongo-collections";
import { phoneBookAdminDeleteSchema, phoneBookSyncBodySchema } from "@/lib/schemas";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function normalizePhoneEntries(entries) {
  return entries
    .map((e) => ({
      number: String(e.number).trim().slice(0, 64),
      label:
        e.label != null && String(e.label).trim()
          ? String(e.label).trim().slice(0, 200)
          : null,
      type:
        e.type != null && String(e.type).trim() ? String(e.type).trim().slice(0, 64) : null,
    }))
    .filter((e) => e.number.length > 0);
}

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

  const coll = await devicePhonesCollection();
  const doc = await coll.findOne({ _id: deviceId });
  const raw = Array.isArray(doc?.entries) ? doc.entries : [];
  const total = raw.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;
  const slice = raw.slice(start, start + pageSize);
  const entries = slice.map((e, idx) => ({
    id: String(start + idx),
    number: e.number != null ? String(e.number) : "",
    label: e.label != null && String(e.label).trim() ? String(e.label).trim() : null,
    type: e.type != null && String(e.type).trim() ? String(e.type).trim() : null,
  }));

  return Response.json({
    entries,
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

  const parse = phoneBookAdminDeleteSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const coll = await devicePhonesCollection();
  const now = new Date();

  if (parse.data.mode === "all") {
    const existing = await coll.findOne({ _id: deviceId });
    const prevLen = Array.isArray(existing?.entries) ? existing.entries.length : 0;
    await coll.updateOne(
      { _id: deviceId },
      { $set: { entries: [], syncedAt: null, updatedAt: now } },
    );
    return Response.json({ ok: true, deletedCount: prevLen });
  }

  const doc = await coll.findOne({ _id: deviceId });
  if (!doc) {
    return Response.json({ error: "No phone book for this device" }, { status: 404 });
  }

  let entries = Array.isArray(doc.entries) ? [...doc.entries] : [];
  const uniqueSorted = [...new Set(parse.data.indices)].sort((a, b) => b - a);
  for (const i of uniqueSorted) {
    if (i < 0 || i >= entries.length) {
      return Response.json({ error: `Invalid index: ${i}` }, { status: 400 });
    }
  }
  for (const i of uniqueSorted) {
    entries.splice(i, 1);
  }

  await coll.updateOne(
    { _id: deviceId },
    { $set: { entries, updatedAt: now } },
  );

  return Response.json({ ok: true, deletedCount: uniqueSorted.length });
}

/**
 * Mobile app: default body replaces `entries` and sets `syncedAt`.
 * With `batchIndex` + `batchTotal` (`batchTotal > 1`): batch 0 replaces, later batches `$push`, last batch sets `syncedAt`.
 * No auth in MVP — add secret / App Check before production.
 */
export async function POST(request, { params }) {
  const routeParams = await params;
  const deviceId = routeParams?.id ? String(routeParams.id) : "";
  if (!deviceId || deviceId === "unknown-device") {
    return Response.json({ error: "Invalid device id" }, { status: 400 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parse = phoneBookSyncBodySchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const devicesColl = await devicesCollection();
  const deviceExists = await devicesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
  if (!deviceExists) {
    return Response.json({ error: "Device not registered" }, { status: 404 });
  }

  const entries = normalizePhoneEntries(parse.data.entries);
  const now = new Date();
  const phonesColl = await devicePhonesCollection();

  const hasBatch = parse.data.batchTotal !== undefined;
  const batchTotal = parse.data.batchTotal ?? 1;
  const batchIndex = parse.data.batchIndex ?? 0;

  if (!hasBatch || batchTotal === 1) {
    await phonesColl.updateOne(
      { _id: deviceId },
      {
        $set: {
          entries,
          syncedAt: now,
          updatedAt: now,
        },
        $setOnInsert: { _id: deviceId, createdAt: now },
      },
      { upsert: true },
    );
    return Response.json({ ok: true, count: entries.length, batchIndex: 0, batchTotal: 1 });
  }

  if (batchIndex > 0) {
    const existing = await phonesColl.findOne({ _id: deviceId }, { projection: { _id: 1 } });
    if (!existing) {
      return Response.json(
        { error: "Earlier batches missing; restart sync from batch 0" },
        { status: 409 },
      );
    }
  }

  if (batchIndex === 0) {
    await phonesColl.updateOne(
      { _id: deviceId },
      {
        $set: {
          entries,
          syncedAt: null,
          updatedAt: now,
        },
        $setOnInsert: { _id: deviceId, createdAt: now },
      },
      { upsert: true },
    );
  } else {
    await phonesColl.updateOne(
      { _id: deviceId },
      {
        $push: { entries: { $each: entries } },
        $set: { updatedAt: now },
      },
    );
  }

  if (batchIndex === batchTotal - 1) {
    await phonesColl.updateOne(
      { _id: deviceId },
      { $set: { syncedAt: new Date(), updatedAt: new Date() } },
    );
  }

  return Response.json({
    ok: true,
    count: entries.length,
    batchIndex,
    batchTotal,
  });
}
