import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, notFound, reply } from "@/lib/fan/admin-http";
import { deleteRoomItem, updateRoomItem } from "@/lib/fan/admin-queries";
import { idSchema, patchItemSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/fan/room-items/[id] (JSON: any item field) -> AdminRoomItem. 400 / 409 as for POST. */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchItemSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      updateRoomItem(db, id.data, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}

/** DELETE /api/admin/fan/room-items/[id] -> { deleted: true }. Fans who unlocked it lose it from their room. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      deleteRoomItem(db, id.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}
