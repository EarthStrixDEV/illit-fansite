// Types and pure helpers shared by the admin Pages API and screen.
import {
  MEMBER_STATUSES,
  SLUG_RE,
  STATUS_LABEL,
  STATUS_TONE,
} from "@/lib/members/admin-view";

export { MEMBER_STATUSES as PAGE_STATUSES, SLUG_RE, STATUS_LABEL, STATUS_TONE };
export type PageStatus = (typeof MEMBER_STATUSES)[number];

export const BODY_MAX = 50_000;
export const TITLE_MAX = 200;
export const SLUG_MAX = 80;

/** The slug the public About page reads. */
export const ABOUT_SLUG = "about";

/** A page as the admin API returns it (JSON-safe). */
export type AdminPage = {
  id: string;
  slug: string;
  title: string;
  bodyMd: string;
  status: PageStatus;
  /** ISO timestamp. */
  updatedAt: string;
};

export type AdminPageList = { items: AdminPage[] };

/** What the editor sends. */
export type PageBody = {
  slug: string;
  title: string;
  bodyMd: string;
  status: PageStatus;
};

/** "About us!" -> "about-us". Empty when nothing usable is left. */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

/** True when the markdown has something that looks like a raw HTML tag, which the site shows as plain text. */
export function hasRawHtml(markdown: string): boolean {
  // Fenced and inline code is shown as code on purpose, so it does not count.
  const withoutCode = markdown
    .replace(/(```|~~~)[\s\S]*?(\1|$)/g, "")
    .replace(/`[^`\n]*`/g, "");
  return /<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^<>]*)?\/?>|<!--/.test(withoutCode);
}
