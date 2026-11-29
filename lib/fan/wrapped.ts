import { z } from "zod";
import { BANGKOK, dayKeyInZone } from "@/lib/time";

// Fan Club Wrapped (artboard `IllitWrapped`): the snapshot shape and the pure functions that turn it into story slides.
// No server-only imports: the page, the client story component, the image renderer, the cron and the tests share it.
//
// Honest data only. The artboard shows "most played" and "hours streamed", but this site records no streams (the
// `stream_log` activity kind exists in the schema and has no UI) and has no track data per fan, so those cards are NOT
// built. `mission` has no UI either, so it is not counted. What is real: login days, live rooms attended, photocards
// (fan_cards + the "card" activity) and the bias the fan picked (fan_profiles).

/** The first year a Wrapped can exist: the Fan Club went live in 2026. */
export const WRAPPED_FIRST_YEAR = 2026;
/** A percentile among fewer fans than this is noise ("Top 100%" with one fan), so the rank slide is left out. */
export const MIN_FANS_FOR_RANK = 10;
/** The activity kinds a Wrapped counts. Everything else (stream_log, mission) has no real source on this site. */
export const COUNTED_KINDS = ["login", "live_attend", "card"] as const;

const HEX = /^#[0-9a-f]{6}$/i;
const nat = z.number().int().min(0);

export const WrappedData = z.object({
  v: z.literal(1),
  year: z.number().int(),
  /** The fandom's name when the snapshot was built (site setting `fandom.name`). */
  fandomName: z.string().min(1).default("GLLIT"),
  nickname: z.string(),
  /** actions counted for the year */
  score: nat,
  /** 1 = most active; ties share a rank */
  rank: z.number().int().min(1),
  /** fans with at least one counted action that year */
  fans: z.number().int().min(1),
  /** distinct Thai calendar days with at least one counted action */
  activeDays: nat,
  /** days the fan signed in (one login row per day) */
  logins: nat,
  liveAttended: nat,
  /** cards first added to the binder as "have" during the year */
  cardsAdded: nat,
  /** the fan's binder now: published photocards on the site */
  binder: z.object({ have: nat, want: nat, total: nat }),
  bias: z
    .object({
      id: z.string(),
      name: z.string(),
      color: z.string().regex(HEX),
      have: nat,
    })
    .nullable(),
  fandom: z.object({ fans: nat, actions: nat }),
  /** Blob URLs of the rendered 1080x1920 PNGs, one per slide; empty until the cron has rendered them */
  images: z.array(z.string()).default([]),
});
export type WrappedData = z.infer<typeof WrappedData>;

export interface WrappedSlide {
  id: "intro" | "days" | "rank" | "binder" | "bias";
  kicker: string;
  big: string;
  line: string;
  sub: string;
  /** CSS `background` value (gradient) */
  bg: string;
  ink: string;
}

/** Top X% for a 1-based rank among `fans`: rank 1 of 40 is Top 3%, never below 1%. */
export function topPercent(rank: number, fans: number): number {
  if (fans <= 0) return 100;
  return Math.min(100, Math.max(1, Math.ceil((100 * rank) / fans)));
}

