import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, reply } from "@/lib/fan/admin-http";
import { createRoomItem, listRoomItems } from "@/lib/fan/admin-queries";
import { createItemSchema } from "@/lib/fan/admin-schema";
import type { AdminRoomItemList } from "@/lib/fan/admin-view";
import { invalidBody } from "@/lib/members/admin-errors";

/** GET /api/admin/fan/room-items -> { items, options }: every room item (drafts too) and the licensed .glb models. */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const list = await withUser(check.user.id, (db) => listRoomItems(db));
  return Response.json(list satisfies AdminRoomItemList);
}

/**
 * POST /api/admin/fan/room-items (JSON: slug, name, ruleKind, ruleCount, optional modelId, status) -> 201.
 * 400 when the model is gone, not a .glb or unlicensed; 409 when the slug is taken.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createItemSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      createRoomItem(db, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result, 201);
  });
}
