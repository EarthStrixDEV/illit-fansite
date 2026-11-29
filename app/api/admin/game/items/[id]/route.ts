import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import {
  deleteQuestion,
  getQuestion,
  updateQuestion,
} from "@/lib/game/admin-queries";
import { idSchema, patchQuestionSchema } from "@/lib/game/admin-schema";
import { badRequest, notFound } from "@/lib/hero/admin-http";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

// No cache revalidation: the public game API reads game_items live (see ../route.ts).

/** GET /api/admin/game/items/[id] -> AdminQuestion */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const question = await withUser(check.user.id, (db) =>
    getQuestion(db, id.data),
  );
  return question ? Response.json(question) : notFound();
}

/**
 * PATCH /api/admin/game/items/[id] (JSON: { payload?, isActive? }) -> AdminQuestion. `payload` replaces the whole
 * question. 400 when the saved result would be an active question without a source (or a broken one).
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchQuestionSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    updateQuestion(db, id.data, body.data),
  );
  if (result.status === "not_found") return notFound();
  if (result.status === "invalid") return badRequest(result.error);

  return Response.json(result.question);
}

/** DELETE /api/admin/game/items/[id] -> { deleted: true }, whatever the question's state. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) =>
    deleteQuestion(db, id.data),
  );
  if (result.status === "not_found") return notFound();

  return Response.json({ deleted: true });
}
