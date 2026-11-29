import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, notFound, reply } from "@/lib/fan/admin-http";
import { deleteRoom, saveRoom } from "@/lib/fan/admin-queries";
import { idSchema, roomSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * PUT /api/admin/fan/countdowns/[id]/room (JSON: opensAt, closesAt, slowModeSec) -> AdminRoom.
 * Creates the live room of this countdown or changes the one it has; the cheer total is kept.
 */
export async function PUT(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = roomSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      saveRoom(db, id.data, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}

/** DELETE /api/admin/fan/countdowns/[id]/room -> { deleted: true }. The room's chat and cheers go with it. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      deleteRoom(db, id.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}
