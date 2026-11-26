import { checkRole } from "@/lib/auth";
import { photoTags, revalidate } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { deletePhoto, updatePhoto } from "@/lib/photos/admin-queries";
import { idSchema, patchPhotoSchema } from "@/lib/photos/admin-schema";
import { blockedMessage } from "@/lib/photos/admin-view";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

/**
 * PATCH /api/admin/photos/[id] (JSON: any of memberIds[], albumId|null, kind|null, caption, takenOn|null, status) -> AdminPhoto.
 * 400 unknown album, 404, 409 when moving to published while the file has no alt text or its license is TODO
 * (the body then also has `blockers[]`). Ids of members that no longer exist are dropped.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchPhotoSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) return invalidBody(body.error);

  const result = await withUser(check.user.id, (db) =>
    updatePhoto(db, id.data, body.data),
  );
  switch (result.status) {
    case "not_found":
      return notFound();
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
  return Response.json(result.photo);
}

/** DELETE /api/admin/photos/[id] -> { deleted: true }. Removes the file from Photo; the media file stays. */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) =>
    deletePhoto(db, id.data),
  );
  if (result.status === "not_found") return notFound();

  revalidate(photoTags());
  return Response.json({ deleted: true });
}
