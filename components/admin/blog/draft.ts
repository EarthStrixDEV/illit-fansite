// The post editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import type { PickedImage } from "@/components/admin/members/draft";
import { SLUG_RE, slugify } from "@/lib/members/admin-view";
import type { SavePostBody } from "@/lib/blog/admin-schema";
import {
  fromLocalInput,
  toLocalInput,
  type AdminPost,
  type PostStatus,
} from "@/lib/blog/admin-view";
import { excerptFrom } from "@/lib/blog/text";

export type { PickedImage };

export type PostDraft = {
  title: string;
  slug: string;
  /** False while a new post's slug still follows its title. */
  slugTouched: boolean;
  /** Blank means "use the first lines of the body". */
  excerpt: string;
  bodyMd: string;
  cover: PickedImage | null;
  /** A member id, or "" for no link. */
  memberId: string;
  tags: string[];
  status: PostStatus;
  /** `datetime-local` value in Bangkok time, or "". */
  publishAt: string;
};

export function emptyDraft(): PostDraft {
  return {
    title: "",
    slug: "",
    slugTouched: false,
    excerpt: "",
    bodyMd: "",
    cover: null,
    memberId: "",
    tags: [],
    status: "draft",
    publishAt: "",
  };
}

export function toDraft(post: AdminPost): PostDraft {
  return {
    title: post.title,
    slug: post.slug,
    slugTouched: true,
    // A saved default excerpt goes back to "blank", so it keeps following the body.
    excerpt:
      post.excerpt === null || post.excerpt === excerptFrom(post.bodyMd)
        ? ""
        : post.excerpt,
    bodyMd: post.bodyMd,
    cover:
      post.coverId && post.coverUrl
        ? { id: post.coverId, url: post.coverUrl }
        : null,
    memberId: post.memberId ?? "",
    tags: [...post.tags].sort(),
    status: post.status,
    publishAt: toLocalInput(post.publishedAt),
  };
}

/** The title typed so far becomes the slug, until the editor types a slug of their own. */
export function withTitle(draft: PostDraft, title: string): PostDraft {
  return {
    ...draft,
    title,
    slug: draft.slugTouched ? draft.slug : slugify(title),
  };
}

const FIELDS = [
  "title",
  "slug",
  "excerpt",
  "bodyMd",
  "memberId",
  "status",
  "publishAt",
] as const;

export function isDirty(draft: PostDraft, baseline: PostDraft): boolean {
  return (
    FIELDS.some((f) => draft[f] !== baseline[f]) ||
    (draft.cover?.id ?? null) !== (baseline.cover?.id ?? null) ||
    [...draft.tags].sort().join() !== [...baseline.tags].sort().join()
  );
}

export type DraftErrors = { slug?: string; publishAt?: string; any: boolean };

/** `missing` names the required fields still empty; `errors` are values that are filled in but wrong. */
export function validate(draft: PostDraft): {
  missing: string[];
  errors: DraftErrors;
} {
  const missing: string[] = [];
  if (draft.title.trim() === "") missing.push("title");
  if (draft.slug.trim() === "") missing.push("slug");
  if (draft.status === "published" && draft.bodyMd.trim() === "")
    missing.push("body");

  const errors: DraftErrors = { any: false };
  if (draft.slug.trim() !== "" && !SLUG_RE.test(draft.slug.trim()))
    errors.slug =
      "Use lowercase letters, numbers and single hyphens, like era-recap-2026";
  if (draft.publishAt !== "" && fromLocalInput(draft.publishAt) === null)
    errors.publishAt = "Enter a real date and time";
  errors.any = Boolean(errors.slug || errors.publishAt);
  return { missing, errors };
}

/**
 * What POST and PATCH take. A time left as it was saved is sent back exactly (the field only shows minutes), and a
 * published post with no time is published now. An AI draft keeps the status and time it has: they change only by
 * approving or rejecting it in the AI Queue.
 */
export function toBody(
  draft: PostDraft,
  saved: AdminPost | null,
  now: Date = new Date(),
): SavePostBody {
  const kept = saved?.source === "ai";
  const status = kept ? saved.status : draft.status;
  const typed =
    saved && draft.publishAt === toLocalInput(saved.publishedAt)
      ? saved.publishedAt
      : fromLocalInput(draft.publishAt);
  const publishedAt = kept
    ? saved.publishedAt
    : (typed ?? (status === "published" ? now.toISOString() : null));
  return {
    title: draft.title.trim(),
    slug: draft.slug.trim(),
    excerpt: draft.excerpt,
    bodyMd: draft.bodyMd,
    coverId: draft.cover?.id ?? null,
    memberId: draft.memberId || null,
    tags: draft.tags,
    status,
    publishedAt,
  };
}
