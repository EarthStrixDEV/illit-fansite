// What the admin Blog screens and API pass around. Types and pure helpers only (no database), so the
// client components, the route handlers and the tests all use the same rules.
import { BANGKOK, dayKeyInZone, timeKeyInZone, zonedToUtc } from "../time";
import {
  reviewDraft,
  type AiContext,
  type AiDraft,
  type ParagraphIssue,
} from "./ai-output";

export const POST_STATUSES = ["draft", "published", "archived"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export const STATUS_LABEL: Record<PostStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

/** `scheduled` is a published post whose `published_at` is still ahead: the database hides it until then. */
export type PostPhase = "draft" | "scheduled" | "published" | "archived";
export type PostSource = "human" | "ai";

export type AdminTag = { slug: string; name: string };
export type AdminMemberOption = { id: string; name: string };

/** A post as the admin API returns it (JSON-safe). */
export type AdminPost = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  bodyMd: string;
  coverId: string | null;
  coverUrl: string | null;
  /** The cover's license; 'todo' means it is hidden on the live site. */
  coverLicense: string | null;
  memberId: string | null;
  /** Tag slugs. */
  tags: string[];
  source: PostSource;
  status: PostStatus;
  /** ISO 8601. */
  publishedAt: string | null;
  readMinutes: number | null;
  phase: PostPhase;
  updatedAt: string;
};

/** The review states of an AI job (`pending` and `failed` never have a draft to review). */
export type ReviewState = "drafted" | "approved" | "rejected";
export type QueueTab = "draft" | "scheduled" | "published" | "rejected";

export const QUEUE_TABS: readonly { tab: QueueTab; label: string }[] = [
  { tab: "draft", label: "Drafts" },
  { tab: "scheduled", label: "Scheduled" },
  { tab: "published", label: "Published" },
  { tab: "rejected", label: "Rejected" },
];

/** One AI job with the post it wrote, the model's output and the facts it was given. */
export type QueueItem = {
  jobId: string;
  /** YYYY-MM-DD */
  runDate: string;
  topic: string | null;
  model: string;
  state: ReviewState;
  tab: QueueTab;
  post: {
    id: string;
    slug: string;
    title: string;
    bodyMd: string;
    source: PostSource;
    status: PostStatus;
    publishedAt: string | null;
    coverUrl: string | null;
    coverLicense: string | null;
  };
  draft: AiDraft;
  context: AiContext;
};

export type RunRow = {
  id: string;
  runDate: string;
  state: string;
  model: string;
  topic: string | null;
  error: string | null;
};

export type AdminBlogData = {
  posts: AdminPost[];
  tags: AdminTag[];
  members: AdminMemberOption[];
  queue: QueueItem[];
  runs: RunRow[];
};

// ---------------------------------------------------------------- status

export function postPhase(
  status: PostStatus,
  publishedAt: string | Date | null,
  now: Date = new Date(),
): PostPhase {
  if (status !== "published") return status;
  return publishedAt && new Date(publishedAt).getTime() > now.getTime()
    ? "scheduled"
    : "published";
}

/** The Queue tab a job belongs in. An approved job is Scheduled until its post's `published_at` passes. */
export function queueTab(
  state: ReviewState,
  postStatus: PostStatus,
  publishedAt: string | Date | null,
  now: Date = new Date(),
): QueueTab {
  if (state === "drafted") return "draft";
  if (state === "rejected") return "rejected";
  return postPhase(postStatus, publishedAt, now) === "scheduled"
    ? "scheduled"
    : "published";
}

export const PHASE_BADGE: Record<
  PostPhase,
  { label: string; tone: "ok" | "warn" | "bad" | "acc" | "neutral" }
> = {
  draft: { label: "Draft", tone: "neutral" },
  scheduled: { label: "Scheduled", tone: "acc" },
  published: { label: "Published", tone: "ok" },
  archived: { label: "Archived", tone: "neutral" },
};

/** The state badge on a queue row and in the review panel. */
export const QUEUE_BADGE: Record<
  QueueTab,
  { label: string; tone: "ok" | "warn" | "bad" | "acc" }
