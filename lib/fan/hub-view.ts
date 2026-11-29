// Pure helpers for the Fan Club hub (safe to import in client components): theming, the countdown, day numbers,
// the nickname rule. No React, no database, so the rules are tested on their own.
import {
  BANGKOK,
  dayKeyInZone,
  formatInZone,
  KST,
  nextAnniversary,
} from "../time";
import type {
  HubCountdown,
  HubEra,
  HubMember,
  HubTeaser,
  HubTheme,
} from "./hub-types";

// ---------- Colors and theming ----------

const HEX = /^#[0-9a-f]{6}$/i;

/** Colors go into inline styles, so only `#rrggbb` passes; anything else becomes `fallback`. */
export function safeHex(
  value: string | null | undefined,
  fallback: string,
): string {
  const v = value?.trim();
  return v && HEX.test(v) ? v : fallback;
}

/** Era colors used when an album has none (or none valid), cycled by position so neighbours differ. */
const ERA_FALLBACKS: ReadonlyArray<readonly [string, string]> = [
  ["#FFE3EE", "#FFB3D1"],
  ["#DCE6FF", "#B8C8FF"],
  ["#FFF6C2", "#FFE66D"],
  ["#DDF7F1", "#8BE8D4"],
  ["#EFE4FF", "#E0C4FF"],
];

export function eraColors(
  from: string | null | undefined,
  to: string | null | undefined,
  index: number,
): { from: string; to: string } {
  const [f, t] = ERA_FALLBACKS[index % ERA_FALLBACKS.length];
  return { from: safeHex(from, f), to: safeHex(to, t) };
}

/** Shown only while the site has no published release at all. */
export const FALLBACK_ERA: HubEra = {
  id: "none",
  title: "Fan Club",
  sub: "",
  from: "#FFE3EE",
  to: "#B8C8FF",
};

export type ResolvedTheme = {
  /** The era on the shelf ("Now showing"). */
  era: HubEra;
  /** The picked bias member, only while the mode is "bias". */
  bias: HubMember | null;
  /** Page tint, hero start color, hero end color, accent. */
  tint: string;
  heroFrom: string;
  heroTo: string;
  accent: string;
  label: string;
};

export const DEFAULT_THEME: HubTheme = {
  mode: "era",
  biasId: null,
  eraId: null,
};

/** Bias wins while the mode is "bias" and her member is still published; otherwise the era (default: the newest). */
export function resolveTheme(
  state: HubTheme,
  members: HubMember[],
  eras: HubEra[],
): ResolvedTheme {
  const era =
    eras.find((e) => e.id === state.eraId) ??
    eras[eras.length - 1] ??
    FALLBACK_ERA;
  const bias =
    state.mode === "bias"
      ? (members.find((m) => m.id === state.biasId) ?? null)
      : null;
  return {
    era,
    bias,
    tint: bias ? bias.color : era.from,
    heroFrom: bias ? bias.color : era.from,
    heroTo: era.to,
    accent: bias ? bias.color : era.to,
    label: bias ? `${bias.name}’s color` : `${era.title} era`,
  };
}

/** A guest's saved choice from localStorage. Anything that is not a known member or era is dropped. */
export function parseStoredTheme(
  raw: string | null,
  members: HubMember[],
  eras: HubEra[],
): HubTheme | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<HubTheme> | null;
    if (!v || typeof v !== "object") return null;
    if (v.mode !== "bias" && v.mode !== "era") return null;
    return {
      mode: v.mode,
      biasId: members.some((m) => m.id === v.biasId)
        ? (v.biasId as string)
        : null,
      eraId: eras.some((e) => e.id === v.eraId) ? (v.eraId as string) : null,
    };
  } catch {
    return null;
  }
}

// ---------- Time ----------

/** The remaining time split into days, hours, minutes, seconds. Never negative. */
export function splitRemaining(targetMs: number, nowMs: number) {
  const s = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  return {
    d: Math.floor(s / 86_400),
    h: Math.floor((s % 86_400) / 3600),
    m: Math.floor((s % 3600) / 60),
    s: s % 60,
    done: s === 0,
  };
}

/** Day 1 is the join date itself, counted on the Thai calendar. */
export function dayNumberSince(joinedYmd: string, nowMs: number): number {
  const today = dayKeyInZone(new Date(nowMs), BANGKOK);
  const days = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${joinedYmd}T00:00:00Z`)) /
      86_400_000,
  );
  return Math.max(1, days + 1);
}

/** "Thu, Mar 25, 00:00 KST, which is Wed, Mar 24, 22:00 in Thailand (ICT)." */
export function whenText(targetIso: string): string {
  return `${formatInZone(targetIso, KST, "datetime")} KST, which is ${formatInZone(targetIso, BANGKOK, "datetime")} in Thailand (ICT).`;
}

/** "Mar 25, 2024" for a plain `YYYY-MM-DD` date. Read and printed as UTC, so no time zone shifts the day. */
export function formatDay(ymd: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(`${ymd}T00:00:00Z`));
}

/** A teaser opens at its unlock time; a teaser without one stays locked. */
export function teaserOpen(t: Pick<HubTeaser, "unlockAt">, nowMs: number) {
  return t.unlockAt !== null && Date.parse(t.unlockAt) <= nowMs;
}

export function ordinal(n: number): string {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[(n % 10) as 1 | 2 | 3] ?? "th"}`;
}

/**
 * The hero for a site with no published countdown: the next debut anniversary at 00:00 KST, so the hero is never empty.
 * Null only when `debutDate` is not a real date.
 */
export function anniversaryCountdown(
  debutDate: string,
  fandomName: string,
  now: Date,
): HubCountdown | null {
  let at: Date;
  try {
    at = nextAnniversary(debutDate, now);
  } catch {
    return null;
  }
  const years =
    Number(dayKeyInZone(at, KST).slice(0, 4)) - Number(debutDate.slice(0, 4));
  return {
    id: null,
    title:
      years > 0
        ? `${ordinal(years)} anniversary with ${fandomName}`
        : `${fandomName} anniversary`,
    kind: "fallback",
    targetAt: at.toISOString(),
    teasers: [],
    hasRoom: false,
  };
}

// ---------- Nickname ----------

export const NICKNAME_MAX = 30;

/** Characters, not UTF-16 units: the column checks `char_length`. */
const length = (s: string) => Array.from(s).length;

/** The trimmed nickname, or null when it is empty, longer than 30 characters or has control characters. */
export function cleanNickname(raw: string): string | null {
  const v = raw.trim();
  if (length(v) < 1 || length(v) > NICKNAME_MAX) return null;
  if (/[\u0000-\u001f\u007f]/.test(v)) return null;
  return v;
}
