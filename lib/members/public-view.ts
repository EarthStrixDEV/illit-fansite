// Pure helpers shared by the queries and the components (safe to import in client components).
import type { MemberSummary } from "./public-types";

const FALLBACK_COLOR = "#B8C8FF";
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** The member color goes into inline styles, so anything but `#rrggbb` falls back to a neutral blue. */
export function safeColor(hex: string | null | undefined): string {
  return hex && /^#[0-9a-f]{6}$/i.test(hex) ? hex : FALLBACK_COLOR;
}

/** A picture the site serves itself from `public/images/` (the openly licensed Commons files): no `..`, no query. */
const LOCAL_IMAGE = /^\/images\/[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/**
 * Only http(s) links, or a local `/images/...` path, are rendered; a bad value in the database never becomes a
 * `javascript:` link. Used for media URLs and for outbound links alike.
 */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (LOCAL_IMAGE.test(trimmed) && !trimmed.includes("..")) return trimmed;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

/** Same hue as `hex`, dark and saturated enough for large text on the member's pale tint. */
export function accentDeep(hex: string): string {
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + 360) % 360;
  const l0 = (max + min) / 2;
  const s0 = d === 0 ? 0 : d / (1 - Math.abs(2 * l0 - 1));
  const s = Math.max(s0, 0.55);
  const l = 0.28;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 60
      ? [c, x, 0]
      : h < 120
        ? [x, c, 0]
        : h < 180
          ? [0, c, x]
          : h < 240
            ? [0, x, c]
            : h < 300
              ? [x, 0, c]
              : [c, 0, x];
  return (
    "#" +
    [r1, g1, b1]
      .map((v) =>
        Math.round((v + m) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}

/** `2007-06-26` -> `Jun 26, 2007`. Reads the string, so the viewer's time zone cannot shift the day. */
export function formatDate(iso: string | null): string | null {
  const match = iso && /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return `${MONTHS[Number(match[2]) - 1]} ${Number(match[3])}, ${match[1]}`;
}

/** Every position any member has, sorted, without repeats. */
export function allPositions(members: MemberSummary[]): string[] {
  return [...new Set(members.flatMap((m) => m.positions))].sort((a, b) =>
    a.localeCompare(b),
  );
}

/** `null` means no filter. */
export function filterByPosition(
  members: MemberSummary[],
  position: string | null,
): MemberSummary[] {
  return position
    ? members.filter((m) => m.positions.includes(position))
    : members;
}

export type MemberSort = "order" | "age" | "name";

/** "order" keeps the incoming order, which the query already sorts by `sort_order`. */
export function sortMembers(
  members: MemberSummary[],
  sort: MemberSort,
): MemberSummary[] {
  if (sort === "order") return members;
  const copy = [...members];
  if (sort === "name")
    return copy.sort((a, b) => a.stageName.localeCompare(b.stageName));
  // Oldest first; members without a birth date go last.
  return copy.sort((a, b) =>
    (a.birthDate ?? "9999").localeCompare(b.birthDate ?? "9999"),
  );
}

/** Same shape the CMS allows for a slug (see isKnownTag), so a random URL never reaches the database or the cache. */
export const isMemberSlug = (slug: string) => /^[a-z0-9][a-z0-9-]*$/.test(slug);

/** The members before and after `slug` in the list, wrapping around. Null with fewer than two members. */
export function neighbours(
  members: MemberSummary[],
  slug: string,
): { prev: MemberSummary; next: MemberSummary } | null {
  const i = members.findIndex((m) => m.slug === slug);
  if (i < 0 || members.length < 2) return null;
  return {
    prev: members[(i + members.length - 1) % members.length],
    next: members[(i + 1) % members.length],
  };
}

/** Gradient behind a photo, and the fallback when a member has no image. */
export const memberGradient = (hex: string) =>
  `linear-gradient(165deg, ${hex}, #f6f8ff 130%)`;

/** Chip text for a card: native name and nationality, whichever exist. */
export function cardTag(m: MemberSummary): string | null {
  return [m.nameNative, m.nationality].filter(Boolean).join(" · ") || null;
}