> = {
  draft: { label: "Needs review", tone: "warn" },
  scheduled: { label: "Scheduled", tone: "acc" },
  published: { label: "Published", tone: "ok" },
  rejected: { label: "Rejected", tone: "bad" },
};

/** The run log shows every job state, not only the reviewable ones. */
export function runTone(
  state: string,
): "ok" | "warn" | "bad" | "acc" | "neutral" {
  switch (state) {
    case "approved":
      return "ok";
    case "drafted":
      return "warn";
    case "rejected":
    case "failed":
      return "bad";
    case "pending":
      return "acc";
    default:
      return "neutral";
  }
}

// ---------------------------------------------------------------- body paragraphs

/** Paragraphs of a Markdown body: separated by blank lines, trimmed, empty ones dropped. */
export function splitParagraphs(md: string): string[] {
  return md
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export const joinParagraphs = (paragraphs: string[]): string =>
  paragraphs.join("\n\n");

/** The body without paragraph `index`, or null when there is no such paragraph. */
export function withoutParagraph(md: string, index: number): string | null {
  const paragraphs = splitParagraphs(md);
  if (index < 0 || index >= paragraphs.length) return null;
  return joinParagraphs(paragraphs.filter((_, i) => i !== index));
}

export type BodyParagraph = {
  /** Position in the post body. */
  index: number;
  text: string;
  /**
   * What the review found, or null when the text matches no paragraph the AI wrote: a person edited or added it,
   * so nothing here claims it rests on a source.
   */
  check: null | {
    /** Index into `output.paragraphs`. */
    outIndex: number;
    sourceIds: string[];
    issues: ParagraphIssue[];
  };
};

/**
 * Matches each body paragraph to the AI paragraph with exactly the same text (see `draftToMarkdown`: the body is
 * the paragraphs joined by blank lines). A paragraph the AI wrote with blank lines inside it counts as several
 * body paragraphs that share one review. Each AI paragraph is used once, so a pasted duplicate shows as edited.
 */
export function matchBody(
  bodyMd: string,
  draft: AiDraft,
  context: AiContext,
): BodyParagraph[] {
  const reviews = reviewDraft(draft, context);
  const pool = draft.paragraphs.flatMap((p, outIndex) =>
    splitParagraphs(p.text).map((text) => ({ text, outIndex, used: false })),
  );
  return splitParagraphs(bodyMd).map((text, index) => {
    const hit = pool.find((s) => !s.used && s.text === text);
    if (!hit) return { index, text, check: null };
    hit.used = true;
    return {
      index,
      text,
      check: {
        outIndex: hit.outIndex,
        sourceIds: draft.paragraphs[hit.outIndex].sourceIds,
        issues: reviews[hit.outIndex].issues,
      },
    };
  });
}

export function issueLabel(issue: ParagraphIssue): string {
  switch (issue.kind) {
    case "no_source":
      return "Needs a source";
    case "unknown_source":
      return "Cites an unknown source";
    case "attributed_quote":
      return "Quote attributed to a member";
  }
}

export type ParagraphStatus = {
  tone: "ok" | "warn" | "neutral";
  label: string;
};

/** The badge on a fact-check card. A paragraph with several problems names them all. */
export function paragraphStatus(p: BodyParagraph): ParagraphStatus {
  if (!p.check) return { tone: "neutral", label: "Edited by a human" };
  if (p.check.issues.length === 0) return { tone: "ok", label: "Matched" };
  return {
    tone: "warn",
    label: [...new Set(p.check.issues.map(issueLabel))].join(" · "),
  };
}

export type ReviewCheck = {
  label: string;
  tone: "ok" | "warn" | "neutral";
  /** One character shown in the badge. */
  mark: string;
};

export type BodyReview = {
  paragraphs: BodyParagraph[];
  /** Paragraphs that match an AI paragraph (the ones the guardrails can check). */
  checked: number;
  /** Of those, how many have no issue. */
  clean: number;
  /** Paragraphs still in the body with at least one issue. */
  flagged: number;
  /** Paragraphs a person edited or added. */
  edited: number;
  checks: ReviewCheck[];
};

/**
 * The guardrail checks for the draft as it stands in the post body. Only paragraphs still in the body count:
 * removing a flagged paragraph clears its flag. Pure, so the review screen and the approve API agree.
 */
export function reviewBody(input: {
  bodyMd: string;
  draft: AiDraft;
  context: AiContext;
  source: PostSource;
  cover: { license: string | null } | null;
}): BodyReview {
  const paragraphs = matchBody(input.bodyMd, input.draft, input.context);
  const checkedParas = paragraphs.filter((p) => p.check);
  const flagged = checkedParas.filter((p) => p.check!.issues.length > 0).length;
  const clean = checkedParas.length - flagged;
  const quotes = checkedParas.some((p) =>
    p.check!.issues.some((i) => i.kind === "attributed_quote"),
  );

  const checks: ReviewCheck[] = [
    input.source === "ai"
      ? { label: "“Written by AI” label on post", tone: "ok", mark: "✓" }
      : {
          label: "Not marked as AI-written",
          tone: "warn",
          mark: "!",
        },
    quotes
      ? { label: "A quote is attributed to a member", tone: "warn", mark: "!" }
      : { label: "No quotes attributed to members", tone: "ok", mark: "✓" },
    {
      label: `Facts matched to site data (${clean}/${checkedParas.length})`,
      tone: flagged === 0 ? "ok" : "warn",
      mark: flagged === 0 ? "✓" : "!",
    },
    !input.cover
      ? { label: "No cover image set", tone: "neutral", mark: "–" }
      : hasKnownLicense(input.cover.license)
        ? { label: "Cover image licensed", tone: "ok", mark: "✓" }
        : {
            label: "Cover image license still TODO",
            tone: "warn",
            mark: "!",
          },
  ];

  return {
    paragraphs,
    checked: checkedParas.length,
    clean,
    flagged,
    edited: paragraphs.length - checkedParas.length,
    checks,
  };
}

/** The source titles a draft's paragraphs cite, for the "Sources:" line under the preview. */
export function citedSources(review: BodyReview, context: AiContext): string[] {
  const titles = new Map(context.items.map((i) => [i.id, i.title]));
  const ids = new Set(
    review.paragraphs.flatMap((p) => (p.check ? p.check.sourceIds : [])),
  );
  return [...ids].map((id) => titles.get(id) ?? id);
}

// ---------------------------------------------------------------- publish time

/** Publish times are typed in Bangkok time: the daily draft is written at 09:00 there (02:00 UTC). */
export const PUBLISH_ZONE = BANGKOK;

/** An ISO instant as the value of a `datetime-local` input (Bangkok wall clock), or "". */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  return `${dayKeyInZone(iso, PUBLISH_ZONE)}T${timeKeyInZone(iso, PUBLISH_ZONE)}`;
}

/** A `datetime-local` value (Bangkok wall clock) as an ISO instant, or null when it is blank or not a real time. */
export function fromLocalInput(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(value.trim());
  if (!m) return null;
  try {
    return zonedToUtc(m[1], m[2], PUBLISH_ZONE).toISOString();
  } catch {
    return null;
  }
}

/** The next 09:00 Bangkok time after `now`, as a `datetime-local` value: where the approve form starts. */
export function defaultPublishAt(now: Date = new Date()): string {
  const today = zonedToUtc(
    dayKeyInZone(now, PUBLISH_ZONE),
    "09:00",
    PUBLISH_ZONE,
  );
  const at =
    today.getTime() > now.getTime()
      ? today
      : new Date(today.getTime() + 24 * 3600 * 1000); // Bangkok has no daylight saving time
  return toLocalInput(at.toISOString());
}

/** A cover may be any image whose license is known; 'todo' files are hidden on the live site. */
export const hasKnownLicense = (license: string | null): boolean =>
  license !== null && license !== "todo";
