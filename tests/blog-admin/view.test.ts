import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  withTitle,
  type PostDraft,
} from "@/components/admin/blog/draft";
import { savePostSchema } from "@/lib/blog/admin-schema";
import {
  citedSources,
  defaultPublishAt,
  fromLocalInput,
  matchBody,
  paragraphStatus,
  postPhase,
  queueTab,
  reviewBody,
  splitParagraphs,
  toLocalInput,
  withoutParagraph,
  type AdminPost,
} from "@/lib/blog/admin-view";
import { CLEAN_DRAFT, CONTEXT, FLAGGED_DRAFT } from "./helpers";

const body = (d = CLEAN_DRAFT) => d.paragraphs.map((p) => p.text).join("\n\n");
const review = (bodyMd: string, d = FLAGGED_DRAFT, over = {}) =>
  reviewBody({
    bodyMd,
    draft: d,
    context: CONTEXT,
    source: "ai",
    cover: null,
    ...over,
  });

describe("splitParagraphs", () => {
  it("splits on blank lines, trims, drops empties and reads Windows line endings", () => {
    expect(splitParagraphs("a\r\n\r\n b \n\n\n\nc\n")).toEqual(["a", "b", "c"]);
    expect(splitParagraphs("")).toEqual([]);
    expect(splitParagraphs("one\nstill one")).toEqual(["one\nstill one"]);
  });

  it("withoutParagraph removes one by position and rejects a bad position", () => {
    expect(withoutParagraph("a\n\nb\n\nc", 1)).toBe("a\n\nc");
    expect(withoutParagraph("a", 3)).toBeNull();
    expect(withoutParagraph("a", -1)).toBeNull();
  });
});

describe("matchBody", () => {
  it("matches each body paragraph to the AI paragraph with the same text, in any order", () => {
    const [first, second] = matchBody(
      FLAGGED_DRAFT.paragraphs
        .map((p) => p.text)
        .reverse()
        .join("\n\n"),
      FLAGGED_DRAFT,
      CONTEXT,
    );
    expect(first.check).toMatchObject({
      outIndex: 1,
      issues: [{ kind: "no_source" }],
    });
    expect(second.check).toMatchObject({ outIndex: 0, issues: [] });
  });

  it("treats text that matches nothing as edited by a human, with no check", () => {
    const [p] = matchBody("A person wrote this.", FLAGGED_DRAFT, CONTEXT);
    expect(p.check).toBeNull();
    expect(paragraphStatus(p)).toEqual({
      tone: "neutral",
      label: "Edited by a human",
    });
  });

  it("uses each AI paragraph once: a pasted duplicate is edited, not checked again", () => {
    const text = CLEAN_DRAFT.paragraphs[0].text;
    const ps = matchBody(`${text}\n\n${text}`, CLEAN_DRAFT, CONTEXT);
    expect(ps[0].check).not.toBeNull();
    expect(ps[1].check).toBeNull();
  });

  it("gives every part of an AI paragraph that holds blank lines the same review", () => {
    const draft = {
      ...CLEAN_DRAFT,
      paragraphs: [{ text: "Part one.\n\nPart two.", sourceIds: [] }],
    };
    const ps = matchBody("Part one.\n\nPart two.", draft, CONTEXT);
    expect(ps.map((p) => p.check?.issues.length)).toEqual([1, 1]);
  });

  it("matches despite trailing spaces, as draftToMarkdown trims", () => {
    const draft = {
      ...CLEAN_DRAFT,
      paragraphs: [{ text: "  padded  ", sourceIds: ["album:sample"] }],
    };
    expect(matchBody("padded", draft, CONTEXT)[0].check).not.toBeNull();
  });
});

