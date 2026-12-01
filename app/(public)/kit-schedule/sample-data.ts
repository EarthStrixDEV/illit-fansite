// Sample data for the dev-only /kit-schedule preview. The tour stops and dates are the ones on the IllitSchedule
// artboard (Press Start 2026, Glitter Day 2025); every show is set to 18:00 venue time as a placeholder, and the
// source and ticket links are example.com. The three "Sample ..." events exist only to show a far-future countdown
// target, a cancelled event and a music show. Nothing here is real schedule content.
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import type { EventType } from "@/lib/schedule/types";
import { zonedToUtc } from "@/lib/time";

type Stop = {
  title: string;
  type: EventType;
  city: string;
  venue: string;
  /** Venue time zone: the shows are 18:00 here. */
  zone: string;
  dates: string[];
  cancelled?: boolean;
  /** Only the day is known: the page shows the date and "Time to be announced". */
  timeUnknown?: boolean;
};

const STOPS: Stop[] = [
  { title: "Press Start 2026", type: "concert", city: "Hong Kong", venue: "AsiaWorld-Expo Hall 10", zone: "Asia/Hong_Kong", dates: ["2026-08-22"] },
  { title: "Press Start 2026", type: "concert", city: "Tokyo", venue: "Toyota Arena Tokyo", zone: "Asia/Tokyo", dates: ["2026-07-23", "2026-07-25", "2026-07-26"] },
  { title: "Press Start 2026", type: "concert", city: "Hyogo", venue: "GLION ARENA KOBE", zone: "Asia/Tokyo", dates: ["2026-07-18", "2026-07-19"] },
  { title: "Press Start 2026", type: "concert", city: "Fukuoka", venue: "Fukuoka Sunpalace", zone: "Asia/Tokyo", dates: ["2026-06-29", "2026-06-30"] },
  { title: "Press Start 2026", type: "concert", city: "Osaka", venue: "Orix Theater", zone: "Asia/Tokyo", dates: ["2026-06-20", "2026-06-21"] },
  { title: "Press Start 2026", type: "concert", city: "Aichi", venue: "Aichi Prefectural Art Theater", zone: "Asia/Tokyo", dates: ["2026-06-13", "2026-06-14"] },
  { title: "Press Start 2026", type: "concert", city: "Seoul", venue: "TicketLink Live Arena", zone: "Asia/Seoul", dates: ["2026-03-14", "2026-03-15"] },
  { title: "Glitter Day 2025", type: "concert", city: "Seoul", venue: "Olympic Hall", zone: "Asia/Seoul", dates: ["2025-11-08", "2025-11-09"] },
  { title: "Glitter Day 2025", type: "concert", city: "Osaka", venue: "Osaka-jo Hall", zone: "Asia/Tokyo", dates: ["2025-09-03", "2025-09-04"] },
  { title: "Glitter Day 2025", type: "concert", city: "Yokohama", venue: "Pia Arena MM", zone: "Asia/Tokyo", dates: ["2025-08-10", "2025-08-11"] },
  { title: "Glitter Day 2025", type: "concert", city: "Seoul", venue: "Olympic Hall", zone: "Asia/Seoul", dates: ["2025-06-07", "2025-06-08"] },
  // Invented sample events, far in the future so the countdown always has a target.
  { title: "Sample Music Show", type: "broadcast", city: "Seoul", venue: "Sample Studio", zone: "Asia/Seoul", dates: ["2028-03-04"] },
  { title: "Sample Fan Meeting", type: "fanmeet", city: "Bangkok", venue: "Sample Hall", zone: "Asia/Bangkok", dates: ["2028-04-15", "2028-04-16"], cancelled: true },
  { title: "Sample Festival 2028", type: "festival", city: "Seoul", venue: "Sample Park", zone: "Asia/Seoul", dates: ["2028-05-20", "2028-05-21"], timeUnknown: true },
]; // prettier-ignore

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function sampleEvents(): ScheduleEvent[] {
  return STOPS.map((stop) => ({
    id: `sample-${slug(stop.title)}-${slug(stop.city)}-${stop.dates[0]}`,
    title: stop.title,
    eventType: stop.type,
    city: stop.city,
    venue: stop.venue,
    ticketUrl: `https://example.com/tickets/${slug(stop.title)}-${slug(stop.city)}`,
    sourceUrl: `https://example.com/notice/${slug(stop.title)}-${slug(stop.city)}`,
    isCancelled: stop.cancelled ?? false,
    shows: stop.dates
      .map((d) => zonedToUtc(d, "18:00", stop.zone).toISOString())
      .sort(),
    timeUnknown: stop.timeUnknown ?? false,
    timeZone: stop.zone,
  }));
}
