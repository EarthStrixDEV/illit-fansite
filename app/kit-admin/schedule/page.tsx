import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ScheduleAdmin } from "@/components/admin/schedule/ScheduleAdmin";
import type { AdminEvent } from "@/lib/schedule/admin-view";
import type { EventType } from "@/lib/schedule/types";

export const metadata = {
  title: "Admin schedule preview (dev only)",
  robots: { index: false },
};

// An inline SVG stands in for a Blob image so the preview needs no network.
const poster = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="450" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8be8d4"/><stop offset="1" stop-color="#4d7cff"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
)}`;

function event(
  n: number,
  e: Partial<AdminEvent> &
    Pick<AdminEvent, "title" | "city" | "venue" | "showDates" | "timezone">,
): AdminEvent {
  return {
    id: `40000000-0000-4000-8000-00000000000${n}`,
    eventType: "concert" as EventType,
    country: null,
    startTime: "18:00",
    timeUnknown: false,
    ticketUrl: null,
    sourceUrl: "https://example.com/official-notice",
    posterId: null,
    posterUrl: null,
    isCancelled: false,
    status: "published",
    phase: "upcoming",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...e,
  };
}

const EVENTS: AdminEvent[] = [
  event(1, {
    title: "Sample Tour",
    city: "Hong Kong",
    venue: "Sample Expo Hall",
    showDates: ["2027-08-22"],
    timezone: "Asia/Hong_Kong",
    startTime: "19:00",
    ticketUrl: "https://example.com/tickets",
  }),
  event(2, {
    title: "Sample Tour",
    city: "Tokyo",
    venue: "Sample Arena Tokyo",
    showDates: ["2027-07-23", "2027-07-25", "2027-07-26"],
    timezone: "Asia/Tokyo",
    startTime: "",
    timeUnknown: true,
    posterId: "00000000-0000-4000-8000-0000000000c1",
    posterUrl: poster,
    status: "draft",
  }),
  event(3, {
    title: "Sample Fan Meeting",
    city: "New York",
    venue: "Sample Theater",
    eventType: "fanmeet",
    showDates: ["2027-03-13", "2027-03-14"],
    timezone: "America/New_York",
    startTime: "19:30",
    isCancelled: true,
  }),
  event(4, {
    title: "Sample Tour",
    city: "Seoul",
    venue: "Sample Live Arena",
    showDates: ["2026-03-14", "2026-03-15"],
    timezone: "Asia/Seoul",
    phase: "past",
  }),
  event(5, {
    title: "Sample Showcase",
    city: "Seoul",
    venue: "Sample Hall",
    eventType: "showcase",
    showDates: ["2025-06-07"],
    timezone: "Asia/Seoul",
    sourceUrl: null,
    status: "draft",
    phase: "past",
  }),
  event(6, {
    title: "Sample Festival",
    city: "Bangkok",
    venue: "Sample Park",
    eventType: "festival",
    showDates: ["2025-02-14"],
    timezone: "Asia/Bangkok",
    status: "archived",
    phase: "past",
  }),
];

/** Dev-only preview of the Schedule screen with sample data and a fake user. 404 in production. */
export default function KitAdminSchedulePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <ScheduleAdmin initial={EVENTS} />
    </AdminShell>
  );
}
