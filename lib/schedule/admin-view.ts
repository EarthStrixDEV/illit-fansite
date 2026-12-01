// What the admin Schedule screens and API pass around. Types and pure helpers only (no database), so the
// client components can import it.
import type { MemberStatus } from "@/lib/members/admin-view";
import type { EventPhase, EventType } from "./types";

/**
 * One event (a tour stop) as the admin sees it. The show dates are wall-clock days in `timezone`
 * and `startTime` is the shared wall-clock start time there, so the form shows the numbers that were typed.
 */
export type AdminEvent = {
  id: string;
  title: string;
  eventType: EventType;
  /** Rows saved outside the admin may have no city or venue; the form then asks for them. */
  city: string;
  venue: string;
  country: string | null;
  timezone: string;
  /** `YYYY-MM-DD` in `timezone`, earliest first. */
  showDates: string[];
  /** `HH:mm` in `timezone`: the time of the first show. Empty while `timeUnknown` (the stored time is only a placeholder). */
  startTime: string;
  /** Only the day is known: the public pages show the date and "Time to be announced". */
  timeUnknown: boolean;
  ticketUrl: string | null;
  sourceUrl: string | null;
  posterId: string | null;
  posterUrl: string | null;
  isCancelled: boolean;
  status: MemberStatus;
  /** From the last show and the cancelled flag, as of the request. */
  phase: EventPhase;
  updatedAt: string;
};

export type AdminEventList = { items: AdminEvent[] };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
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
] as const;

function parseDay(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return {
    year: y,
    month: MONTHS[m - 1],
    day: d,
    weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()],
  };
}

/**
 * "Thu Jul 23 · 25, 26" for show days in the venue's own calendar, plus the year ("2026", or "2026–2027"
 * when the run crosses new year). Days after the first drop the month while it stays the same.
 */
export function formatShowDays(days: string[]): {
  label: string;
  year: string;
} {
  if (days.length === 0) return { label: "No dates", year: "" };
  const parts = days.map(parseDay);
  const [first, ...rest] = parts;
  let label = `${first.weekday} ${first.month} ${first.day}`;
  if (rest.length) {
    let month = first.month;
    const tail = rest.map((p) => {
      const text = p.month === month ? `${p.day}` : `${p.month} ${p.day}`;
      month = p.month;
      return text;
    });
    label += ` · ${tail.join(", ")}`;
  }
  const lastYear = parts[parts.length - 1].year;
  return {
    label,
    year:
      lastYear === first.year ? `${first.year}` : `${first.year}–${lastYear}`,
  };
}

/** The badge on a list row: cancelled wins, then the publishing state, then when the event is. */
export function eventStatusBadge(e: {
  isCancelled: boolean;
  status: MemberStatus;
  phase: EventPhase;
}): { label: string; tone: "ok" | "warn" | "bad" | "neutral" | "acc" } {
  if (e.isCancelled) return { label: "Cancelled", tone: "bad" };
  if (e.status === "draft") return { label: "Draft", tone: "warn" };
  if (e.status === "archived") return { label: "Archived", tone: "neutral" };
  return e.phase === "past"
    ? { label: "Past", tone: "neutral" }
    : { label: "Upcoming", tone: "acc" };
}
