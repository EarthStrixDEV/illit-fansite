import { checkRole } from "@/lib/auth";
import { revalidate, TAG } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import {
  failureResponse,
  notFound,
  writeFailure,
} from "@/lib/pages/admin-http";
import { deletePage, getPage, updatePage } from "@/lib/pages/admin-queries";
import { idSchema, patchPageSchema } from "@/lib/pages/admin-schema";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/pages/[id] -> AdminPage */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const page = await withUser(check.user.id, (db) => getPage(db, id.data));
  return page ? Response.json(page) : notFound();
}

/** PATCH /api/admin/pages/[id] (JSON: any of slug, title, bodyMd, status) -> AdminPage. 409 when the slug is used. */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchPageSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      updatePage(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();

  revalidate([TAG.pages]);
  return Response.json(result.page);
}

/** DELETE /api/admin/pages/[id] -> { deleted: true }. 409 while the page is published (archive it first). */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) => deletePage(db, id.data));
  if (result.status === "not_found") return notFound();
  if (result.status === "published")
    return Response.json(
      { error: "Archive this page before deleting it." },
      { status: 409 },
    );

  revalidate([TAG.pages]);
  return Response.json({ deleted: true });
}
