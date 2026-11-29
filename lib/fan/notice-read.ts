// The "read this notice" step: ownership check, claim, vision call, validate, store. A failed read is a normal
// outcome (state `failed` + a message the fan can read), never a thrown error.
import { AiError, generateStructured, type AiImage } from "@/lib/ai";
import { adminDb, withUser } from "@/lib/db/client";
import {
  MAX_IMAGE_BYTES,
  ModelReply,
  NOTICE_SYSTEM,
  noticeUserPrompt,
  parseNoticeReply,
  type NoticeItem,
} from "./notice-core";
import { sniffNoticeImage } from "./notice-image";
import { claimForReading, failJob, finishJob, getJob } from "./notice-queries";

/** What the fan sees when a job fails. The real error goes to the server log only. */
export const FRIENDLY = {
  format: "The AI reply wasn't in the expected format. Try reading again.",
  service: "The AI service couldn't read this image. Try reading again.",
} as const;

export type ReadOutcome =
  | { status: 200; state: "done"; items: NoticeItem[] }
  | { status: 200; state: "failed"; error: string }
  /** The job never started: not found (404), already running (409) or AI not configured (503). */
  | { status: 404 | 409 | 503; error: string };

/** Downloads the stored image. Replaced in tests: nothing in the test suite touches the network. */
export async function fetchStoredImage(url: string): Promise<Uint8Array> {
  if (!url.startsWith("https://"))
    throw new Error("stored image URL is not https");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`stored image answered ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > MAX_IMAGE_BYTES)
    throw new Error("stored image is too large");
  return bytes;
}

type Deps = {
  loadImage?: (url: string) => Promise<Uint8Array>;
  client?: Parameters<typeof generateStructured>[0]["client"];
  now?: () => Date;
};

export async function readNotice(
  userId: string,
  id: string,
  { loadImage = fetchStoredImage, client, now = () => new Date() }: Deps = {},
): Promise<ReadOutcome> {
  // The ownership check: the lookup is RLS-filtered AND filtered by the session user.
  const job = await withUser(userId, (db) => getJob(db, userId, id));
  if (!job) return { status: 404, error: "Notice not found." };
  if (job.state === "done")
    return { status: 200, state: "done", items: job.items ?? [] }; // already read: no second model call
  if (job.state === "reading")
    return { status: 409, error: "This notice is already being read." };

  const model = process.env.AI_MODEL;
  if (!process.env.AI_API_KEY || !model)
    return { status: 503, error: "AI reading isn't switched on yet." };

  // `site_app` has no UPDATE grant on notice_jobs, so the state changes use the owner client. This is safe only
  // because `job` above was found for this very user; every update also repeats `user_id` or the `reading` state.
  const owner = adminDb();
  if (!(await claimForReading(owner, job.id, userId, model)))
    return { status: 409, error: "This notice is already being read." };

  try {
    const bytes = await loadImage(job.imageUrl);
    const type = sniffNoticeImage(bytes);
    if (!type)
      throw new Error("stored image is missing or not a supported image");
    const image: AiImage = {
      mediaType: type.mime,
      data: Buffer.from(bytes).toString("base64"),
    };

    let items: NoticeItem[];
    try {
      const reply = await generateStructured({
        system: NOTICE_SYSTEM,
        prompt: noticeUserPrompt(now()),
        images: [image],
        schema: ModelReply,
        maxTokens: 6000,
        client,
      });
      items = parseNoticeReply(reply); // out-of-range values or too many items: failed, never a crash
    } catch (e) {
      if (e instanceof AiError && e.kind !== "invalid") throw e;
      console.error("notice: unusable model reply", job.id, errorText(e));
      await failJob(owner, job.id, FRIENDLY.format);
      return { status: 200, state: "failed", error: FRIENDLY.format };
    }
    await finishJob(owner, job.id, items);
    return { status: 200, state: "done", items };
  } catch (e) {
    console.error("notice: read failed", job.id, errorText(e));
    await failJob(owner, job.id, FRIENDLY.service).catch(() => undefined);
    return { status: 200, state: "failed", error: FRIENDLY.service };
  }
}

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));
