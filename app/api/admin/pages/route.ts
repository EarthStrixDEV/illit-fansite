import { checkRole } from "@/lib/auth";
import { revalidate, TAG } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { failureResponse, writeFailure } from "@/lib/pages/admin-http";
import { createPage, listPages } from "@/lib/pages/admin-queries";
import { createPageSchema } from "@/lib/pages/admin-schema";
import type { AdminPageList } from "@/lib/pages/admin-view";

/** GET /api/admin/pages -> { items: AdminPage[] }, by title, each with its markdown body */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listPages(db));
  return Response.json({ items } satisfies AdminPageList);
}

/**
 * POST /api/admin/pages (JSON: slug, title, optional bodyMd (up to 50,000 characters), status) -> 201 AdminPage.
 * 400 for an invalid body; 409 when the slug is already used.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createPageSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let page;
  try {
    page = await withUser(check.user.id, (db) => createPage(db, body.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }

  revalidate([TAG.pages]);
  return Response.json(page, { status: 201 });
}
