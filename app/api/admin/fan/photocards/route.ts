import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, reply } from "@/lib/fan/admin-http";
import { createPhotocard, listPhotocards } from "@/lib/fan/admin-queries";
import { createPhotocardSchema } from "@/lib/fan/admin-schema";
import type { AdminPhotocardList } from "@/lib/fan/admin-view";
import { invalidBody } from "@/lib/members/admin-errors";

/** GET /api/admin/fan/photocards -> { items, options }: every photocard (drafts too), with the album, member and image lists. */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const list = await withUser(check.user.id, (db) => listPhotocards(db));
  return Response.json(list satisfies AdminPhotocardList);
}

/**
 * POST /api/admin/fan/photocards (JSON: albumId, memberId, version, optional imageId, sortOrder, status) -> 201.
 * 400 when the album, member or image is gone, the image is unlicensed, or a published card's album or member is
 * not published; 409 when the album already has that member and version.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createPhotocardSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      createPhotocard(db, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result, 201);
  });
}
