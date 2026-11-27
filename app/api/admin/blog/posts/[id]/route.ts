import { checkRole } from "@/lib/auth";
import { postTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { failureResponse, notFound, writeFailure } from "@/lib/blog/admin-http";
import { getPost, updatePost } from "@/lib/blog/admin-queries";
import { idSchema, savePostSchema } from "@/lib/blog/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/blog/posts/[id] -> AdminPost */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const post = await withUser(check.user.id, (db) => getPost(db, id.data));
  return post ? Response.json(post) : notFound();
}

/**
 * PATCH /api/admin/blog/posts/[id] (JSON: every field of POST /api/admin/blog/posts) -> AdminPost.
 * 400 when the cover has no license or a tag is unknown; 409 when the slug is taken, or when the post is an
 * AI draft and the status or time would change (those are decided in the AI Queue).
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = savePostSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      updatePost(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "invalid" || result.status === "conflict")
    return Response.json(
      { error: result.error },
      { status: result.status === "invalid" ? 400 : 409 },
    );

  // After the commit: the page under the old slug must go too when the slug changed.
  revalidate(
    postTags(
      result.post.slug,
      ...(result.previousSlug ? [result.previousSlug] : []),
    ),
  );
  return Response.json(result.post);
}
