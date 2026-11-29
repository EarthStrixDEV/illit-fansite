import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, notFound, reply } from "@/lib/fan/admin-http";
import { deletePhotocard, updatePhotocard } from "@/lib/fan/admin-queries";
import { idSchema, patchPhotocardSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/fan/photocards/[id] (JSON: any card field) -> AdminPhotocard. 400 / 409 as for POST. */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchPhotocardSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      updatePhotocard(db, id.data, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}

/**
 * DELETE /api/admin/fan/photocards/[id] -> { deleted: true }. Fans' have/want marks on it go too.
 * 409 when the card is part of a trade: set it to Draft instead.
 */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      deletePhotocard(db, id.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}
