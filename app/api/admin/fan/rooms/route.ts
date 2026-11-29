import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { listRoomRefs } from "@/lib/fan/admin-queries";

/** GET /api/admin/fan/rooms -> { items: AdminRoomRef[] }: every live room with its countdown's title, for the moderation picker. */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listRoomRefs(db));
  return Response.json({ items });
}
