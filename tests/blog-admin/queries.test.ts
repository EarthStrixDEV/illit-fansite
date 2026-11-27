import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createPost,
  getPost,
  listPosts,
  listQueue,
  listRuns,
  removeParagraph,
  reviewJob,
  updatePost,
} from "@/lib/blog/admin-queries";
import { savePostSchema } from "@/lib/blog/admin-schema";
import { writeFailure } from "@/lib/blog/admin-http";
import { as, createMigratedDb } from "../db/helpers";
import {
  ADMIN,
  CLEAN_DRAFT,
  COVER_OK,
  COVER_TODO,
  EDITOR,
  FAN,
  FLAGGED_DRAFT,
  jobState,
  MEMBER,
  postRow,
  seedBasics,
  seedJob,
  withUserOn,
} from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});

const run = <T>(
  fn: Parameters<typeof withUserOn<T>>[2],
  user: string | null = EDITOR,
) => withUserOn(pg, user, fn);

const input = (over: Record<string, unknown> = {}) =>
  savePostSchema.parse({
    title: "A human post",
    slug: "a-human-post",
    excerpt: "",
    bodyMd: "First paragraph.\n\nSecond paragraph.",
    coverId: null,
    memberId: null,
    tags: [],
    status: "draft",
    publishedAt: null,
    ...over,
  });

async function ok<T extends { status: string }>(
  result: Promise<T>,
): Promise<Extract<T, { status: "ok" }>> {
  const r = await result;
  expect(r.status).toBe("ok");
  return r as Extract<T, { status: "ok" }>;
}

const SECOND = "A claim with no source at all.";
const FIRST = "Sample Album was released on 2000-01-01.";

