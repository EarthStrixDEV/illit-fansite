// The Pages editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import {
  BODY_MAX,
  SLUG_MAX,
  SLUG_RE,
  TITLE_MAX,
  slugify,
  type AdminPage,
  type PageBody,
  type PageStatus,
} from "@/lib/pages/admin-view";

export type PageDraft = {
  title: string;
  slug: string;
  bodyMd: string;
  status: PageStatus;
  /** False while the slug still follows the title. A saved page never has its slug rewritten from the title. */
  slugEdited: boolean;
};

export const emptyDraft = (): PageDraft => ({
  title: "",
  slug: "",
  bodyMd: "",
  status: "draft",
  slugEdited: false,
});

export const toDraft = (page: AdminPage): PageDraft => ({
  title: page.title,
  slug: page.slug,
  bodyMd: page.bodyMd,
  status: page.status,
  slugEdited: true,
});

/** Typing a title fills the slug in until the slug has been edited by hand. */
export function withTitle(draft: PageDraft, title: string): PageDraft {
  return {
    ...draft,
    title,
    slug: draft.slugEdited ? draft.slug : slugify(title),
  };
}

export const withSlug = (draft: PageDraft, slug: string): PageDraft => ({
  ...draft,
  slug,
  slugEdited: true,
});

export const toBody = (draft: PageDraft): PageBody => ({
  title: draft.title.trim(),
  slug: draft.slug.trim(),
  bodyMd: draft.bodyMd,
  status: draft.status,
});

export const isDirty = (a: PageDraft, b: PageDraft): boolean =>
  a.title !== b.title ||
  a.slug !== b.slug ||
  a.bodyMd !== b.bodyMd ||
  a.status !== b.status;

export type DraftErrors = {
  title?: string;
  slug?: string;
  bodyMd?: string;
  /** True when any field has an error. */
  any: boolean;
};

/** The same rules the API applies, so most mistakes are caught before a request. */
export function validate(draft: PageDraft): DraftErrors {
  const errors: DraftErrors = { any: false };
  const title = draft.title.trim();
  const slug = draft.slug.trim();
  if (!title) errors.title = "Title is required";
  else if (title.length > TITLE_MAX) errors.title = "Title is too long";
  if (!slug) errors.slug = "Slug is required";
  else if (slug.length > SLUG_MAX) errors.slug = "Slug is too long";
  else if (!SLUG_RE.test(slug))
    errors.slug = "Use lowercase letters, numbers and single dashes";
  if (draft.bodyMd.length > BODY_MAX)
    errors.bodyMd = `Over the ${BODY_MAX.toLocaleString("en")} character limit by ${(draft.bodyMd.length - BODY_MAX).toLocaleString("en")}`;
  errors.any = Boolean(errors.title || errors.slug || errors.bodyMd);
  return errors;
}

/** "12 Mar 2026" */
export const formatUpdated = (iso: string): string =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
