import { z } from "zod";
import { BLOG_TAG_SLUGS } from "./types";

/**
 * One fact the model may use. The context is built from published CMS rows only, so every item is
 * something the site already states. The model must cite items by `id`; it never sees anything else.
 */
export type AiContextItem = {
  id: string;
  kind: "album" | "event" | "member" | "fandom";
  title: string;
  /** Plain statements, one per line, exactly as the CMS holds them. */
  facts: string[];
  url?: string;
};

export type AiContext = {
  generatedAt: string;
  items: AiContextItem[];
};

/** What the model returns. Each paragraph names the context items it rests on. */
export const AiDraftSchema = z.object({
  title: z.string().min(1).max(120),
  tag: z.enum(BLOG_TAG_SLUGS),
  excerpt: z.string().min(1).max(240),
  paragraphs: z
    .array(
      z.object({
        text: z.string().min(1),
        sourceIds: z.array(z.string()),
      }),
    )
    .min(1)
    .max(12),
});
export type AiDraft = z.infer<typeof AiDraftSchema>;

export type ParagraphIssue =
  | { kind: "no_source" }
  | { kind: "unknown_source"; ids: string[] }
  | { kind: "attributed_quote"; quote: string };

export type ParagraphReview = {
  index: number;
  issues: ParagraphIssue[];
};

/** Speech verbs that turn a quoted span into something a member said. English only: the prompt asks for English. */
const SPEECH_VERB =
  /\b(said|says|say|told|tells|wrote|writes|shared|shares|revealed|reveals|added|adds|explained|explains|stated|states|admitted|admits|commented|recalled|recalls|mentioned|mentions|replied|replies|sang|noted|notes|confessed|joked)\b/i;

/** Quoted spans of four or more words: shorter ones are song titles and set phrases, not speech. */
const QUOTE = /["“”]([^"“”]{12,}?)["“”]|「([^」]{8,})」/g;

function wordCount(s: string) {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Checks a draft against the context it was given. Pure and deterministic, so it runs the same in the
 * cron (to decide `drafted` vs flagged) and in the review screen (to show the checks).
 *
 * A paragraph is flagged when it
 *  - cites nothing, or cites an id that is not in the context (the model made the source up);
 *  - quotes four or more words next to a speech verb and the quote is not a title from the context:
 *    the hard rule is no invented member quotes.
 */
export function reviewDraft(
  draft: AiDraft,
  context: AiContext,
): ParagraphReview[] {
  const ids = new Set(context.items.map((i) => i.id));
  const titles = new Set(
    context.items
      .flatMap((i) => [i.title, ...i.facts])
      .map((t) => t.toLowerCase()),
  );
  return draft.paragraphs.map((p, index) => {
    const issues: ParagraphIssue[] = [];
    if (p.sourceIds.length === 0) issues.push({ kind: "no_source" });
    const unknown = p.sourceIds.filter((id) => !ids.has(id));
    if (unknown.length) issues.push({ kind: "unknown_source", ids: unknown });

    if (SPEECH_VERB.test(p.text)) {
      for (const m of p.text.matchAll(QUOTE)) {
        const quote = (m[1] ?? m[2]).trim();
        if (wordCount(quote) >= 4 && !titles.has(quote.toLowerCase())) {
          issues.push({ kind: "attributed_quote", quote });
        }
      }
    }
    return { index, issues };
  });
}

/**
 * The post body for a draft: the paragraphs in order, separated by blank lines (the title is its own column).
 * The review screen relies on this shape to match a body paragraph back to `ai_jobs.output.paragraphs[i]`.
 */
export const draftToMarkdown = (draft: AiDraft): string =>
  draft.paragraphs.map((p) => p.text.trim()).join("\n\n");

/** True when no paragraph has an issue. */
export const isClean = (reviews: ParagraphReview[]) =>
  reviews.every((r) => r.issues.length === 0);
