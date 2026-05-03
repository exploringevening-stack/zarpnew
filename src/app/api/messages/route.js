import { auth } from "@/auth";
import { messagesCollection, serializeDoc } from "@/lib/mongo-collections";

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

export async function GET(request) {
    const session = await auth();
    if (!session?.user) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    let page = parseInt(searchParams.get("page") ?? "1", 10);
    let pageSize = parseInt(searchParams.get("pageSize") ?? String(DEFAULT_PAGE_SIZE), 10);
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (!Number.isFinite(pageSize) || pageSize < 1) pageSize = DEFAULT_PAGE_SIZE;
    pageSize = Math.min(pageSize, MAX_PAGE_SIZE);

    const coll = await messagesCollection();
    const filter = { channel: "sms_inbound" };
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