import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, notFound, reply } from "@/lib/fan/admin-http";
import { deleteCountdown, updateCountdown } from "@/lib/fan/admin-queries";
import { idSchema, patchCountdownSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/admin/fan/countdowns/[id] (JSON: any countdown field) -> AdminCountdown. 400 when the saved result breaks a rule. */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchCountdownSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      updateCountdown(db, id.data, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}

/** DELETE /api/admin/fan/countdowns/[id] -> { deleted: true }. Its live room and chat are deleted with it. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      deleteCountdown(db, id.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result);
  });
}
