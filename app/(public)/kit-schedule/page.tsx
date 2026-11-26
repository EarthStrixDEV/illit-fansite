import { notFound } from "next/navigation";
import { ScheduleBoard } from "@/components/schedule/ScheduleBoard";
import { sampleEvents } from "./sample-data";

export const metadata = { title: "Schedule preview", robots: { index: false } };

/**
 * Dev-only preview of /schedule with sample data.
 * `?empty=1` shows the page with no events. `?now=2026-06-10T00:00:00Z` freezes the page's clock
 * (Upcoming/Past and Next up follow it, so screenshots stay the same); without it the real clock is used.
 */
export default async function KitSchedulePage({
  searchParams,
}: {
  searchParams: Promise<{ empty?: string; now?: string }>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const { empty, now } = await searchParams;
  const fixed = now && !Number.isNaN(Date.parse(now)) ? new Date(now) : null;
  return (
    <ScheduleBoard
      events={empty === "1" ? [] : sampleEvents()}
      now={(fixed ?? new Date()).toISOString()}
      live={!fixed}
    />
  );
}
