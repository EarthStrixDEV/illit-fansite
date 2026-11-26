import { checkRole } from "@/lib/auth";
import { revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { createRelease, listReleases } from "@/lib/music/admin-queries";
import { createAlbumSchema } from "@/lib/music/admin-schema";
import {
  failureResponse,
  releaseTags,
  writeFailure,
} from "@/lib/music/admin-http";
import type { AdminAlbumList } from "@/lib/music/admin-view";

/** GET /api/admin/releases -> { items: AdminAlbumSummary[] }, newest first, each with its track count */
export async function GET() {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const items = await withUser(check.user.id, (db) => listReleases(db));
  return Response.json({ items } satisfies AdminAlbumList);
}

/**
 * POST /api/admin/releases (JSON: slug, title, albumType, optional releaseDate, coverId, description, spotifyUrl,
 * themeFrom, themeTo, tracklistComplete, status, tracks[{title, duration "m:ss", isTitleTrack, spotifyUrl,
 * youtubeUrl, memberIds[]}]) -> 201 AdminAlbum. 409 when the slug is taken.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createAlbumSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let release;
  try {
    release = await withUser(check.user.id, (db) =>
      createRelease(db, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }

  revalidate(releaseTags());
  return Response.json(release, { status: 201 });
}
