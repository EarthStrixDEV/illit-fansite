import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { badRequest, notFound } from "@/lib/hero/admin-http";
import { deleteSlide, getSlide, updateSlide } from "@/lib/hero/admin-queries";
import { idSchema, patchSlideSchema } from "@/lib/hero/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/hero-slides/[id] -> AdminSlide */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const slide = await withUser(check.user.id, (db) => getSlide(db, id.data));
  return slide ? Response.json(slide) : notFound();
}

/**
 * PATCH /api/admin/hero-slides/[id] (JSON: any slide field) -> AdminSlide.
 * 400 when the result would break a rule: button text without a link (or the reverse), a window that ends before
 * it starts, or a new image that is gone, not an image, unlicensed, or (when publishing) without alt text.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchSlideSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    updateSlide(db, id.data, body.data),
  );
  if (result.status === "not_found") return notFound();
  if (result.status === "invalid") return badRequest(result.error);

  revalidate([TAG.home]);
  return Response.json(result.slide);
}

/** DELETE /api/admin/hero-slides/[id] -> { deleted: true }, whatever the slide's status. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) =>
    deleteSlide(db, id.data),
  );
  if (result.status === "not_found") return notFound();

  revalidate([TAG.home]);
  return Response.json({ deleted: true });
}
