// View-model helpers for the notice reader UI (pure: shared by the page, the preview and the tests).
import { BANGKOK, dayKeyInZone, formatInZone, KST } from "@/lib/time";
import { needsCheck, noticeTitle, type NoticeItem } from "./notice-core";

export type Phase = "idle" | "uploading" | "reading" | "done" | "failed";
export type StepState = "todo" | "active" | "done";

export const STEPS = [
  "Read Korean text (OCR)",
  "Translate and pull out dates",
  "Convert KST to Thai time",
] as const;

/**
 * One state per step. The model reads and translates in one call, so those two move together; the time
 * conversion runs after it.
 */
export function stepStates(phase: Phase): [StepState, StepState, StepState] {
  switch (phase) {
    case "uploading":
      return ["active", "todo", "todo"];
    case "reading":
      return ["active", "active", "todo"];
    case "done":
      return ["done", "done", "done"];
    default:
      return ["todo", "todo", "todo"];
  }
}

/** Date tile colours, from the design: pink, lilac, sky; butter for "time not given". */
const TINTS = ["#ffb6d5", "#c9b6ff", "#a8d8ff"];
const TBA_TINT = "#ffe08a";

export type EventView = {
  index: number;
  mon: string;
  day: string;
  titleKo: string;
  title: string;
  kst: string;
  ict: string;
  tint: string;
  check: boolean;
  hasTime: boolean;
};

/** "17:00", or "Sat, Jul 25, 23:30" in Thai time when its date differs from the Korean date. */
function thaiClock(iso: string): string {
  return dayKeyInZone(iso, KST) === dayKeyInZone(iso, BANGKOK)
    ? formatInZone(iso, BANGKOK, "time")
    : formatInZone(iso, BANGKOK, "datetime");
}

export function eventView(item: NoticeItem, index: number): EventView {
  const base = {
    index,
    titleKo: item.title_ko,
    title: noticeTitle(item),
    check: needsCheck(item),
  };
  if (!item.starts_at)
    return {
      ...base,
      mon: "TBA",
      day: "—",
      kst: "TBA",
      ict: "TBA",
      tint: TBA_TINT,
      hasTime: false,
    };
  const at = new Date(item.starts_at);
  return {
    ...base,
    mon: new Intl.DateTimeFormat("en-US", { timeZone: KST, month: "short" })
      .format(at)
      .toUpperCase(),
    day: new Intl.DateTimeFormat("en-US", {
      timeZone: KST,
      day: "numeric",
    }).format(at),
    kst: formatInZone(at, KST, "time"),
    ict: thaiClock(item.starts_at),
    tint: TINTS[index % TINTS.length],
    hasTime: true,
  };
}

export const timedCount = (items: NoticeItem[]) =>
  items.filter((i) => i.starts_at).length;

export const ACCEPT = "image/png,image/jpeg,image/webp";
const OK_TYPES = new Set(ACCEPT.split(","));

/** A quick check in the browser for a friendly message; the server checks the bytes again. */
export function pickError(
  file: { type: string; size: number },
  maxBytes: number,
): string | null {
  if (!OK_TYPES.has(file.type))
    return "Only PNG, JPEG or WebP images can be read.";
  if (file.size === 0 || file.size > maxBytes)
    return "Images must be 8 MB or smaller.";
  return null;
}