describe("createPost", () => {
  it("saves a human post with computed excerpt and reading time, and its tags", async () => {
    const { post } = await ok(
      run((db) =>
        createPost(
          db,
          input({
            slug: "create-basic",
            tags: ["trivia", "fun"],
            memberId: MEMBER,
            coverId: COVER_OK,
          }),
        ),
      ),
    );
    expect(post).toMatchObject({
      slug: "create-basic",
      source: "human",
      status: "draft",
      excerpt: "First paragraph. Second paragraph.",
      readMinutes: 1,
      tags: ["fun", "trivia"],
      memberId: MEMBER,
      coverId: COVER_OK,
      coverUrl: "https://blob.test/ok.webp",
      phase: "draft",
    });
    expect(post.publishedAt).toBeNull();
  });

  it("keeps an excerpt the editor wrote", async () => {
    const { post } = await ok(
      run((db) =>
        createPost(db, input({ slug: "own-excerpt", excerpt: "My own." })),
      ),
    );
    expect(post.excerpt).toBe("My own.");
  });

  it("always writes source 'human', and ignores any source in the input", async () => {
    const parsed = savePostSchema.parse({
      ...input({ slug: "no-ai-source" }),
      source: "ai",
    });
    const { post } = await ok(run((db) => createPost(db, parsed)));
    expect(post.source).toBe("human");
  });

  it("publishes now when a published post has no time", async () => {
    const before = Date.now();
    const { post } = await ok(
      run((db) =>
        createPost(db, input({ slug: "pub-now", status: "published" })),
      ),
    );
    expect(new Date(post.publishedAt!).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    expect(post.phase).toBe("published");
  });

  it("schedules: a published post with a future time is hidden from guests and fans until then", async () => {
    const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    const { post } = await ok(
      run((db) =>
        createPost(
          db,
          input({
            slug: "scheduled-one",
            status: "published",
            publishedAt: future,
          }),
        ),
      ),
    );
    expect(post.phase).toBe("scheduled");
    expect(new Date(post.publishedAt!).toISOString()).toBe(future);

    const visible = (user: string | null) =>
      run(
        async (db) => (await listPosts(db)).some((p) => p.id === post.id),
        user,
      );
    expect(await visible(null)).toBe(false);
    expect(await visible(FAN)).toBe(false);
    expect(await visible(EDITOR)).toBe(true);

    // The same post once its time has passed is public.
    await pg.query(
      "update posts set published_at = now() - interval '1 minute' where id = $1",
      [post.id],
    );
    expect(await visible(FAN)).toBe(true);
  });

  it("maps a taken slug (23505) to a clear 409 message", async () => {
    await ok(run((db) => createPost(db, input({ slug: "taken-slug" }))));
    const err = await run((db) =>
      createPost(db, input({ slug: "taken-slug", title: "Another" })),
    ).catch((e: unknown) => e);
    expect(writeFailure(err)).toEqual({
      status: 409,
      error: "That slug is already used by another post. Pick another.",
    });
  });

  it("refuses a cover with no license, a missing cover and an unknown tag, and writes nothing", async () => {
    const todo = await run((db) =>
      createPost(db, input({ slug: "cover-todo", coverId: COVER_TODO })),
    );
    expect(todo).toMatchObject({
      status: "invalid",
      error: expect.stringMatching(/no license/),
    });
    const gone = await run((db) =>
      createPost(
        db,
        input({
          slug: "cover-gone",
          coverId: "20000000-0000-4000-8000-0000000000ff",
        }),
      ),
    );
    expect(gone).toMatchObject({ status: "invalid" });
    const tag = await run((db) =>
      createPost(db, input({ slug: "tag-bad", tags: ["nope"] })),
    );
    expect(tag).toMatchObject({
      status: "invalid",
      error: "Unknown tag: nope",
    });
    const rows = await pg.query(
      "select 1 from posts where slug in ('cover-todo','cover-gone','tag-bad')",
    );
    expect(rows.rows).toHaveLength(0);
  });

  it("is closed to fans and guests", async () => {
    await expect(
      run((db) => createPost(db, input({ slug: "fan-post" })), FAN),
    ).rejects.toThrow();
    await expect(
      run((db) => createPost(db, input({ slug: "guest-post" })), null),
    ).rejects.toThrow();
    const rows = await pg.query(
      "select 1 from posts where slug in ('fan-post','guest-post')",
    );
    expect(rows.rows).toHaveLength(0);
  });
});

describe("updatePost", () => {
  it("saves every field, replaces tags and reports the old slug when it changes", async () => {
    const { post } = await ok(
      run((db) => createPost(db, input({ slug: "upd-1", tags: ["trivia"] }))),
    );
    const result = await ok(
      run((db) =>
        updatePost(
          db,
          post.id,
          input({
            slug: "upd-1-renamed",
            title: "Renamed",
            bodyMd: "Only one paragraph now.",
            tags: ["fun"],
            status: "published",
            publishedAt: "2026-01-01T00:00:00.000Z",
          }),
        ),
      ),
    );
    expect(result.previousSlug).toBe("upd-1");
    expect(result.post).toMatchObject({
      slug: "upd-1-renamed",
      title: "Renamed",
      tags: ["fun"],
      status: "published",
      publishedAt: "2026-01-01T00:00:00.000Z",
      excerpt: "Only one paragraph now.",
    });
  });

  it("reports no previous slug when the slug is unchanged", async () => {
    const { post } = await ok(
      run((db) => createPost(db, input({ slug: "upd-2" }))),
    );
    const r = await ok(
      run((db) =>
        updatePost(db, post.id, input({ slug: "upd-2", title: "T2" })),
      ),
    );
    expect(r.previousSlug).toBeNull();
  });

  it("fails on a slug that another post has, and keeps the post as it was", async () => {
    await ok(run((db) => createPost(db, input({ slug: "upd-3-a" }))));
    const { post } = await ok(
      run((db) => createPost(db, input({ slug: "upd-3-b" }))),
    );
    const err = await run((db) =>
      updatePost(db, post.id, input({ slug: "upd-3-a", title: "Changed" })),
    ).catch((e: unknown) => e);
    expect(writeFailure(err)?.status).toBe(409);
    expect((await postRow(pg, post.id)).slug).toBe("upd-3-b");
  });

  it("answers not_found for a missing post, and a fan cannot change anything", async () => {
    expect(
      await run((db) =>
        updatePost(db, "50000000-0000-4000-8000-0000000000ee", input()),
      ),
    ).toEqual({ status: "not_found" });
    const { post } = await ok(
      run((db) => createPost(db, input({ slug: "upd-4" }))),
    );
    // A fan cannot even see the draft, so there is nothing to change.
    expect(
      await run(
        (db) =>
          updatePost(db, post.id, input({ slug: "upd-4", title: "Hacked" })),
        FAN,
      ),
    ).toEqual({ status: "not_found" });
    expect((await run((db) => getPost(db, post.id)))!.title).toBe(
      "A human post",
    );
  });

  it("checks the cover's license only when the cover changes", async () => {
    const { post } = await ok(
      run((db) => createPost(db, input({ slug: "upd-5", coverId: COVER_OK }))),
    );
    // The cover later loses its license: an unrelated save still works...
    await pg.query("update media set license = 'todo' where id = $1", [
      COVER_OK,
    ]);
    await ok(
      run((db) =>
        updatePost(
          db,
          post.id,
          input({ slug: "upd-5", coverId: COVER_OK, title: "Still saves" }),
        ),
      ),
    );
    // ...but picking an unlicensed cover is refused.
    expect(
      await run((db) =>
        updatePost(db, post.id, input({ slug: "upd-5", coverId: COVER_TODO })),
      ),
    ).toMatchObject({ status: "invalid" });
    await pg.query("update media set license = 'own' where id = $1", [
      COVER_OK,
    ]);
  });

  it("lets an editor change the text of an AI post but not its status or time", async () => {
    const { postId } = await seedJob(pg, CLEAN_DRAFT, { slug: "ai-edit" });
    await ok(
      run((db) =>
        updatePost(
          db,
          postId,
          input({
            slug: "ai-edit",
            title: "Edited title",
            bodyMd: "Edited body.",
          }),
        ),
      ),
    );
    const blocked = await run((db) =>
      updatePost(
        db,
        postId,
        input({ slug: "ai-edit", status: "published", bodyMd: "Edited body." }),
      ),
    );
    expect(blocked).toMatchObject({
      status: "conflict",
      error: expect.stringMatching(/AI Queue/),
    });
    expect((await postRow(pg, postId)).status).toBe("draft");
    expect((await postRow(pg, postId)).source).toBe("ai");
  });
});

describe("AI queue", () => {
  it("lists drafts with the post, output and context, and skips jobs without a readable draft", async () => {
    const good = await seedJob(pg, CLEAN_DRAFT, { slug: "q-list" });
    const broken = await seedJob(pg, CLEAN_DRAFT, { slug: "q-broken" });
    await pg.query(
      `update ai_jobs set output = '{"title":"x"}'::jsonb where id = $1`,
      [broken.jobId],
    );
    const failed = await seedJob(pg, CLEAN_DRAFT, {
      slug: "q-failed",
      state: "failed",
    });

    const queue = await run((db) => listQueue(db));
    const item = queue.find((q) => q.jobId === good.jobId)!;
    expect(item).toMatchObject({
      state: "drafted",
      tab: "draft",
      topic: "Sample topic",
      post: { slug: "q-list", source: "ai", status: "draft" },
    });
    expect(item.draft.paragraphs).toHaveLength(2);
    expect(queue.some((q) => q.jobId === broken.jobId)).toBe(false);
    expect(queue.some((q) => q.jobId === failed.jobId)).toBe(false);

    // The run log still shows every job, newest run first.
    const runs = await run((db) => listRuns(db));
    expect(runs.map((r) => r.id)).toEqual(
      expect.arrayContaining([good.jobId, broken.jobId, failed.jobId]),
    );
    const dates = runs.map((r) => r.runDate);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("hides the queue and the run log from fans", async () => {
    await seedJob(pg, CLEAN_DRAFT, { slug: "q-fan" });
    expect(await run((db) => listQueue(db), FAN)).toEqual([]);
    expect(await run((db) => listRuns(db), FAN)).toEqual([]);
  });

  describe("approve", () => {
    it("publishes the post at the chosen time and moves the job to approved", async () => {
      const { postId, jobId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "ap-1",
      });
      const at = new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString();
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve", publishedAt: at }),
      );
      expect(result).toMatchObject({
        status: "ok",
        item: { tab: "scheduled" },
      });
      const row = await postRow(pg, postId);
      expect(row.status).toBe("published");
      expect(row.published_at!.toISOString()).toBe(at);
      expect((await jobState(pg, jobId)).state).toBe("approved");
    });

    it("publishes now when no time is given", async () => {
      const { postId, jobId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "ap-2",
      });
      const before = Date.now();
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve" }),
      );
      const row = await postRow(pg, postId);
      expect(row.published_at!.getTime()).toBeGreaterThanOrEqual(before - 1000);
      expect(result).toMatchObject({
        status: "ok",
        item: { tab: "published" },
      });
    });

    it("is blocked while a paragraph in the body still has an open check, and changes nothing", async () => {
      const { postId, jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "ap-3",
      });
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve" }),
      );
      expect(result).toMatchObject({ status: "conflict", code: "flagged" });
      expect((await postRow(pg, postId)).status).toBe("draft");
      expect((await jobState(pg, jobId)).state).toBe("drafted");
    });

    it("goes through when the editor confirms", async () => {
      const { postId, jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "ap-4",
      });
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve", confirmFlagged: true }),
      );
      expect(result.status).toBe("ok");
      expect((await postRow(pg, postId)).status).toBe("published");
      expect((await jobState(pg, jobId)).state).toBe("approved");
    });

    it("goes through without confirming once the flagged paragraph is removed", async () => {
      const { postId, jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "ap-5",
      });
      await ok(
        run((db) => removeParagraph(db, jobId, { index: 1, text: SECOND })),
      );
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve" }),
      );
      expect(result.status).toBe("ok");
      expect((await postRow(pg, postId)).body_md).toBe(FIRST);
    });

    it("does not count a flagged paragraph a person rewrote (it is edited, not source-checked)", async () => {
      const { jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "ap-6",
        bodyMd: `${FIRST}\n\nA person rewrote this one.`,
      });
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "approve" }),
      );
      expect(result.status).toBe("ok");
    });

    it("cannot be repeated, and a reviewed draft cannot be rejected", async () => {
      const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "ap-7" });
      await ok(run((db) => reviewJob(db, jobId, { action: "approve" })));
      expect(
        await run((db) => reviewJob(db, jobId, { action: "approve" })),
      ).toMatchObject({ status: "conflict" });
      expect(
        await run((db) => reviewJob(db, jobId, { action: "reject" })),
      ).toMatchObject({ status: "conflict" });
    });

    it("rolls the post update back with the review when the transaction fails", async () => {
      const { postId, jobId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "ap-8",
      });
      await expect(
        run(async (db) => {
          expect(
            (await reviewJob(db, jobId, { action: "approve" })).status,
          ).toBe("ok");
          throw new Error("a later step failed");
        }),
      ).rejects.toThrow("a later step failed");
      expect((await postRow(pg, postId)).status).toBe("draft");
      expect((await jobState(pg, jobId)).state).toBe("drafted");
    });
  });

  describe("reject", () => {
    it("moves the job to rejected and the post stays a draft", async () => {
      const { postId, jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "rj-1",
      });
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "reject" }),
      );
      expect(result).toMatchObject({ status: "ok", item: { tab: "rejected" } });
      expect((await postRow(pg, postId)).status).toBe("draft");
      expect((await jobState(pg, jobId)).state).toBe("rejected");
    });
  });

  describe("move back to drafts", () => {
    it("puts a scheduled post back to draft and the job back to drafted", async () => {
      const { postId, jobId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "mb-1",
      });
      await ok(
        run((db) =>
          reviewJob(db, jobId, {
            action: "approve",
            publishedAt: new Date(Date.now() + 86_400_000).toISOString(),
          }),
        ),
      );
      const result = await run((db) =>
        reviewJob(db, jobId, { action: "draft" }),
      );
      expect(result).toMatchObject({ status: "ok", item: { tab: "draft" } });
      expect((await postRow(pg, postId)).status).toBe("draft");
      expect((await jobState(pg, jobId)).state).toBe("drafted");
    });

    it("works from rejected too, and refuses a job that is already a draft", async () => {
      const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "mb-2" });
      await ok(run((db) => reviewJob(db, jobId, { action: "reject" })));
      await ok(run((db) => reviewJob(db, jobId, { action: "draft" })));
      expect(
        await run((db) => reviewJob(db, jobId, { action: "draft" })),
      ).toMatchObject({ status: "conflict" });
    });
  });

  describe("who may review", () => {
    it("a fan finds nothing to review, and nothing changes", async () => {
      const { postId, jobId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "who-1",
      });
      expect(
        await run((db) => reviewJob(db, jobId, { action: "approve" }), FAN),
      ).toEqual({ status: "not_found" });
      expect(
        await run(
          (db) => removeParagraph(db, jobId, { index: 0, text: "x" }),
          FAN,
        ),
      ).toEqual({ status: "not_found" });
      expect((await postRow(pg, postId)).status).toBe("draft");
      expect((await jobState(pg, jobId)).state).toBe("drafted");
    });

    it("the review function itself refuses a fan, so no route can bypass the check", async () => {
      const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "who-1b" });
      await expect(
        as(pg, FAN, (tx) =>
          tx.query("select app.review_ai_job($1, 'approved')", [jobId]),
        ),
      ).rejects.toThrow(/editor only/);
      expect((await jobState(pg, jobId)).state).toBe("drafted");
    });

    it("an unknown job is not found, and an admin may review like an editor", async () => {
      expect(
        await run((db) =>
          reviewJob(db, "60000000-0000-4000-8000-0000000000ee", {
            action: "reject",
          }),
        ),
      ).toEqual({ status: "not_found" });
      const { jobId } = await seedJob(pg, CLEAN_DRAFT, { slug: "who-2" });
      expect(
        (await run((db) => reviewJob(db, jobId, { action: "reject" }), ADMIN))
          .status,
      ).toBe("ok");
    });

    it("refuses a job without a post", async () => {
      const { jobId, postId } = await seedJob(pg, CLEAN_DRAFT, {
        slug: "who-3",
      });
      await pg.query("delete from posts where id = $1", [postId]);
      expect(
        await run((db) => reviewJob(db, jobId, { action: "approve" })),
      ).toMatchObject({ status: "conflict" });
    });
  });

  describe("removeParagraph", () => {
    it("cuts the paragraph from the post body only: ai_jobs.output is not touched", async () => {
      const { postId, jobId } = await seedJob(pg, FLAGGED_DRAFT, {
        slug: "rm-1",
      });
      const before = await jobState(pg, jobId);
      const result = await run((db) =>
        removeParagraph(db, jobId, { index: 1, text: SECOND }),
      );
      expect(result.status).toBe("ok");
      const row = await postRow(pg, postId);
      expect(row.body_md).toBe(FIRST);
      expect(row.read_minutes).toBe(1);
      expect((await jobState(pg, jobId)).output).toEqual(before.output);
    });

    it("refuses when the paragraph at that index changed, when it is the last one, or when the job is not a draft", async () => {
      const { jobId } = await seedJob(pg, FLAGGED_DRAFT, { slug: "rm-2" });
      expect(
        await run((db) =>
          removeParagraph(db, jobId, { index: 1, text: "Something else." }),
        ),
      ).toMatchObject({
        status: "conflict",
        error: expect.stringMatching(/changed/),
      });
      expect(
        await run((db) => removeParagraph(db, jobId, { index: 7, text: "x" })),
      ).toMatchObject({ status: "conflict" });
      await ok(
        run((db) => removeParagraph(db, jobId, { index: 1, text: SECOND })),
      );
      expect(
        await run((db) =>
          removeParagraph(db, jobId, { index: 0, text: FIRST }),
        ),
      ).toMatchObject({
        status: "conflict",
        error: expect.stringMatching(/last paragraph/),
      });

      const other = await seedJob(pg, FLAGGED_DRAFT, { slug: "rm-3" });
      await ok(run((db) => reviewJob(db, other.jobId, { action: "reject" })));
      expect(
        await run((db) =>
          removeParagraph(db, other.jobId, { index: 1, text: SECOND }),
        ),
      ).toMatchObject({ status: "conflict" });
    });
  });
});