export function binderPercent(b: { have: number; total: number }): number {
  return b.total > 0 ? Math.min(100, Math.round((100 * b.have) / b.total)) : 0;
}

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** Mixes `hex` with white: t = 0 keeps the color, t = 1 is white. */
export function lighten(hex: string, t: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) =>
    Math.round(c + (255 - c) * Math.min(1, Math.max(0, t)));
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** The slides a fan actually earned, in artboard order. A slide with no data behind it is left out, never faked. */
export function buildSlides(d: WrappedData): WrappedSlide[] {
  const slides: WrappedSlide[] = [
    {
      id: "intro",
      kicker: `Your ${d.year}`,
      big: String(d.year),
      line: "What a year with ILLIT",
      sub: `Tap through your year as ${d.fandomName}.`,
      bg: "linear-gradient(160deg,#FFB3D1,#FFE66D 55%,#B8C8FF)",
      ink: "#1E1B3A",
    },
  ];

  if (d.activeDays > 0) {
    const parts = [
      d.logins > 0 ? plural(d.logins, "login day") : null,
      d.liveAttended > 0 ? plural(d.liveAttended, "live room") : null,
    ].filter((x): x is string => x !== null);
    slides.push({
      id: "days",
      kicker: "Time with the girls",
      big: String(d.activeDays),
      line: d.activeDays === 1 ? "day you showed up" : "days you showed up",
      sub: parts.length ? parts.join(" · ") : "Every visit counts.",
      bg: "linear-gradient(160deg,#FF4F9A,#4D7CFF)",
      ink: "#FFFFFF",
    });
  }

  if (d.fans >= MIN_FANS_FOR_RANK && d.score > 0) {
    slides.push({
      id: "rank",
      kicker: "Your rank",
      big: `Top ${topPercent(d.rank, d.fans)}%`,
      line: `Of ${d.fandomName} on this site`,
      sub: "Based on logins, live rooms and photocards you added.",
      bg: "linear-gradient(160deg,#1E1B3A,#2F5BE0)",
      ink: "#FFFFFF",
    });
  }

  if (d.binder.total > 0 && d.binder.have + d.binder.want > 0) {
    const fresh =
      d.cardsAdded > 0 ? `${d.cardsAdded} added in ${d.year}` : null;
    const wish =
      d.binder.want > 0
        ? `${d.binder.want} on your wish list`
        : "Nothing left on your wish list";
    slides.push({
      id: "binder",
      kicker: "Your binder",
      big: `${binderPercent(d.binder)}%`,
      line: `${plural(d.binder.have, "card")} collected`,
      sub: [fresh, wish].filter(Boolean).join(" · ") + ".",
      bg: "linear-gradient(160deg,#DDF7F1,#8BE8D4 55%,#B8C8FF)",
      ink: "#1E1B3A",
    });
  }

  if (d.bias) {
    slides.push({
      id: "bias",
      kicker: "Your bias",
      big: d.bias.name,
      line:
        d.bias.have > 0
          ? `${plural(d.bias.have, "card")} in your binder`
          : `Your bias for ${d.year}`,
      sub:
        d.bias.have > 0
          ? `${d.bias.name} was your bias for ${d.year}.`
          : "Collect their cards and they show up here next year.",
      // A member color can be dark: soften it so the dark ink stays readable on the whole card.
      bg: `linear-gradient(160deg,${lighten(d.bias.color, 0.35)},#F6F8FF)`,
      ink: "#1E1B3A",
    });
  }
  return slides;
}

/** Font size (artboard px, 360 wide) for the big number: a stage name is longer than "Top 3%". */
export function bigFontSize(big: string): number {
  return big.length <= 6 ? 76 : big.length <= 9 ? 52 : 36;
}

/** The year on the Thai calendar (the daily limits and the yearly window use Thai time). */
export function currentWrappedYear(now: Date = new Date()): number {
  return Number(dayKeyInZone(now, BANGKOK).slice(0, 4));
}

/** Route param to a year, or null when it is not a 4-digit year in [WRAPPED_FIRST_YEAR, currentYear]. */
export function parseYear(raw: string, currentYear: number): number | null {
  if (!/^\d{4}$/.test(raw)) return null;
  const y = Number(raw);
  return y >= WRAPPED_FIRST_YEAR && y <= currentYear ? y : null;
}

/** Share text for the X intent, built only from what the fan's slides say. */
export function shareText(d: WrappedData): string {
  const rank =
    d.fans >= MIN_FANS_FOR_RANK && d.score > 0
      ? ` I'm in the Top ${topPercent(d.rank, d.fans)}% of ${d.fandomName}.`
      : "";
  return `My ${d.fandomName} Wrapped ${d.year}: ${plural(d.activeDays, "day")} with ILLIT.${rank} #ILLIT #${d.fandomName}`;
}

/**
 * The nickname for the PNG. The image font only covers Latin letters, so a Thai or Korean nickname would print as
 * empty boxes: such a nickname is left off the image (the page still shows it).
 */
export function imageNickname(nickname: string): string | null {
  const name = nickname.trim();
  return /^[ -~ -ɏ]+$/.test(name) ? name : null;
}
