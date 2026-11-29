import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import { deleteBlob, fileErrorResponse, uploadMedia } from "@/lib/media/blob";
import { getMedia, replaceMediaFile } from "@/lib/media/queries";
import { idSchema } from "@/lib/media/schema";

type Ctx = { params: Promise<{ id: string }> };

const notFound = () => Response.json({ error: "Not found" }, { status: 404 });

/**
 * PUT /api/admin/media/[id]/file (multipart: file) -> MediaItem
 * Swaps the file but keeps the id, so everything that uses it keeps working.
 * A model is replaced by a .glb and an image by an image: the row's kind decides.
 */
export async function PUT(request: Request, { params }: Ctx) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const id = idSchema.safeParse((await params).id);
  if (!id.success) return notFound();

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return Response.json({ error: "file is required" }, { status: 400 });

  // An unknown id is an image upload that is removed again below, then 404.
  const current = await withUser(check.user.id, (db) => getMedia(db, id.data));

  let stored;
  try {
    stored = await uploadMedia(file, current?.kind ?? "photos");
  } catch (e) {
    const rejected = fileErrorResponse(e);
    if (rejected) return rejected;
    throw e;
  }

  let replaced;
  try {
    replaced = await withUser(check.user.id, (db) =>
      replaceMediaFile(db, id.data, stored),
    );
  } catch (e) {
    await deleteBlob(stored.url);
    throw e;
  }
  if (!replaced) {
    await deleteBlob(stored.url);
    return notFound();
  }

  await deleteBlob(replaced.previous.url);
  return Response.json(replaced.item);
}
