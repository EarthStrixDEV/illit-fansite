import { eq, inArray, like } from "drizzle-orm";
import { aiJobs, postTags, posts, siteSettings, tags } from "@/lib/db/schema";
import { slugify } from "@/lib/markdown";
import { parseSetting, type SettingKey } from "@/lib/settings/schema";
import { BANGKOK, dayKeyInZone } from "@/lib/time";
import { buildContext, hasContent, pickTopic, type AiDb } from "./ai-context";
import {
  AiDraftSchema,
  draftToMarkdown,
  isClean,
  reviewDraft,
  type AiDraft,
} from "./ai-output";
import { buildPrompt } from "./ai-prompt";
import { readingMinutes } from "./text";

/** Thrown before any job row exists when the server cannot call the model at all: the route answers 500 and the day stays unclaimed. */
export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigError";
  }
}

export type RunDeps = {
  /** Owner connection in production, PGlite in tests. */
  db: AiDb;
  /** Calls the model and returns the validated draft; throws `AiError` (or anything) when it cannot. */
  generate: (input: { system: string; prompt: string }) => Promise<AiDraft>;
  now: () => Date;
  /** The model name to record. Throws when the model is not configured. */
  resolveModel: () => string;
};

export type RunResult =
  | { status: "disabled" }
  | { status: "already_ran" }
  | { status: "failed"; jobId: string; error: string }
  | {
      status: "drafted";
      jobId: string;
      postId: string;
      slug: string;
      /** True when the automatic checks flagged a paragraph. The draft is still saved for the reviewer. */
      flagged: boolean;
    };

const SETTING_KEYS = [
  "ai_enabled",
  "ai_prompt",
  "ai_topics",
  "fandom",
] as const satisfies readonly SettingKey[];

async function readSettings(db: AiDb) {
  const rows = await db
    .select()
    .from(siteSettings)
    .where(inArray(siteSettings.key, [...SETTING_KEYS]));
  const raw = new Map(rows.map((r) => [r.key, r.value]));
  return {
    enabled: parseSetting("ai_enabled", raw.get("ai_enabled")),
    prompt: parseSetting("ai_prompt", raw.get("ai_prompt")),
    topics: parseSetting("ai_topics", raw.get("ai_topics")),
    fandom: parseSetting("fandom", raw.get("fandom")),
  };
}

const MAX_ERROR = 500;
const shorten = (s: string) =>
  s.length > MAX_ERROR ? `${s.slice(0, MAX_ERROR - 1)}…` : s;

/** First free slug for `<title>-<run date>`, with `-2`, `-3`… on a collision. */
async function freeSlug(
  db: Pick<AiDb, "select">,
  title: string,
  runDate: string,
): Promise<string> {
  const base = `${slugify(title).slice(0, 60).replace(/-+$/, "")}-${runDate}`;
  const taken = new Set(
    (
      await db
        .select({ slug: posts.slug })
        .from(posts)
        .where(like(posts.slug, `${base}%`))
    ).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
  }
}

/**
 * One daily run. Claims today's `ai_jobs` row first (the unique `run_date` makes a second run a no-op),
 * then builds the context, asks the model and stores the result as a draft post.
 * Anything that goes wrong after the claim ends the job as `failed` with a short error: it is never
 * left `pending`, and the function returns instead of throwing, so the cron answers 200.
 */
export async function runAiBlog(deps: RunDeps): Promise<RunResult> {
  const { db, generate, now } = deps;
  const settings = await readSettings(db);
  if (!settings.enabled) return { status: "disabled" };

  let model: string;
  try {
    model = deps.resolveModel();
  } catch (e) {
    throw new AiConfigError(e instanceof Error ? e.message : String(e));
  }

  const at = now();
  const runDate = dayKeyInZone(at, BANGKOK);
  const [job] = await db
    .insert(aiJobs)
    .values({ runDate, model, prompt: "", state: "pending" })
    .onConflictDoNothing({ target: aiJobs.runDate })
    .returning({ id: aiJobs.id });
  if (!job) return { status: "already_ran" };

  const fail = async (error: string): Promise<RunResult> => {
    const message = shorten(error);
    await db
      .update(aiJobs)
      .set({ state: "failed", error: message })
      .where(eq(aiJobs.id, job.id));
    return { status: "failed", jobId: job.id, error: message };
  };

  try {
    const topic = pickTopic(settings.topics, runDate);
    if (!topic) return await fail("No AI topics are enabled");
    await db.update(aiJobs).set({ topic }).where(eq(aiJobs.id, job.id));

    const context = await buildContext(db, {
      topic,
      now: at,
      fandom: settings.fandom,
    });
    if (!hasContent(context)) {
      await db.update(aiJobs).set({ context }).where(eq(aiJobs.id, job.id));
      return await fail("No published context to write from");
    }

    const { system, prompt } = buildPrompt(settings.prompt, context, topic);
    const sent = `${system}\n\n---\n\n${prompt}`;
    // Saved before the call so a failed or cut-off run still shows what the model was given.
    await db
      .update(aiJobs)
      .set({ prompt: sent, context })
      .where(eq(aiJobs.id, job.id));

    const parsed = AiDraftSchema.safeParse(await generate({ system, prompt }));
    if (!parsed.success) {
      return await fail(
        `The model's answer did not match the format: ${parsed.error.message}`,
      );
    }
    const draft = parsed.data;
    const flagged = !isClean(reviewDraft(draft, context));

    const bodyMd = draftToMarkdown(draft);
    const saved = await db.transaction(async (tx) => {
      const slug = await freeSlug(tx, draft.title, runDate);
      const [post] = await tx
        .insert(posts)
        .values({
          slug,
          title: draft.title.trim(),
          excerpt: draft.excerpt.trim(),
          bodyMd,
          source: "ai",
          status: "draft",
          publishedAt: null,
          readMinutes: readingMinutes(bodyMd),
        })
        .returning({ id: posts.id });

      const [tag] = await tx
        .select({ id: tags.id })
        .from(tags)
        .where(eq(tags.slug, draft.tag));
      if (tag)
        await tx.insert(postTags).values({ postId: post.id, tagId: tag.id });

      await tx
        .update(aiJobs)
        .set({
          postId: post.id,
          model,
          prompt: sent,
          context,
          output: draft,
          state: "drafted",
          error: null,
        })
        .where(eq(aiJobs.id, job.id));
      return { postId: post.id, slug };
    });

    return { status: "drafted", jobId: job.id, ...saved, flagged };
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}
