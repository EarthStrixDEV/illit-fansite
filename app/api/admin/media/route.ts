import { checkRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import {
  deleteBlob,
  fileErrorResponse,
  MAX_IMAGE_BYTES,
  uploadMedia,
} from "@/lib/media/blob";
import { createMedia, listMedia } from "@/lib/media/queries";
import { listQuerySchema, uploadFieldsSchema } from "@/lib/media/schema";

/** GET /api/admin/media?q=&kind= -> MediaListResult */
export async function GET(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  const params = new URL(request.url).searchParams;
  const query = listQuerySchema.safeParse({
    q: params.get("q") || undefined,
    kind: params.get("kind") || undefined,
  });
  if (!query.success)
    return Response.json(
      { error: "Invalid query", issues: query.error.issues },
      { status: 400 },
    );

  return Response.json(
    await withUser(check.user.id, (db) => listMedia(db, query.data)),
  );
}

/**
 * POST /api/admin/media (multipart: file, alt, credit, kind?, license?, source_url?) -> 201 MediaItem
 * kind 'models' takes a .glb (alt is optional), every other kind takes an image (alt is required).
 */
export async function POST(request: Request) {
  const check = await checkRole("editor");
  if (!check.ok) return check.response;

  // Cheap early refusal; the file size is checked again on the file itself.
  const declared = Number(request.headers.get("content-length"));
  if (declared > MAX_IMAGE_BYTES + 1024 * 1024)
    return Response.json(
      { error: "The file is larger than 10 MB" },
      { status: 413 },
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json(
      { error: "Expected multipart form data" },
      { status: 400 },
    );
  }

  const text = (name: string) => {
    const v = form.get(name);
    return typeof v === "string" && v.trim() !== "" ? v : undefined;
  };
  const fields = uploadFieldsSchema.safeParse({
    alt: text("alt"),
    credit: text("credit"),
    kind: text("kind"),
    license: text("license"),
    sourceUrl: text("source_url"),
  });
  const file = form.get("file");
  if (!fields.success || !(file instanceof File))
    return Response.json(
      {
        error: "Invalid upload",
        issues: [
          ...(fields.success ? [] : fields.error.issues),
          ...(file instanceof File
            ? []
            : [{ path: ["file"], message: "file is required" }]),
        ],
      },
      { status: 400 },
    );

  let stored;
  try {
    stored = await uploadMedia(file, fields.data.kind);
  } catch (e) {
    const rejected = fileErrorResponse(e);
    if (rejected) return rejected;
    throw e;
  }

  try {
    const item = await withUser(check.user.id, (db) =>
      createMedia(db, { ...fields.data, ...stored, uploadedBy: check.user.id }),
    );
    return Response.json(item, { status: 201 });
  } catch (e) {
    await deleteBlob(stored.url);
    throw e;
  }
}
