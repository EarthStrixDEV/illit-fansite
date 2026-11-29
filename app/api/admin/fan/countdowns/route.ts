import { checkRole } from "@/lib/auth";
import { TAG, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { guarded, reply } from "@/lib/fan/admin-http";
import { createCountdown, listCountdowns } from "@/lib/fan/admin-queries";
import { createCountdownSchema } from "@/lib/fan/admin-schema";
import type { AdminCountdownList } from "@/lib/fan/admin-view";
import { invalidBody } from "@/lib/members/admin-errors";

/** GET /api/admin/fan/countdowns -> { items, options }: every countdown (drafts too) with its live room, latest target first. */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const list = await withUser(check.user.id, (db) => listCountdowns(db));
  return Response.json(list satisfies AdminCountdownList);
}

/**
 * POST /api/admin/fan/countdowns (JSON: title, kind, targetAt, optional albumId, teasers [{label, unlockAt, mediaId}],
 * status) -> 201 AdminCountdown.
 * 400 when a published countdown has no title or a target more than 7 days in the past, the album is gone, or a
 * teaser image is gone, not an image or unlicensed.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createCountdownSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  return guarded(async () => {
    const result = await withUser(check.user.id, (db) =>
      createCountdown(db, body.data),
    );
    if (result.status === "ok") revalidate([TAG.fan, TAG.home]);
    return reply(result, 201);
  });
}
