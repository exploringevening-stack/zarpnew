import { auth } from "@/auth";
import { deleteDeviceAndRelatedData } from "@/lib/device-cascade-delete";
import { bulkDeleteDevicesSchema } from "@/lib/schemas";

export async function POST(request) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parse = bulkDeleteDevicesSchema.safeParse(body);
  if (!parse.success) {
    return Response.json({ error: parse.error.flatten() }, { status: 400 });
  }

  const ids = [...new Set(parse.data.deviceIds)];
  let deleted = 0;
  for (const deviceId of ids) {
    if (await deleteDeviceAndRelatedData(deviceId)) {
      deleted += 1;
    }
  }

  return Response.json({ ok: true, deleted });
}
