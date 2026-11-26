import { checkRole } from "@/lib/auth";
import { memberTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody, writeFailure } from "@/lib/members/admin-errors";
import { createMember, listMembers } from "@/lib/members/admin-queries";
import { createMemberSchema } from "@/lib/members/admin-schema";
import type { AdminMemberList } from "@/lib/members/admin-view";

/** GET /api/admin/members -> { items: AdminMember[] } in site order */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listMembers(db));
  return Response.json({ items } satisfies AdminMemberList);
}

/**
 * POST /api/admin/members (JSON: slug, stageName, colorHex, optional nameNative, realName, birthDate, nationality,
 * position[], bio, avatarId, coverId, status, facts[{label, value, sourceUrl}]) -> 201 AdminMember.
 * 409 when the slug is taken or a published member has a fact without a source URL.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createMemberSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let member;
  try {
    member = await withUser(check.user.id, (db) => createMember(db, body.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure)
      return Response.json(
        { error: failure.error },
        { status: failure.status },
      );
    throw e;
  }

  revalidate(memberTags(member.slug));
  return Response.json(member, { status: 201 });
}
