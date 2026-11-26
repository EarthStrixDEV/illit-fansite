import { checkRole } from "@/lib/auth";
import { memberTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody, writeFailure } from "@/lib/members/admin-errors";
import {
  deleteMember,
  getMember,
  updateMember,
} from "@/lib/members/admin-queries";
import { idSchema, patchMemberSchema } from "@/lib/members/admin-schema";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

/** GET /api/admin/members/[id] -> AdminMember (with facts) */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const member = await withUser(check.user.id, (db) => getMember(db, id.data));
  return member ? Response.json(member) : notFound();
}

/**
 * PATCH /api/admin/members/[id] (JSON: any member field; `facts` replaces the whole list) -> AdminMember.
 * Revalidates the old and the new slug when it changed.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchMemberSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      updateMember(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure)
      return Response.json(
        { error: failure.error },
        { status: failure.status },
      );
    throw e;
  }
  if (result.status === "not_found") return notFound();

  revalidate(memberTags(...new Set([result.member.slug, result.previousSlug])));
  return Response.json(result.member);
}

/** DELETE /api/admin/members/[id] -> { deleted: true }. 409 while the member is published (archive it first). */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  let result;
  try {
    result = await withUser(check.user.id, (db) => deleteMember(db, id.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure)
      return Response.json(
        { error: failure.error },
        { status: failure.status },
      );
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "published")
    return Response.json(
      { error: "Archive this member before deleting it." },
      { status: 409 },
    );

  revalidate(memberTags(result.slug));
  return Response.json({ deleted: true });
}
