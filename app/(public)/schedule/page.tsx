import type { Metadata } from "next";
import { ScheduleBoard } from "@/components/schedule/ScheduleBoard";
import { getSchedule } from "@/lib/schedule/public-queries";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const events = await getSchedule();
  const count =
    events.length > 0
      ? `${events.length} ${events.length === 1 ? "tour stop or event" : "tour stops and events"}: `
      : "";
  return pageMetadata({
    title: "Schedule",
    path: "/schedule",
    description: `${count}ILLIT's tours and events with a countdown to the next show, in Korea and Thailand time. Official dates only. An unofficial fan site.`,
  });
}

export default async function SchedulePage() {
  const events = await getSchedule();
  // The page is cached, so this is the time of the last render; the board follows the visitor's clock (`live`).
  return <ScheduleBoard events={events} now={new Date().toISOString()} live />;
}
