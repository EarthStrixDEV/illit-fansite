import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, reply } from "@/lib/fan/admin-http";
import { createPhotocardSet } from "@/lib/fan/admin-queries";
import { photocardSetSchema } from "@/lib/fan/admin-schema";
import { invalidBody } from "@/lib/members/admin-errors";

/**
 * POST /api/admin/fan/photocards/set (JSON: albumId) -> 201 { created, skipped }.
 * Makes a DRAFT card for every member and version (A, B) of the album and skips the ones that exist.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = photocardSetSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      createPhotocardSet(db, body.data.albumId),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result, 201);
  });
}
