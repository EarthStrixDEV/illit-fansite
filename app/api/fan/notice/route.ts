import { put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { withUser } from "@/lib/db/client";
import { deleteBlob } from "@/lib/media/blob";
import { fanErrorResponse } from "@/lib/fan/errors";
import { DAILY_JOB_LIMIT, MAX_IMAGE_BYTES } from "@/lib/fan/notice-core";
import { gateFan, json } from "@/lib/fan/notice-http";
import { sniffNoticeImage } from "@/lib/fan/notice-image";
import { createJob, jobsToday, RateLimitError } from "@/lib/fan/notice-queries";
import { enforce, RULES } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const tooMany = () =>
  json(429, {
    error: `You can read ${DAILY_JOB_LIMIT} notices per day. Try again tomorrow (Thai time).`,
  });

/**
 * POST multipart `file` -> stores `notices/<uuid>.<ext>` in Vercel Blob, inserts a `media` row (credit "Fan upload",
 * licence todo, so never public) and a `queued` notice job. PNG, JPEG or WebP of at most 8 MB, checked on the bytes.
 * 10 jobs per fan per Thai day, checked in SQL.
 *
 * Platform limit: a Vercel function rejects request bodies over about 4.5 MB before this code runs, so on Vercel an
 * image between 4.5 and 8 MB never arrives (the browser sees a 413). The 8 MB rule covers other hosts and local runs.
 */
export async function POST(req: Request) {
  const gate = await gateFan(req);
  if (!gate.ok) return gate.res;
  const userId = gate.user.id;
  const limited = await enforce(req, userId, RULES.noticeUpload);
  if (limited) return limited;
  if (!process.env.BLOB_READ_WRITE_TOKEN)
    return json(503, { error: "Image storage isn't configured." });

  // Refuse an oversized body before buffering it (the multipart envelope adds a little to the file itself).
  if (
    Number(req.headers.get("content-length") ?? 0) >
    MAX_IMAGE_BYTES + 64 * 1024
  )
    return json(413, { error: "Images must be 8 MB or smaller." });

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return json(400, { error: "No image received." });
  if (file.size === 0 || file.size > MAX_IMAGE_BYTES)
    return json(413, { error: "Images must be between 1 byte and 8 MB." });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = sniffNoticeImage(bytes);
  if (!image)
    return json(415, { error: "Only PNG, JPEG or WebP images can be read." });

  try {
    // A cheap early exit so a fan over the limit does not store a file; createJob checks again under a lock.
    if (
      (await withUser(userId, (db) => jobsToday(db, userId))) >= DAILY_JOB_LIMIT
    )
      return tooMany();

    const blob = await put(
      `notices/${randomUUID()}.${image.ext}`,
      bytes as Buffer,
      {
        access: "public",
        addRandomSuffix: true,
        contentType: image.mime,
      },
    );
    try {
      const { id } = await withUser(userId, (db) =>
        createJob(db, userId, {
          path: blob.pathname,
          url: blob.url,
          mimeType: image.mime,
          width: image.width,
          height: image.height,
        }),
      );
      return json(201, { id });
    } catch (e) {
      await deleteBlob(blob.url); // nothing points at the file: do not keep it
      throw e;
    }
  } catch (e) {
    if (e instanceof RateLimitError) return tooMany();
    const known = fanErrorResponse(e);
    if (known) return known;
    console.error("notice: upload failed", e);
    return json(500, { error: "Upload failed. Try again." });
  }
}
