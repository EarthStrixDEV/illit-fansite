import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { AiError } from "@/lib/ai";
import { pickTopic } from "@/lib/blog/ai-context";
import { AiDraftSchema, type AiDraft } from "@/lib/blog/ai-output";
import { AiConfigError, runAiBlog, type RunDeps } from "@/lib/blog/ai-run";
import { slugify } from "@/lib/markdown";
import {
  ID,
  NOW,
  RUN_DATE,
  createFixtureDb,
  createTestDb,
  goodDraft,
  resetRuns,
  setSettings,
} from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createFixtureDb();
});
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await resetRuns(pg);
  await setSettings(pg, {});
});

type Generate = RunDeps["generate"];
const run = (generate: Generate, overrides: Partial<RunDeps> = {}) =>
  runAiBlog({
    db: createTestDb(pg),
    generate,
    now: () => NOW,
    resolveModel: () => "test-model",
    ...overrides,
  });
const answering = (draft: AiDraft = goodDraft()) =>
  vi.fn<Generate>(async () => draft);
const throwing = (error: Error) =>
  vi.fn<Generate>(async () => {
    throw error;
  });

const count = async (table: string) =>
  Number(
    (await pg.query<{ n: string }>(`select count(*) n from ${table}`)).rows[0]
      .n,
  );
const jobs = async () =>
  (
    await pg.query<Record<string, unknown>>(
      "select *, run_date::text as run_day from ai_jobs",
    )
  ).rows;

