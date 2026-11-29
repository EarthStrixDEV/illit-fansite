import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { createQuestion, listQuestions } from "@/lib/game/admin-queries";
import { createQuestionSchema } from "@/lib/game/admin-schema";
import { MAX_QUESTIONS, type AdminQuestionList } from "@/lib/game/admin-view";
import { conflict } from "@/lib/hero/admin-http";
import { invalidBody } from "@/lib/members/admin-errors";

// No cache revalidation anywhere under /api/admin/game: the public game API reads game_items live on every
// request, so an edit is visible to players at once.

/** GET /api/admin/game/items -> { items: AdminQuestion[] } in play order, inactive and broken questions included */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listQuestions(db));
  return Response.json({ items } satisfies AdminQuestionList);
}

/**
 * POST /api/admin/game/items (JSON: { payload: quiz question, isActive? }) -> 201 AdminQuestion at the end of the list.
 * 400 when the payload is not a valid quiz question, or `isActive` is true without a `sourceUrl`;
 * 409 when the quiz already has the maximum number of questions.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createQuestionSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    createQuestion(db, body.data),
  );
  if (result.status === "full")
    return conflict(
      `The quiz can have at most ${MAX_QUESTIONS} questions. Delete one first.`,
    );

  return Response.json(result.question, { status: 201 });
}
