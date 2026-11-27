import { checkRole } from "@/lib/auth";
import { postTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { failureResponse, notFound, writeFailure } from "@/lib/blog/admin-http";
import { removeParagraph } from "@/lib/blog/admin-queries";
import { idSchema, removeParagraphSchema } from "@/lib/blog/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/blog/jobs/[id]/remove-paragraph (JSON: { index, text }) -> { item: QueueItem }.
 * Cuts one paragraph out of the post body only; the AI's stored output is never edited. 409 when the job is not
 * in Drafts, when `text` is no longer the paragraph at `index`, or when it is the last paragraph.
 */
export async function POST(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = removeParagraphSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      removeParagraph(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "conflict")
    return Response.json({ error: result.error }, { status: 409 });

  revalidate(postTags(result.item.post.slug));
  return Response.json({ item: result.item });
}
