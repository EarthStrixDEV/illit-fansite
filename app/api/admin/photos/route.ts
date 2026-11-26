import { checkRole } from "@/lib/auth";
import { photoTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { createPhoto, getPhotoByMedia } from "@/lib/photos/admin-queries";
import { createPhotoSchema, idSchema } from "@/lib/photos/admin-schema";
import { blockedMessage, type AdminPhotoResult } from "@/lib/photos/admin-view";

/** GET /api/admin/photos?mediaId=<uuid> -> { photo: AdminPhoto | null } (null: the file is not in Photo). 400 without a valid mediaId. */
export async function GET(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const mediaId = idSchema.safeParse(
    new URL(request.url).searchParams.get("mediaId"),
  );
  if (!mediaId.success)
    return Response.json(
      { error: "mediaId must be a file id" },
      { status: 400 },
    );

  const photo = await withUser(check.user.id, (db) =>
    getPhotoByMedia(db, mediaId.data),
  );
  return Response.json({ photo } satisfies AdminPhotoResult);
}

/**
 * POST /api/admin/photos (JSON: mediaId, optional memberIds[], albumId|null, kind|null, caption, takenOn "YYYY-MM-DD"|null,
 * status draft|published|archived) -> 201 AdminPhoto.
 * 400 unknown album, 404 unknown file, 409 the file is already a photo or publishing is blocked (no alt text, license TODO;
 * the body then also has `blockers[]`). Ids of members that no longer exist are dropped.
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const body = createPhotoSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    createPhoto(db, body.data),
  );
  switch (result.status) {
    case "media_not_found":
      return Response.json({ error: "File not found" }, { status: 404 });
    case "exists":
      return Response.json(
        { error: "This file is already in Photo." },
        { status: 409 },
      );
    case "unknown_album":
      return Response.json(
        { error: "That album no longer exists. Pick another." },
        { status: 400 },
      );
    case "blocked":
      return Response.json(
        { error: blockedMessage(result.blockers), blockers: result.blockers },
        { status: 409 },
      );
  }

  revalidate(photoTags());
  return Response.json(result.photo, { status: 201 });
}
