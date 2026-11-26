import { checkRole } from "@/lib/auth";
import { revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import {
  deleteRelease,
  getRelease,
  updateRelease,
} from "@/lib/music/admin-queries";
import { idSchema, patchAlbumSchema } from "@/lib/music/admin-schema";
import {
  failureResponse,
  notFound,
  releaseTags,
  writeFailure,
} from "@/lib/music/admin-http";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/admin/releases/[id] -> AdminAlbum (with its tracks and their member ids) */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const release = await withUser(check.user.id, (db) =>
    getRelease(db, id.data),
  );
  return release ? Response.json(release) : notFound();
}

/**
 * PATCH /api/admin/releases/[id] (JSON: any release field; `tracks` replaces the whole tracklist in order,
 * a track with an `id` is kept, one without is added, one left out is removed) -> AdminAlbum.
 * 409 when the slug is taken or a track id is no longer on this release.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchAlbumSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  let result;
  try {
    result = await withUser(check.user.id, (db) =>
      updateRelease(db, id.data, body.data),
    );
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "stale_tracks")
    return Response.json(
      {
        error:
          "The tracklist changed while you were editing. Reload this release and try again.",
      },
      { status: 409 },
    );

  revalidate(releaseTags());
  return Response.json(result.release);
}

/** DELETE /api/admin/releases/[id] -> { deleted: true }. 409 while the release is published (archive it first). */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  let result;
  try {
    result = await withUser(check.user.id, (db) => deleteRelease(db, id.data));
  } catch (e) {
    const failure = writeFailure(e);
    if (failure) return failureResponse(failure);
    throw e;
  }
  if (result.status === "not_found") return notFound();
  if (result.status === "published")
    return Response.json(
      { error: "Archive this release before deleting it." },
      { status: 409 },
    );

  revalidate(releaseTags());
  return Response.json({ deleted: true });
}
