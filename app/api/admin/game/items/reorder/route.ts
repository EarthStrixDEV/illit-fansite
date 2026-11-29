import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { reorderQuestions } from "@/lib/game/admin-queries";
import { reorderSchema } from "@/lib/game/admin-schema";
import { conflict } from "@/lib/hero/admin-http";
import { invalidBody } from "@/lib/members/admin-errors";

/**
 * POST /api/admin/game/items/reorder (JSON: { ids }, every question id in the new order) -> { ok: true }.
 * 409 when `ids` is not exactly the current set of questions (someone added or deleted one meanwhile).
 * No cache revalidation: the public game API reads game_items live.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = reorderSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    reorderQuestions(db, body.data.ids),
  );
  if (result.status === "mismatch")
    return conflict(
      "The question list changed. Reload the page and try again.",
    );

  return Response.json({ ok: true });
}
