// When a letter opens, and how that date reads. Pure functions on top of lib/time.ts (no database, safe in client code).
import { BANGKOK, dayKeyInZone, KST, nextAnniversary } from "../time";

/**
 * The instant a letter sealed at `now` opens: the next debut anniversary at 00:00 KST, strictly after `now`.
 * lib/time.ts `nextAnniversary` returns the anniversary midnight itself when `now` is exactly that instant; the
 * database only accepts `open_at > now()`, so the capsule moves on to the following year in that one case.
 * On the anniversary day, once 00:00 KST has passed, the answer is next year's.
 */
export function capsuleOpenAt(debutDate: string, now: Date = new Date()): Date {
  return nextAnniversary(debutDate, new Date(now.getTime() + 1));
}

/** 1 = first anniversary, from the debut year to the year the letter opens (KST). */
export function anniversaryNumber(debutDate: string, openAt: Date): number {
  const debutYear = Number(debutDate.slice(0, 4));
  const openYear = Number(dayKeyInZone(openAt, KST).slice(0, 4));
  return openYear - debutYear;
}

/** 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th", 11 → "11th", 22 → "22nd". */
export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th";
  return `${n}${suffix}`;
}

/** Whole days from `now` until `openAt`, rounded up, never below 0. */
export function daysUntil(openAt: Date | string, now: Date): number {
  const ms = new Date(openAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

/** "Mar 25, 2027" for the calendar day this instant falls on in `zone`. */
export function formatDay(instant: Date | string, zone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(instant));
}

/** "00:00" in `zone` (24-hour clock). */
function formatClock(instant: Date | string, zone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(instant));
}

/** "00:00 KST on Mar 25, 2027, which is Mar 24, 2027, 22:00 in Thailand (ICT)". */
export function openingMoment(openAt: Date | string): string {
  const kst = `${formatClock(openAt, KST)} KST on ${formatDay(openAt, KST)}`;
  const ict = `${formatDay(openAt, BANGKOK)}, ${formatClock(openAt, BANGKOK)}`;
  return `${kst}, which is ${ict} in Thailand (ICT)`;
}