describe("runAiBlog", () => {
  it("drafts a post, links it to the job and stores what the model saw and returned", async () => {
    const generate = answering();
    const result = await run(generate);

    expect(result).toMatchObject({ status: "drafted", flagged: false });
    expect(generate).toHaveBeenCalledOnce();

    const [job] = await jobs();
    expect(job).toMatchObject({
      state: "drafted",
      topic: "schedule",
      model: "test-model",
      error: null,
    });
    expect(job.run_day).toBe("2026-07-20");
    expect(String(job.prompt)).toContain("ADMIN-PROMPT-MARKER");
    expect(String(job.prompt)).toContain(`event:${ID.eventNext}`);
    expect(job.output).toEqual(goodDraft());
    expect(
      (job.context as { items: { id: string }[] }).items.map((i) => i.id),
    ).toEqual([`event:${ID.eventNext}`, "fandom"]);

    const posts = (
      await pg.query<Record<string, unknown>>("select * from posts")
    ).rows;
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      id: job.post_id,
      source: "ai",
      status: "draft",
      published_at: null,
      title: "Test Fan Meeting Is Coming",
      excerpt: "A friendly reminder about the next test event.",
      slug: "test-fan-meeting-is-coming-2026-07-20",
      read_minutes: 1,
    });
    expect(posts[0].body_md).toBe(
      "The Test Fan Meeting is coming up at Test Hall in Seoul.\n\nGLLIT, mark your calendars.",
    );

    const tag = await pg.query(
      "select t.slug from post_tags pt join tags t on t.id = pt.tag_id where pt.post_id = $1",
      [job.post_id],
    );
    expect(tag.rows).toEqual([{ slug: "fun" }]);
  });

  it("runs once per date: a second call makes no job, no model call and no post", async () => {
    const generate = answering();
    expect(await run(generate)).toMatchObject({ status: "drafted" });
    expect(await run(generate)).toEqual({ status: "already_ran" });

    expect(generate).toHaveBeenCalledOnce();
    expect(await count("ai_jobs")).toBe(1);
    expect(await count("posts")).toBe(1);
  });

  it("does not run again after a failed run the same day", async () => {
    expect(await run(throwing(new AiError("api", "503: down")))).toMatchObject({
      status: "failed",
    });
    const generate = answering();
    expect(await run(generate)).toEqual({ status: "already_ran" });
    expect(generate).not.toHaveBeenCalled();
  });

  it("is a no-op when the setting is off: no job row, no model call", async () => {
    await setSettings(pg, { ai_enabled: false });
    const generate = answering();
    expect(await run(generate)).toEqual({ status: "disabled" });
    expect(generate).not.toHaveBeenCalled();
    expect(await count("ai_jobs")).toBe(0);
  });

  it("is off when the setting row is missing", async () => {
    await pg.exec("delete from site_settings");
    expect(await run(answering())).toEqual({ status: "disabled" });
    expect(await count("ai_jobs")).toBe(0);
  });

  it("throws AiConfigError before claiming the day when the model is not configured", async () => {
    await expect(
      run(answering(), {
        resolveModel: () => {
          throw new Error("AI_MODEL is not set");
        },
      }),
    ).rejects.toThrow(AiConfigError);
    expect(await count("ai_jobs")).toBe(0);
  });

  it("fails the job without calling the model when there is no published context", async () => {
    await pg.exec("update events set status = 'draft'");
    onTestFinished(() =>
      pg
        .exec(
          `update events set status = 'published' where id <> '${ID.eventDraft}'`,
        )
        .then(() => undefined),
    );
    const generate = answering();
    const result = await run(generate);

    expect(result).toMatchObject({
      status: "failed",
      error: "No published context to write from",
    });
    expect(generate).not.toHaveBeenCalled();
    const [job] = await jobs();
    expect(job).toMatchObject({
      state: "failed",
      error: "No published context to write from",
      topic: "schedule",
    });
    expect(await count("posts")).toBe(0);
  });

  it("fails the job when the admin enabled no topics", async () => {
    await setSettings(pg, { ai_topics: [] });
    const generate = answering();
    expect(await run(generate)).toMatchObject({
      status: "failed",
      error: "No AI topics are enabled",
    });
    expect(generate).not.toHaveBeenCalled();
  });

  it.each([
    ["refusal", "The model refused to write this post"],
    ["truncated", "The model ran out of tokens before it finished"],
    ["invalid", "The model returned no structured output"],
  ] as const)(
    "a %s from the model fails the job with the error text and no post",
    async (kind, message) => {
      const result = await run(throwing(new AiError(kind, message)));

      expect(result).toMatchObject({ status: "failed", error: message });
      const [job] = await jobs();
      expect(job).toMatchObject({
        state: "failed",
        error: message,
        post_id: null,
      });
      expect(await count("posts")).toBe(0);
      expect(await count("post_tags")).toBe(0);
    },
  );

  it("fails the job on an unexpected error and keeps the message short", async () => {
    const result = await run(throwing(new Error("x".repeat(2000))));
    expect(result.status).toBe("failed");
    const [job] = await jobs();
    expect(job.state).toBe("failed");
    expect(String(job.error).length).toBeLessThanOrEqual(500);
  });

  it("fails the job when the answer does not match the draft format", async () => {
    const generate = vi.fn<Generate>(
      async () =>
        ({
          title: "",
          tag: "nope",
          excerpt: "",
          paragraphs: [],
        }) as unknown as AiDraft,
    );
    expect(await run(generate)).toMatchObject({ status: "failed" });
    expect(await count("posts")).toBe(0);
  });

  it("still saves a draft whose paragraph the checks flag, and says so", async () => {
    const draft = goodDraft({
      paragraphs: [
        {
          text: 'One member said "I love every single one of you so much" at the meeting.',
          sourceIds: [`event:${ID.eventNext}`],
        },
        { text: "Unsupported claim.", sourceIds: [] },
      ],
    });
    const result = await run(answering(draft));

    expect(result).toMatchObject({ status: "drafted", flagged: true });
    const [job] = await jobs();
    expect(job.state).toBe("drafted");
    const [post] = (
      await pg.query<{ body_md: string; status: string }>("select * from posts")
    ).rows;
    expect(post.status).toBe("draft");
    expect(post.body_md).toContain("I love every single one of you so much");
    expect(AiDraftSchema.parse(job.output)).toEqual(draft);
  });

  it("adds a numeric suffix to the slug when the title and date were already used", async () => {
    const base = `${slugify("Test Fan Meeting Is Coming")}-${RUN_DATE}`;
    await pg.query("insert into posts (slug, title) values ($1, 'Existing')", [
      base,
    ]);

    expect(await run(answering())).toMatchObject({
      status: "drafted",
      slug: `${base}-2`,
    });

    await pg.exec("delete from ai_jobs");
    expect(await run(answering())).toMatchObject({
      status: "drafted",
      slug: `${base}-3`,
    });
  });

  it("saves the post without a tag row when the chosen tag does not exist", async () => {
    await pg.exec("delete from tags");
    expect(await run(answering())).toMatchObject({ status: "drafted" });
    expect(await count("posts")).toBe(1);
    expect(await count("post_tags")).toBe(0);
  });

  it("rolls the post back when the job update fails, then marks the job failed", async () => {
    await pg.exec(`
      create function block_drafted() returns trigger language plpgsql as $$
        begin
          if new.state = 'drafted' then raise exception 'blocked for test'; end if;
          return new;
        end $$;
      create trigger block_drafted before update on ai_jobs
        for each row execute function block_drafted();
    `);
    try {
      expect(await run(answering())).toMatchObject({ status: "failed" });
      expect(await count("posts")).toBe(0);
      expect(await count("post_tags")).toBe(0);
      expect((await jobs())[0].state).toBe("failed");
    } finally {
      await pg.exec(
        "drop trigger block_drafted on ai_jobs; drop function block_drafted();",
      );
    }
  });
});

describe("topic rotation", () => {
  const all = [
    "anniversaries",
    "schedule",
    "discography",
    "fan_events",
  ] as const;

  it("walks the enabled topics one per day and repeats after a cycle", () => {
    const days = [
      "2026-07-20",
      "2026-07-21",
      "2026-07-22",
      "2026-07-23",
      "2026-07-24",
    ];
    const picks = days.map((d) => pickTopic(all, d));
    expect(new Set(picks.slice(0, 4)).size).toBe(4);
    expect(picks[4]).toBe(picks[0]);
  });

  it("is the same for the same date whatever order the admin listed the topics in", () => {
    expect(pickTopic(["fan_events", "schedule"], "2026-07-20")).toBe(
      pickTopic(["schedule", "fan_events"], "2026-07-20"),
    );
  });

  it("returns null with no topics and the only topic when one is enabled", () => {
    expect(pickTopic([], "2026-07-20")).toBeNull();
    expect(pickTopic(["discography"], "2026-07-20")).toBe("discography");
  });

  it("stores the picked topic on the job", async () => {
    await setSettings(pg, { ai_topics: ["fan_events", "discography"] });
    await run(answering());
    expect((await jobs())[0].topic).toBe(
      pickTopic(["fan_events", "discography"], RUN_DATE),
    );
  });
});