describe("reviewBody", () => {
  it("is clean for a sourced draft and names the four guardrails", () => {
    const r = review(body(), CLEAN_DRAFT);
    expect(r).toMatchObject({ checked: 2, clean: 2, flagged: 0, edited: 0 });
    expect(r.checks.map((c) => [c.label, c.tone])).toEqual([
      ["“Written by AI” label on post", "ok"],
      ["No quotes attributed to members", "ok"],
      ["Facts matched to site data (2/2)", "ok"],
      ["No cover image set", "neutral"],
    ]);
  });

  it("flags a paragraph without a source and counts it", () => {
    const r = review(body(FLAGGED_DRAFT));
    expect(r).toMatchObject({ checked: 2, clean: 1, flagged: 1 });
    expect(r.checks[2]).toMatchObject({
      label: "Facts matched to site data (1/2)",
      tone: "warn",
    });
    expect(paragraphStatus(r.paragraphs[1])).toEqual({
      tone: "warn",
      label: "Needs a source",
    });
  });

  it("a removed flagged paragraph no longer counts", () => {
    const r = review(FLAGGED_DRAFT.paragraphs[0].text);
    expect(r).toMatchObject({ checked: 1, clean: 1, flagged: 0 });
  });

  it("a rewritten flagged paragraph is edited, so it is not flagged", () => {
    const r = review(`${FLAGGED_DRAFT.paragraphs[0].text}\n\nMy own sentence.`);
    expect(r).toMatchObject({ flagged: 0, edited: 1, checked: 1 });
  });

  it("names every problem of a paragraph, an unknown source and an attributed quote", () => {
    const draft = {
      ...CLEAN_DRAFT,
      paragraphs: [
        {
          text: 'The member said "this exact quote has many words" today.',
          sourceIds: ["album:not-there"],
        },
      ],
    };
    const r = review(draft.paragraphs[0].text, draft);
    expect(r.flagged).toBe(1);
    expect(paragraphStatus(r.paragraphs[0]).label).toBe(
      "Cites an unknown source · Quote attributed to a member",
    );
    expect(r.checks[1]).toMatchObject({
      label: "A quote is attributed to a member",
      tone: "warn",
    });
  });

  it("checks the cover's license and the AI label", () => {
    expect(
      review(body(), CLEAN_DRAFT, { cover: { license: "own" } }).checks[3],
    ).toMatchObject({ label: "Cover image licensed", tone: "ok" });
    expect(
      review(body(), CLEAN_DRAFT, { cover: { license: "todo" } }).checks[3],
    ).toMatchObject({ tone: "warn" });
    expect(
      review(body(), CLEAN_DRAFT, { source: "human" }).checks[0].tone,
    ).toBe("warn");
  });

  it("lists the source titles a body cites", () => {
    expect(citedSources(review(body(), CLEAN_DRAFT), CONTEXT)).toEqual([
      "Sample Album",
    ]);
    const unknown = {
      ...CLEAN_DRAFT,
      paragraphs: [{ text: "x", sourceIds: ["event:nope"] }],
    };
    expect(citedSources(review("x", unknown), CONTEXT)).toEqual(["event:nope"]);
  });
});

describe("status and tabs", () => {
  const now = new Date("2026-11-27T00:00:00Z");
  it("a published post with a future time is scheduled", () => {
    expect(postPhase("published", "2026-11-28T00:00:00Z", now)).toBe(
      "scheduled",
    );
    expect(postPhase("published", "2026-11-26T00:00:00Z", now)).toBe(
      "published",
    );
    expect(postPhase("published", null, now)).toBe("published");
    expect(postPhase("draft", "2030-01-01T00:00:00Z", now)).toBe("draft");
    expect(postPhase("archived", null, now)).toBe("archived");
  });

  it("an approved job is Scheduled until its time passes", () => {
    expect(queueTab("drafted", "draft", null, now)).toBe("draft");
    expect(queueTab("rejected", "draft", null, now)).toBe("rejected");
    expect(queueTab("approved", "published", "2026-11-28T00:00:00Z", now)).toBe(
      "scheduled",
    );
    expect(queueTab("approved", "published", "2026-11-26T00:00:00Z", now)).toBe(
      "published",
    );
  });
});

describe("publish time", () => {
  it("reads and writes Bangkok wall-clock time", () => {
    expect(fromLocalInput("2026-10-25T09:00")).toBe("2026-10-25T02:00:00.000Z");
    expect(toLocalInput("2026-10-25T02:00:00.000Z")).toBe("2026-10-25T09:00");
    expect(toLocalInput(null)).toBe("");
  });

  it("rejects blanks and times that are not real", () => {
    expect(fromLocalInput("")).toBeNull();
    expect(fromLocalInput("2026-02-30T09:00")).toBeNull();
    expect(fromLocalInput("2026-10-25")).toBeNull();
  });

  it("defaults to the next 09:00 in Bangkok", () => {
    // 08:00 Bangkok on Nov 27 -> the same day at 09:00; 10:00 -> the next day.
    expect(defaultPublishAt(new Date("2026-11-27T01:00:00Z"))).toBe(
      "2026-11-27T09:00",
    );
    expect(defaultPublishAt(new Date("2026-11-27T03:00:00Z"))).toBe(
      "2026-11-28T09:00",
    );
  });
});

const saved = (over: Partial<AdminPost> = {}): AdminPost => ({
  id: "50000000-0000-4000-8000-000000000001",
  slug: "a-post",
  title: "A post",
  excerpt: "Body text.",
  bodyMd: "Body text.",
  coverId: null,
  coverUrl: null,
  coverLicense: null,
  memberId: null,
  tags: ["trivia", "fun"],
  source: "human",
  status: "draft",
  publishedAt: null,
  readMinutes: 1,
  phase: "draft",
  updatedAt: "2026-11-27T00:00:00.000Z",
  ...over,
});

