// Events that only have a day ("Time to be announced"): the pages show the venue's date and never the stored
// placeholder time, and nothing counts down to it.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EventItem } from "@/components/schedule/EventItem";
import { NextUp } from "@/components/schedule/NextUp";
import { ScheduleBoard } from "@/components/schedule/ScheduleBoard";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import {
  dateBlock,
  eventDays,
  initialCalendarDay,
  monthGrid,
  nextUpcomingShow,
} from "@/lib/schedule/public-view";
import { zonedToUtc } from "@/lib/time";

let n = 0;
const make = (over: Partial<ScheduleEvent> & { shows: string[] }) =>
  ({
    id: `e${++n}`,
    title: `Event ${n}`,
    eventType: "concert",
    city: "Somewhere",
    venue: null,
    ticketUrl: null,
    sourceUrl: "https://example.com/n",
    isCancelled: false,
    timeUnknown: false,
    timeZone: "Asia/Seoul",
    ...over,
  }) satisfies ScheduleEvent;

/** A day-only event as the importer stores it: 18:00 at the venue is the placeholder. */
const dayOnly = (day: string, timeZone: string, title = "Day only") =>
  make({
    title,
    timeUnknown: true,
    timeZone,
    shows: [zonedToUtc(day, "18:00", timeZone).toISOString()],
  });
/** A normal event with a real 20:30 KST show. */
const timed = (day: string, title = "With time") =>
  make({
    title,
    shows: [zonedToUtc(day, "20:30", "Asia/Seoul").toISOString()],
  });

const NOW = new Date("2026-07-20T00:00:00Z");
const TIME_IN_TEXT = /\d{1,2}:\d{2}|KST|ICT/;
const text = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

describe("the day of a time-unknown event", () => {
  // 18:00 in Los Angeles on Aug 15 is Aug 16, 10:00 in Korea: the placeholder lands on another Korea day.
  const la = dayOnly("2026-08-15", "America/Los_Angeles");

  it("is the venue's date, not the Korea date of the placeholder instant", () => {
    expect(la.shows).toEqual(["2026-08-16T01:00:00.000Z"]);
    expect(eventDays(la)).toEqual(["2026-08-15"]);
    expect(dateBlock(la)).toEqual({ month: "Aug", day: "15", weekday: "Sat" });
  });

  it("puts the event on its own calendar day and opens the calendar there", () => {
    const august = monthGrid([la], "2026-08")
      .flat()
      .filter((d) => d.events.length > 0)
      .map((d) => d.key);
    expect(august).toEqual(["2026-08-15"]);
    expect(initialCalendarDay([la], NOW)).toBe("2026-08-15");
  });

  it("a timed event still lands on its Korea day", () => {
    // 20:30 KST is 11:30 UTC, the same day in Korea.
    expect(eventDays(timed("2026-08-15"))).toEqual(["2026-08-15"]);
  });
});

describe("nextUpcomingShow with a time-unknown event", () => {
  const la = dayOnly("2026-08-15", "America/Los_Angeles");
  const later = timed("2026-09-01");

  it("picks it when its day is the soonest", () => {
    expect(nextUpcomingShow([later, la], NOW)?.event).toBe(la);
  });

  it("keeps it as next for the whole day, even after the stored 18:00 has passed", () => {
    // 2026-08-16T05:00Z is Aug 15, 22:00 in Los Angeles: placeholder passed, the day is not over.
    const evening = new Date("2026-08-16T05:00:00Z");
    expect(nextUpcomingShow([later, la], evening)?.event).toBe(la);
    // Aug 16, 01:00 in Los Angeles: the day is over.
    const after = new Date("2026-08-16T08:00:00Z");
    expect(nextUpcomingShow([later, la], after)?.event).toBe(later);
  });

  it("a timed show that has started is no longer next", () => {
    const started = new Date(later.shows[0]).getTime() + 1000;
    expect(nextUpcomingShow([later], new Date(started))).toBeNull();
  });
});

describe("what the page shows", () => {
  const la = dayOnly("2026-08-15", "America/Los_Angeles", "Los Angeles stop");
  const seoul = timed("2026-09-01", "Seoul stop");

  it("a time-unknown card has the date and the note, and no time in any zone", () => {
    const html = renderToStaticMarkup(<EventItem event={la} now={NOW} />);
    const plain = text(html);
    expect(plain).toContain("Sat, Aug 15");
    expect(plain).toContain("Time to be announced");
    expect(plain).not.toMatch(TIME_IN_TEXT);
    expect(plain).not.toContain("Your time");
    // The <time> element carries the day, not the placeholder instant.
    expect(html).toContain('dateTime="2026-08-15"');
    expect(html).not.toContain("2026-08-16T01:00");
  });

  it("a normal card still shows Korea and Thailand time", () => {
    const html = renderToStaticMarkup(<EventItem event={seoul} now={NOW} />);
    expect(text(html)).toContain("Tue, Sep 1, 20:30 KST · 18:30 ICT");
    expect(text(html)).not.toContain("Time to be announced");
    expect(html).toContain('dateTime="2026-09-01T11:30:00.000Z"');
  });

  it("the Next up card for a time-unknown event shows its date and has no countdown", () => {
    const html = renderToStaticMarkup(
      <NextUp next={{ event: la, show: la.shows[0] }} />,
    );
    expect(text(html)).toContain("Sat, Aug 15");
    expect(text(html)).toContain("Time to be announced");
    expect(text(html)).not.toMatch(TIME_IN_TEXT);
    expect(html).not.toContain('role="timer"');
  });

  it("the Next up card for a normal event keeps its countdown", () => {
    const html = renderToStaticMarkup(
      <NextUp next={{ event: seoul, show: seoul.shows[0] }} />,
    );
    expect(html).toContain('role="timer"');
    expect(text(html)).toContain("20:30 KST");
  });

  it("the whole board mixes both kinds correctly", () => {
    const html = renderToStaticMarkup(
      <ScheduleBoard events={[la, seoul]} now={NOW.toISOString()} />,
    );
    const plain = text(html);
    // The soonest is the day-only event: next up without a countdown.
    expect(html).not.toContain('role="timer"');
    expect(plain).toContain("Time to be announced");
    expect(plain).toContain("Tue, Sep 1, 20:30 KST · 18:30 ICT");
    // Exactly one time line (the normal event's), nothing for the day-only one.
    expect(plain.match(/\d{1,2}:\d{2} KST/g)).toHaveLength(1);
  });
});
