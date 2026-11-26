// Types and pure helpers shared by the admin Members API and screen.
export const MEMBER_STATUSES = ["draft", "published", "archived"] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];

export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export type AdminFact = {
  id: string;
  label: string;
  value: string;
  sourceUrl: string | null;
};

export type Completeness = {
  /** Items filled, out of `total`. */
  filled: number;
  total: 10;
  /** "Ready" at 8 or more. */
  ready: boolean;
};

/** A member as the admin API returns it (JSON-safe), with its facts in order. */
export type AdminMember = {
  id: string;
  slug: string;
  stageName: string;
  nameNative: string | null;
  realName: string | null;
  /** YYYY-MM-DD. */
  birthDate: string | null;
  nationality: string | null;
  position: string[];
  colorHex: string;
  bio: string | null;
  avatarId: string | null;
  avatarUrl: string | null;
  coverId: string | null;
  coverUrl: string | null;
  sortOrder: number;
  status: MemberStatus;
  /** ISO 8601. */
  updatedAt: string;
  facts: AdminFact[];
  completeness: Completeness;
};

export type AdminMemberList = { items: AdminMember[] };

type CompletenessInput = {
  stageName: string;
  nameNative: string | null;
  birthDate: string | null;
  nationality: string | null;
  position: string[];
  realName: string | null;
  bio: string | null;
  avatarId: string | null;
  facts: { sourceUrl: string | null }[];
};

const filledText = (v: string | null | undefined) => !!v?.trim();

export const COMPLETENESS_READY_AT = 8;

/**
 * How much of the profile is filled, out of 10: stage name, native name, birth date, nationality,
 * position, real name, bio, avatar, at least one fact, and every fact sourced.
 * "Every fact sourced" needs at least one fact, so an empty member does not get a free point.
 */
export function completeness(m: CompletenessInput): Completeness {
  const checks = [
    filledText(m.stageName),
    filledText(m.nameNative),
    filledText(m.birthDate),
    filledText(m.nationality),
    m.position.some((p) => p.trim() !== ""),
    filledText(m.realName),
    filledText(m.bio),
    !!m.avatarId,
    m.facts.length > 0,
    m.facts.length > 0 && m.facts.every((f) => filledText(f.sourceUrl)),
  ];
  const filled = checks.filter(Boolean).length;
  return { filled, total: 10, ready: filled >= COMPLETENESS_READY_AT };
}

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

/** `2004-01-15` becomes `Jan 15, 2004`; anything else is returned as is. */
export function formatBirthday(iso: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return iso ?? "—";
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

/** `Yun-ah Kim` becomes `yun-ah-kim`. Letters outside a-z are dropped, so a native-only name gives "". */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const STATUS_LABEL: Record<MemberStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export const STATUS_TONE: Record<MemberStatus, "ok" | "warn" | "neutral"> = {
  published: "ok",
  draft: "warn",
  archived: "neutral",
};

export const FACT_LABEL_SUGGESTIONS = ["Height", "MBTI", "Hobby"] as const;
