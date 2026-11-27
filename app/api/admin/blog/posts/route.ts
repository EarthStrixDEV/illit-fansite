import { checkRole } from "@/lib/auth";
import { postTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { failureResponse, writeFailure } from "@/lib/blog/admin-http";
import { createPost, listPosts } from "@/lib/blog/admin-queries";
import { savePostSchema } from "@/lib/blog/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

/** GET /api/admin/blog/posts -> { items: AdminPost[] }, newest first, each with its tag slugs */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listPosts(db));
  return Response.json({ items });
}

/**
 * POST /api/admin/blog/posts (JSON: title, slug, excerpt, bodyMd, coverId, memberId, tags [slugs], status,
 * publishedAt) -> 201 AdminPost with `source: "human"`. 400 when the cover has no license or a tag is unknown;
 * 409 when the slug is taken. A published post with a future `publishedAt` stays hidden until then.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = savePostSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) => createPost(db, body.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "invalid" || result.status === "conflict")
    return Response.json(
      { error: result.error },
      { status: result.status === "invalid" ? 400 : 409 },
    );
  if (result.status === "not_found")
    return Response.json({ error: "Not found" }, { status: 404 });

  revalidate(postTags(result.post.slug));
  return Response.json(result.post, { status: 201 });
}
