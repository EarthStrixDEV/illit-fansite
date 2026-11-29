import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { deleteBlob } from "@/lib/media/blob";
import {
  deleteMedia,
  getMedia,
  getMediaUsage,
  updateMedia,
} from "@/lib/media/queries";
import { idSchema, patchSchema } from "@/lib/media/schema";
import { kindMatchesMime } from "@/lib/media/types";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

/** GET /api/admin/media/[id] -> MediaDetail (the item plus `usage`) */
export async function GET(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const found = await withUser(check.user.id, async (db) => {
    const item = await getMedia(db, id.data);
    return item && { ...item, usage: await getMediaUsage(db, id.data) };
  });
  return found ? Response.json(found) : notFound();
}

/** PATCH /api/admin/media/[id] (JSON: any of alt, credit, kind, license, sourceUrl) -> MediaItem */
export async function PATCH(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const body = patchSchema.safeParse(await request.json().catch(() => null));
  if (!body.success)
    return Response.json(
      { error: "Invalid body", issues: body.error.issues },
      { status: 400 },
    );

  const result = await withUser(check.user.id, async (db) => {
    // A .glb stays 'models' and an image never becomes one.
    if (body.data.kind) {
      const current = await getMedia(db, id.data);
      if (current && !kindMatchesMime(body.data.kind, current.mimeType))
        return "kind_mismatch" as const;
    }
    return updateMedia(db, id.data, body.data);
  });
  if (result === "kind_mismatch")
    return Response.json(
      {
        error:
          "A .glb file must have the type 3D models, and an image cannot have it",
      },
      { status: 400 },
    );
  return result ? Response.json(result) : notFound();
}

/** DELETE /api/admin/media/[id] -> { deleted: true }, or 409 { error, usage } while the file is used */
export async function DELETE(_request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const result = await withUser(check.user.id, (db) =>
    deleteMedia(db, id.data),
  );
  if (result.status === "not_found") return notFound();
  if (result.status === "in_use")
    return Response.json(
      { error: "This file is still in use", usage: result.usage },
      { status: 409 },
    );

  // Only now that the row is gone.
  await deleteBlob(result.media.url);
  return Response.json({ deleted: true });
}
