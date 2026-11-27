// Admin Blog queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a
// nested db.transaction() on that connection would COMMIT it early. So a post and its tags, or a post
// update and the job review, are atomic only because the caller runs them in one transaction.
// Every function checks what it needs BEFORE its first write and returns a failure result, so a result that
// is not "ok" never leaves half a change behind (a thrown error rolls everything back).
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { aiJobs, media, members, postTags, posts, tags } from "../db/schema";
import type * as schema from "../db/schema";
import { AiDraftSchema } from "./ai-output";
import {
  AiContextSchema,
  type ReviewInput,
  type SavePost,
} from "./admin-schema";
import {
  postPhase,
  queueTab,
  reviewBody,
  splitParagraphs,
  joinParagraphs,
  type AdminMemberOption,
  type AdminPost,
  type AdminTag,
  type PostSource,
  type QueueItem,
  type ReviewState,
  type RunRow,
} from "./admin-view";
import { excerptFrom, readingMinutes } from "./text";

export type BlogDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const REVIEW_STATES = ["drafted", "approved", "rejected"] as const;

// ---------------------------------------------------------------- posts

/** Posts newest first (by publish time, or creation time while still a draft), each with its tag slugs. `id` limits it to one. */
export async function listPosts(db: BlogDb, id?: string): Promise<AdminPost[]> {
  const rows = await db
    .select({ p: posts, coverUrl: media.url, coverLicense: media.license })
    .from(posts)
    .leftJoin(media, eq(media.id, posts.coverId))
    .where(id ? eq(posts.id, id) : undefined)
    .orderBy(
      desc(sql`coalesce(${posts.publishedAt}, ${posts.createdAt})`),
      desc(posts.id),
    );
  if (rows.length === 0) return [];

  const tagRows = await db
    .select({ postId: postTags.postId, slug: tags.slug })
    .from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId))
    .where(
      inArray(
        postTags.postId,
        rows.map((r) => r.p.id),
      ),
    )
    .orderBy(asc(tags.slug));

  const now = new Date();
  return rows.map(({ p, coverUrl, coverLicense }) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    excerpt: p.excerpt,
    bodyMd: p.bodyMd,
    coverId: p.coverId,
    coverUrl,
    coverLicense,
    memberId: p.memberId,
    tags: tagRows.filter((t) => t.postId === p.id).map((t) => t.slug),
    source: p.source as PostSource,
    status: p.status,
    publishedAt: p.publishedAt?.toISOString() ?? null,
    readMinutes: p.readMinutes,
    phase: postPhase(p.status, p.publishedAt, now),
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export async function getPost(
  db: BlogDb,
  id: string,
): Promise<AdminPost | null> {
  return (await listPosts(db, id))[0] ?? null;
}

export async function listTags(db: BlogDb): Promise<AdminTag[]> {
  return db
    .select({ slug: tags.slug, name: tags.name })
    .from(tags)
    .orderBy(asc(tags.name));
}

export async function listMemberOptions(
  db: BlogDb,
): Promise<AdminMemberOption[]> {
  const rows = await db
    .select({ id: members.id, name: members.stageName })
    .from(members)
    .orderBy(asc(members.sortOrder), asc(members.stageName));
  return rows;
}

export type SaveResult =
  | { status: "ok"; post: AdminPost; previousSlug: string | null }
  | { status: "not_found" }
  /** 400: the input points at something that does not qualify. */
  | { status: "invalid"; error: string }
  /** 409: the post's current state forbids this change. */
  | { status: "conflict"; error: string };

type TagLookup = { ok: true; ids: string[] } | { ok: false; error: string };

async function lookupTags(db: BlogDb, slugs: string[]): Promise<TagLookup> {
  if (slugs.length === 0) return { ok: true, ids: [] };
  const rows = await db
    .select({ id: tags.id, slug: tags.slug })
    .from(tags)
    .where(inArray(tags.slug, slugs));
  const missing = slugs.filter((s) => !rows.some((r) => r.slug === s));
  return missing.length
    ? { ok: false, error: `Unknown tag: ${missing.join(", ")}` }
    : { ok: true, ids: rows.map((r) => r.id) };
}

/** Only a cover with a known license may be used: a 'todo' file stays hidden on the live site. */
async function checkCover(db: BlogDb, coverId: string): Promise<string | null> {
  const [m] = await db
    .select({ license: media.license })
    .from(media)
    .where(eq(media.id, coverId));
  if (!m) return "The chosen cover image no longer exists.";
  if (m.license === "todo")
    return "That image has no license yet. Set its license on the Media page, or pick another.";
  return null;
}

/** Excerpt and reading time follow the body unless the editor wrote an excerpt of their own. */
const derived = (input: SavePost) => ({
  excerpt: input.excerpt ?? (excerptFrom(input.bodyMd) || null),
  readMinutes: readingMinutes(input.bodyMd),
});

/** A published post with no time is published now; a future time keeps it hidden until then. */
const publishTime = (input: SavePost): Date | null =>
  input.publishedAt
    ? new Date(input.publishedAt)
    : input.status === "published"
      ? new Date()
      : null;

async function replaceTags(db: BlogDb, postId: string, tagIds: string[]) {
  await db.delete(postTags).where(eq(postTags.postId, postId));
  if (tagIds.length)
    await db
      .insert(postTags)
      .values(tagIds.map((tagId) => ({ postId, tagId })));
}

/** A new post written here: `source` is always `human` (the AI cron writes the others). */
export async function createPost(
  db: BlogDb,
  input: SavePost,
): Promise<SaveResult> {
  const tagIds = await lookupTags(db, input.tags);
  if (!tagIds.ok) return { status: "invalid", error: tagIds.error };
  if (input.coverId) {
    const error = await checkCover(db, input.coverId);
    if (error) return { status: "invalid", error };
  }

  const [row] = await db
    .insert(posts)
    .values({
      slug: input.slug,
      title: input.title,
      ...derived(input),
      bodyMd: input.bodyMd,
      coverId: input.coverId,
      memberId: input.memberId,
      source: "human",
      status: input.status,
      publishedAt: publishTime(input),
    })
    .returning({ id: posts.id });
  await replaceTags(db, row.id, tagIds.ids);
  return {
    status: "ok",
    post: (await getPost(db, row.id))!,
    previousSlug: null,
  };
}

/**
 * Save every field of a post and replace its tags, in the caller's transaction. The post row is locked first, so
 * two editors saving at once are applied one after the other. An AI draft keeps its status and time: those are
 * decided by approving or rejecting it in the AI Queue (the guardrail checks live there).
 */
export async function updatePost(
  db: BlogDb,
  id: string,
  input: SavePost,
): Promise<SaveResult> {
  const [current] = await db
    .select()
    .from(posts)
    .where(eq(posts.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  if (current.source === "ai") {
    const sameTime =
      (input.publishedAt ? new Date(input.publishedAt).getTime() : null) ===
      (current.publishedAt?.getTime() ?? null);
    if (input.status !== current.status || !sameTime)
      return {
        status: "conflict",
        error:
          "AI drafts are approved, scheduled or rejected in the AI Queue, where the checks run.",
      };
  }

  const tagIds = await lookupTags(db, input.tags);
  if (!tagIds.ok) return { status: "invalid", error: tagIds.error };
  if (input.coverId && input.coverId !== current.coverId) {
    const error = await checkCover(db, input.coverId);
    if (error) return { status: "invalid", error };
  }

  await db
    .update(posts)
    .set({
      slug: input.slug,
      title: input.title,
      ...derived(input),
      bodyMd: input.bodyMd,
      coverId: input.coverId,
      memberId: input.memberId,
      status: input.status,
      publishedAt: publishTime(input),
      updatedAt: sql`now()`,
    })
    .where(eq(posts.id, id));
  await replaceTags(db, id, tagIds.ids);
  return {
    status: "ok",
    post: (await getPost(db, id))!,
    previousSlug: current.slug !== input.slug ? current.slug : null,
  };
}

// ---------------------------------------------------------------- AI queue

/**
 * AI jobs that have a draft (drafted, approved or rejected), newest run first, each with its post, the model's
 * output and the facts it was given. A job whose stored output or context no longer parses is left out here
 * (it still shows in the run log).
 */
async function loadQueue(
  db: BlogDb,
  opts: { jobId?: string; limit?: number } = {},
): Promise<QueueItem[]> {
  const rows = await db
    .select({
      job: aiJobs,
      post: posts,
      coverUrl: media.url,
      coverLicense: media.license,
    })
    .from(aiJobs)
    .innerJoin(posts, eq(posts.id, aiJobs.postId))
    .leftJoin(media, eq(media.id, posts.coverId))
    .where(
      and(
        inArray(aiJobs.state, [...REVIEW_STATES]),
        opts.jobId ? eq(aiJobs.id, opts.jobId) : undefined,
      ),
    )
    .orderBy(desc(aiJobs.runDate))
    .limit(opts.limit ?? 100);

  const now = new Date();
  return rows.flatMap(({ job, post, coverUrl, coverLicense }): QueueItem[] => {
    const draft = AiDraftSchema.safeParse(job.output);
    const context = AiContextSchema.safeParse(job.context);
    if (!draft.success || !context.success) return [];
    const state = job.state as ReviewState;
    return [
      {
        jobId: job.id,
        runDate: job.runDate,
        topic: job.topic,
        model: job.model,
        state,
        tab: queueTab(state, post.status, post.publishedAt, now),
        post: {
          id: post.id,
          slug: post.slug,
          title: post.title,
          bodyMd: post.bodyMd,
          source: post.source as PostSource,
          status: post.status,
          publishedAt: post.publishedAt?.toISOString() ?? null,
          coverUrl,
          coverLicense,
        },
        draft: draft.data,
        context: context.data,
      },
    ];
  });
}

export const listQueue = (db: BlogDb): Promise<QueueItem[]> => loadQueue(db);

/** The run log: every recent job, including the ones that failed or have no draft. */
export async function listRuns(db: BlogDb, limit = 30): Promise<RunRow[]> {
  return db
    .select({
      id: aiJobs.id,
      runDate: aiJobs.runDate,
      state: aiJobs.state,
      model: aiJobs.model,
      topic: aiJobs.topic,
      error: aiJobs.error,
    })
    .from(aiJobs)
    .orderBy(desc(aiJobs.runDate))
    .limit(limit);
}

export type QueueResult =
  | { status: "ok"; item: QueueItem }
  | { status: "not_found" }
  | {
      status: "conflict";
      error: string;
      /** "flagged": approving needs `confirmFlagged` because checks are still open. */
      code?: "flagged";
    };

type Locked =
  { ok: true; item: QueueItem } | { ok: false; result: QueueResult };

/**
 * Finds the job's draft and locks its post. The job row cannot be locked here (editors cannot update `ai_jobs`,
 * and app.review_ai_job locks it itself), so the post row is the lock: a second editor waits for the first, then
 * reads the state the first one left.
 */
async function lockDraft(db: BlogDb, jobId: string): Promise<Locked> {
  const [job] = await db
    .select({ postId: aiJobs.postId })
    .from(aiJobs)
    .where(eq(aiJobs.id, jobId));
  if (!job) return { ok: false, result: { status: "not_found" } };
  if (!job.postId)
    return {
      ok: false,
      result: {
        status: "conflict",
        error: "This job has no post to review.",
      },
    };
  await db
    .select({ id: posts.id })
    .from(posts)
    .where(eq(posts.id, job.postId))
    .for("update");

  const item = (await loadQueue(db, { jobId }))[0];
  if (!item)
    return {
      ok: false,
      result: {
        status: "conflict",
        error: "This job has no readable draft to review.",
      },
    };
  return { ok: true, item };
}

const reviewJobSql = (db: BlogDb, jobId: string, state: ReviewState) =>
  db.execute(sql`select app.review_ai_job(${jobId}::uuid, ${state})`);

/**
 * Approve, reject or move an AI draft back to drafts: the post update and `app.review_ai_job` run in the
 * caller's transaction, so either both happen or neither.
 *  - approve: only a drafted job. Blocked while a paragraph still in the body has an open check, unless the
 *    editor confirmed. Publishes the post at `publishedAt` (now when blank); a future time stays hidden by RLS.
 *  - reject: only a drafted job. The post stays a draft.
 *  - draft: an approved or rejected job. The post goes back to draft.
 */
export async function reviewJob(
  db: BlogDb,
  jobId: string,
  action: ReviewInput,
): Promise<QueueResult> {
  const locked = await lockDraft(db, jobId);
  if (!locked.ok) return locked.result;
  const { item } = locked;
  const reload = async (): Promise<QueueResult> => ({
    status: "ok",
    item: (await loadQueue(db, { jobId }))[0],
  });

  if (action.action === "draft") {
    if (item.state === "drafted")
      return { status: "conflict", error: "This draft is already in Drafts." };
    await db
      .update(posts)
      .set({ status: "draft", updatedAt: sql`now()` })
      .where(eq(posts.id, item.post.id));
    await reviewJobSql(db, jobId, "drafted");
    return reload();
  }

  if (item.state !== "drafted")
    return {
      status: "conflict",
      error: "This draft was already reviewed. Reload the page.",
    };

  if (action.action === "reject") {
    await reviewJobSql(db, jobId, "rejected");
    // The post is a draft already; this only repairs one that was published by hand.
    await db
      .update(posts)
      .set({ status: "draft", updatedAt: sql`now()` })
      .where(and(eq(posts.id, item.post.id), ne(posts.status, "draft")));
    return reload();
  }

  const review = reviewBody({
    bodyMd: item.post.bodyMd,
    draft: item.draft,
    context: item.context,
    source: item.post.source,
    cover: item.post.coverUrl ? { license: item.post.coverLicense } : null,
  });
  if (review.flagged > 0 && !action.confirmFlagged)
    return {
      status: "conflict",
      code: "flagged",
      error: `${review.flagged} ${review.flagged === 1 ? "paragraph still has" : "paragraphs still have"} an open check. Remove ${review.flagged === 1 ? "it" : "them"} or confirm you checked ${review.flagged === 1 ? "it" : "them"} yourself.`,
    };

  await db
    .update(posts)
    .set({
      status: "published",
      publishedAt: action.publishedAt
        ? new Date(action.publishedAt)
        : new Date(),
      updatedAt: sql`now()`,
    })
    .where(eq(posts.id, item.post.id));
  await reviewJobSql(db, jobId, "approved");
  return reload();
}

/**
 * Remove one paragraph from an AI draft's post body (only `posts.body_md` changes; `ai_jobs.output` is never
 * edited). `text` must still be the paragraph at `index`, so a body edited in another tab is not cut blindly.
 */
export async function removeParagraph(
  db: BlogDb,
  jobId: string,
  target: { index: number; text: string },
): Promise<QueueResult> {
  const locked = await lockDraft(db, jobId);
  if (!locked.ok) return locked.result;
  const { item } = locked;

  if (item.state !== "drafted")
    return {
      status: "conflict",
      error: "Only a draft that is still in Drafts can be edited.",
    };
  const paragraphs = splitParagraphs(item.post.bodyMd);
  if (paragraphs[target.index] !== target.text.trim())
    return {
      status: "conflict",
      error: "The draft changed since you opened it. Reload and try again.",
    };
  if (paragraphs.length === 1)
    return {
      status: "conflict",
      error:
        "That is the last paragraph. Reject the draft instead of emptying it.",
    };

  const bodyMd = joinParagraphs(
    paragraphs.filter((_, i) => i !== target.index),
  );
  await db
    .update(posts)
    .set({
      bodyMd,
      readMinutes: readingMinutes(bodyMd),
      updatedAt: sql`now()`,
    })
    .where(eq(posts.id, item.post.id));
  return { status: "ok", item: (await loadQueue(db, { jobId }))[0] };
}
