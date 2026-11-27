import { describe, expect, it } from "vitest";
import {
  AiDraftSchema,
  draftToMarkdown,
  isClean,
  reviewDraft,
  type AiContext,
  type AiDraft,
} from "@/lib/blog/ai-output";

const context: AiContext = {
  generatedAt: "2026-11-27T02:00:00Z",
  items: [
    {
      id: "album:bomb",
      kind: "album",
      title: "bomb",
      facts: [
        "bomb was released on 2025-06-16",
        "The lead track is Do the Dance",
      ],
    },
    {
      id: "event:fan-meet",
      kind: "event",
      title: "Fan meeting",
      facts: ["Starts 2026-12-01"],
    },
  ],
};

const draft = (...paragraphs: AiDraft["paragraphs"]): AiDraft => ({
  title: "T",
  tag: "fun",
  excerpt: "E",
  paragraphs,
});

describe("AiDraftSchema", () => {
  it("accepts a well-formed draft and rejects an unknown tag or no paragraphs", () => {
    expect(
      AiDraftSchema.safeParse(draft({ text: "a", sourceIds: ["x"] })).success,
    ).toBe(true);
    expect(
      AiDraftSchema.safeParse({
        ...draft({ text: "a", sourceIds: [] }),
        tag: "news",
      }).success,
    ).toBe(false);
    expect(
      AiDraftSchema.safeParse({ ...draft(), paragraphs: [] }).success,
    ).toBe(false);
  });
});

describe("draftToMarkdown", () => {
  it("joins the paragraphs with blank lines, in order", () => {
    expect(
      draftToMarkdown(
        draft({ text: " one ", sourceIds: [] }, { text: "two", sourceIds: [] }),
      ),
    ).toBe("one\n\ntwo");
  });
});

describe("reviewDraft", () => {
  it("passes paragraphs that cite known context items", () => {
    const r = reviewDraft(
      draft({ text: "bomb came out in June 2025.", sourceIds: ["album:bomb"] }),
      context,
    );
    expect(isClean(r)).toBe(true);
  });

  it("flags a paragraph with no source and one citing an id that is not in the context", () => {
    const r = reviewDraft(
      draft(
        { text: "Unsourced claim.", sourceIds: [] },
        { text: "Made up source.", sourceIds: ["album:bomb", "album:ghost"] },
      ),
      context,
    );
    expect(r[0].issues).toEqual([{ kind: "no_source" }]);
    expect(r[1].issues).toEqual([
      { kind: "unknown_source", ids: ["album:ghost"] },
    ]);
    expect(isClean(r)).toBe(false);
  });

  it("flags a quote of four or more words that a member is said to have spoken", () => {
    const r = reviewDraft(
      draft({
        text: 'Minju said, "I really love performing for GLLIT every day" at the show.',
        sourceIds: ["event:fan-meet"],
      }),
      context,
    );
    expect(r[0].issues).toEqual([
      {
        kind: "attributed_quote",
        quote: "I really love performing for GLLIT every day",
      },
    ]);
  });

  it("does not flag short titles, quoted facts from the context, or quotes with no speech verb", () => {
    const r = reviewDraft(
      draft(
        {
          text: 'She said "Do the Dance" is the lead.',
          sourceIds: ["album:bomb"],
        },
        {
          text: 'The note reads "The lead track is Do the Dance" on the page.',
          sourceIds: ["album:bomb"],
        },
        {
          text: 'The banner shows "see you at the fan meeting soon" in pink.',
          sourceIds: ["event:fan-meet"],
        },
      ),
      context,
    );
    expect(isClean(r)).toBe(true);
  });
});
