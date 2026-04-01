import { auth } from "@/auth";
import { v2 as cloudinary } from "cloudinary";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cloudUrl = process.env.CLOUDINARY_URL;
  if (!cloudUrl) {
    return Response.json({ error: "CLOUDINARY_URL is not configured" }, { status: 503 });
  }

  cloudinary.config({ cloudinary_url: cloudUrl });

  const formData = await request.formData();
  const file = formData.get("file");
  if (!file || typeof file === "string") {
    return Response.json({ error: "file is required" }, { status: 400 });
  }

  if (!ALLOWED.has(file.type)) {
    return Response.json({ error: "Unsupported image type" }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.length > MAX_BYTES) {
    return Response.json({ error: "File too large (max 5MB)" }, { status: 400 });
  }

  const dataUri = `data:${file.type};base64,${buf.toString("base64")}`;
  const result = await cloudinary.uploader.upload(dataUri, {
    folder: "admin-panel/notifications",
    resource_type: "image",
  });

  return Response.json({ url: result.secure_url });
}
