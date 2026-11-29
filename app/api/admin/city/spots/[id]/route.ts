import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { deleteSpot, updateSpot } from "@/lib/city/admin-queries";
import { idSchema, patchSpotSchema } from "@/lib/city/admin-schema";
import { withUser } from "@/lib/db/client";
import { badRequest, notFound } from "@/lib/hero/admin-http";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * PATCH /api/admin/city/spots/[id] (JSON: any spot field) -> AdminSpot.
 * 400 when the saved result would break a rule: a value out of range, a published spot with a link type but no
 * valid target, or a new model or target that is gone, not a .glb, or unlicensed.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchSpotSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    updateSpot(db, id.data, body.data),
  );
  if (result.status === "not_found") return notFound();
  if (result.status === "invalid") return badRequest(result.error);

  revalidate([TAG.city, TAG.home]);
  return Response.json(result.spot);
}

/** DELETE /api/admin/city/spots/[id] -> { deleted: true }, whatever the spot's status. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) => deleteSpot(db, id.data));
  if (result.status === "not_found") return notFound();

  revalidate([TAG.city, TAG.home]);
  return Response.json({ deleted: true });
}