describe("post draft", () => {
  const filled = (over: Partial<PostDraft> = {}): PostDraft => ({
    ...emptyDraft(),
    title: "A post",
    slug: "a-post",
    ...over,
  });

  it("the slug follows the title until the editor types one", () => {
    const d = withTitle(emptyDraft(), "Era Recap 2026!");
    expect(d.slug).toBe("era-recap-2026");
    expect(
      withTitle({ ...d, slug: "mine", slugTouched: true }, "New title").slug,
    ).toBe("mine");
  });

  it("names what is missing and what is wrong", () => {
    expect(validate(emptyDraft()).missing).toEqual(["title", "slug"]);
    expect(validate(filled({ status: "published" })).missing).toEqual(["body"]);
    expect(validate(filled({ slug: "Bad Slug" })).errors.slug).toMatch(
      /lowercase/,
    );
    expect(
      validate(filled({ publishAt: "2026-02-30T09:00" })).errors.publishAt,
    ).toBeDefined();
    expect(validate(filled()).errors.any).toBe(false);
  });

  it("a saved default excerpt goes back to blank, so it keeps following the body", () => {
    expect(toDraft(saved()).excerpt).toBe("");
    expect(toDraft(saved({ excerpt: "Mine." })).excerpt).toBe("Mine.");
    expect(toDraft(saved({ excerpt: null })).excerpt).toBe("");
  });

  it("is dirty only when something changed (tag order does not count)", () => {
    const base = toDraft(saved());
    expect(isDirty({ ...base, tags: [...base.tags].reverse() }, base)).toBe(
      false,
    );
    expect(isDirty({ ...base, title: "Other" }, base)).toBe(true);
    expect(isDirty({ ...base, cover: { id: "c", url: "u" } }, base)).toBe(true);
    expect(isDirty({ ...base, tags: ["fun"] }, base)).toBe(true);
  });

  it("builds a body the API accepts, and publishes now when a published post has no time", () => {
    const now = new Date("2026-11-27T05:00:00Z");
    const out = toBody(
      filled({ status: "published", bodyMd: "Hi" }),
      null,
      now,
    );
    expect(out).toMatchObject({
      status: "published",
      publishedAt: "2026-11-27T05:00:00.000Z",
      memberId: null,
      coverId: null,
    });
    expect(savePostSchema.safeParse(out).success).toBe(true);
    expect(toBody(filled(), null, now).publishedAt).toBeNull();
  });

  it("sends a time left as it was saved back exactly, seconds included", () => {
    const s = saved({
      status: "published",
      publishedAt: "2026-11-27T02:00:30.123Z",
      phase: "published",
    });
    expect(toBody(toDraft(s), s).publishedAt).toBe("2026-11-27T02:00:30.123Z");
    const moved = { ...toDraft(s), publishAt: "2026-12-01T09:00" };
    expect(toBody(moved, s).publishedAt).toBe("2026-12-01T02:00:00.000Z");
  });

  it("keeps an AI draft's status and time whatever the form says", () => {
    const s = saved({ source: "ai", status: "draft", publishedAt: null });
    const d = {
      ...toDraft(s),
      status: "published" as const,
      publishAt: "2030-01-01T09:00",
    };
    expect(toBody(d, s)).toMatchObject({ status: "draft", publishedAt: null });
  });
});

describe("save rules", () => {
  const base = {
    title: "T",
    slug: "t",
    excerpt: "",
    bodyMd: "b",
    coverId: null,
    memberId: null,
    tags: ["trivia", "trivia"],
    status: "draft",
    publishedAt: null,
  };

  it("de-duplicates tags, turns a blank excerpt into null and trims", () => {
    const r = savePostSchema.parse({ ...base, title: "  T  ", excerpt: "  " });
    expect(r).toMatchObject({ title: "T", excerpt: null, tags: ["trivia"] });
  });

  it("rejects a bad slug, a bad time, too many tags and an empty published body", () => {
    expect(savePostSchema.safeParse({ ...base, slug: "A B" }).success).toBe(
      false,
    );
    expect(
      savePostSchema.safeParse({ ...base, publishedAt: "soon" }).success,
    ).toBe(false);
    expect(
      savePostSchema.safeParse({
        ...base,
        tags: Array.from({ length: 9 }, (_, i) => `t${i}`),
      }).success,
    ).toBe(false);
    expect(
      savePostSchema.safeParse({ ...base, status: "published", bodyMd: " " })
        .success,
    ).toBe(false);
    expect(
      savePostSchema.safeParse({
        ...base,
        publishedAt: "2026-11-27T02:00:00+07:00",
      }).success,
    ).toBe(true);
  });
});
