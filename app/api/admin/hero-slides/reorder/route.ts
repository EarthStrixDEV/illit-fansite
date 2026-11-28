import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { conflict } from "@/lib/hero/admin-http";
import { reorderSlides } from "@/lib/hero/admin-queries";
import { reorderSchema } from "@/lib/hero/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

/**
 * POST /api/admin/hero-slides/reorder (JSON: { ids }, every slide id in the new order) -> { ok: true }.
 * 409 when `ids` is not exactly the current set of slides (someone added or deleted one meanwhile).
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = reorderSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    reorderSlides(db, body.data.ids),
  );
  if (result.status === "mismatch")
    return conflict("The slide list changed. Reload the page and try again.");

  revalidate([TAG.home]);
  return Response.json({ ok: true });
}
