import { checkRole } from "@/lib/auth";
import { postTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { failureResponse, notFound, writeFailure } from "@/lib/blog/admin-http";
import { reviewJob } from "@/lib/blog/admin-queries";
import { idSchema, reviewSchema } from "@/lib/blog/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/blog/jobs/[id]/review (JSON: { action: "approve", publishedAt?, confirmFlagged? } |
 * { action: "reject" } | { action: "draft" }) -> { item: QueueItem }.
 * One transaction updates the post and calls app.review_ai_job. 409 when the draft was already reviewed, and
 * (code "flagged") when approving while a paragraph in the body still has an open check and `confirmFlagged` is not true.
 */
export async function POST(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = reviewSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      reviewJob(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "conflict")
    return Response.json(
      { error: result.error, ...(result.code ? { code: result.code } : {}) },
      { status: 409 },
    );

  revalidate(postTags(result.item.post.slug));
  return Response.json({ item: result.item });
}
