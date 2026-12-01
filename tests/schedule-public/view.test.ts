import { describe, expect, it } from "vitest";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import {
  dateBlock,
  eventDays,
  filterEvents,
  groupByMonth,
  initialCalendarDay,
  monthGrid,
  nextUpcomingShow,
  shiftDay,
  shiftMonth,
  typeOptions,
  yourTimeLabel,
} from "@/lib/schedule/public-view";

const HOUR = 3600_000;
let n = 0;
/** An event whose shows are given as ISO instants. */
const event = (over: Partial<ScheduleEvent> & { shows: string[] }) =>
  ({
    id: `e${++n}`,
    title: `Event ${n}`,
    eventType: "concert",
    city: null,
    venue: null,
    ticketUrl: null,
    sourceUrl: "https://example.com/n",
    isCancelled: false,
    timeUnknown: false,
    timeZone: "Asia/Seoul",
    ...over,
  }) satisfies ScheduleEvent;

// 18:00 KST is 09:00 UTC.
const kst18 = (day: string) => `${day}T09:00:00.000Z`;

const NOW = new Date("2026-07-20T00:00:00Z");

describe("eventDays and dateBlock", () => {
  it("lists distinct Korea days, even when two shows fall on one day", () => {
    const e = event({
      shows: [kst18("2026-07-23"), "2026-07-23T11:00:00.000Z"],
    });
    expect(eventDays(e)).toEqual(["2026-07-23"]);
  });

  it("shows a day range from the first to the last show day, skipping a gap day", () => {
    const e = event({
      shows: [kst18("2026-07-23"), kst18("2026-07-25"), kst18("2026-07-26")],
    });
    expect(dateBlock(e)).toEqual({ month: "Jul", day: "23–26", weekday: null });
  });

  it("shows a single day with its weekday", () => {
    expect(dateBlock(event({ shows: [kst18("2026-08-22")] }))).toEqual({
      month: "Aug",
      day: "22",
      weekday: "Sat",
    });
  });

  it("names both months when a stop crosses a month end", () => {
    const e = event({ shows: [kst18("2026-07-31"), kst18("2026-08-02")] });
    expect(dateBlock(e)).toEqual({
      month: "Jul–Aug",
      day: "31–2",
      weekday: null,
    });
  });

  it("uses the Korea date, not the UTC date, for a show just after midnight in Korea", () => {
    // 00:30 KST on Aug 1 is 15:30 UTC on Jul 31.
    const e = event({ shows: ["2026-07-31T15:30:00.000Z"] });
    expect(eventDays(e)).toEqual(["2026-08-01"]);
    expect(dateBlock(e).month).toBe("Aug");
  });

  it("keeps a 23:30 KST show on its Korea day (the Thai and UTC clocks are earlier that day)", () => {
    // 23:30 KST Jul 31 = 21:30 ICT Jul 31 = 14:30 UTC Jul 31.
    const e = event({ shows: ["2026-07-31T14:30:00.000Z"] });
    expect(eventDays(e)).toEqual(["2026-07-31"]);
  });
});

describe("groupByMonth", () => {
  const jun = event({ title: "June", shows: [kst18("2026-06-13")] });
  const julA = event({ title: "July A", shows: [kst18("2026-07-18")] });
  const julB = event({ title: "July B", shows: [kst18("2026-07-23")] });
  const cross = event({
    title: "Crosses",
    shows: [kst18("2026-07-31"), kst18("2026-08-02")],
  });
  const lateJul = event({
    title: "Just past midnight",
    // 00:30 KST Aug 1 = 15:30 UTC Jul 31: August in Korea.
    shows: ["2026-07-31T15:30:00.000Z"],
  });

  it("groups by the Korea month of the first show, soonest first", () => {
    const groups = groupByMonth([julB, jun, julA], "asc");
    expect(groups.map((g) => [g.label, g.events.map((e) => e.title)])).toEqual([
      ["June 2026", ["June"]],
      ["July 2026", ["July A", "July B"]],
    ]);
  });

  it("can put the latest month and event first", () => {
    const groups = groupByMonth([julB, jun, julA], "desc");
    expect(groups.map((g) => g.key)).toEqual(["2026-07", "2026-06"]);
    expect(groups[0].events.map((e) => e.title)).toEqual(["July B", "July A"]);
  });

  it("files a stop that crosses a month end under the month it starts in", () => {
    const groups = groupByMonth([cross], "asc");
    expect(groups.map((g) => g.key)).toEqual(["2026-07"]);
  });

  it("files a show just after midnight in Korea under the Korea month, not the UTC month", () => {
    expect(groupByMonth([lateJul], "asc").map((g) => g.key)).toEqual([
      "2026-08",
    ]);
  });

  it("returns no groups for no events", () => {
    expect(groupByMonth([], "asc")).toEqual([]);
  });
});

describe("filterEvents", () => {
  const past = event({ shows: [kst18("2026-06-01")] });
  const upcoming = event({ shows: [kst18("2026-08-01")] });
  const cancelledFuture = event({
    shows: [kst18("2026-09-01")],
    isCancelled: true,
  });
  const cancelledPast = event({
    shows: [kst18("2026-05-01")],
    isCancelled: true,
  });
  const fan = event({ shows: [kst18("2026-08-05")], eventType: "fanmeet" });
  const all = [past, upcoming, cancelledFuture, cancelledPast, fan];
  const f = (when: "all" | "upcoming" | "past", type = "all" as const) =>
    filterEvents(all, { when, type }, NOW);

  it("All keeps everything", () => {
    expect(f("all")).toHaveLength(5);
  });

  it("Upcoming and Past split by time, and a cancelled event stays under the one its dates fall in", () => {
    expect(f("upcoming")).toEqual([upcoming, cancelledFuture, fan]);
    expect(f("past")).toEqual([past, cancelledPast]);
  });

  it("filters by event type, combined with When", () => {
    expect(filterEvents(all, { when: "all", type: "fanmeet" }, NOW)).toEqual([
      fan,
    ]);
    expect(filterEvents(all, { when: "past", type: "fanmeet" }, NOW)).toEqual(
      [],
    );
  });

  it("counts an event as upcoming until its last show is over", () => {
    const tonight = event({ shows: ["2026-07-19T22:00:00.000Z"] }); // 2h before NOW
    expect(
      filterEvents([tonight], { when: "upcoming", type: "all" }, NOW),
    ).toEqual([tonight]);
    const later = new Date(NOW.getTime() + 8 * HOUR);
    expect(
      filterEvents([tonight], { when: "past", type: "all" }, later),
    ).toEqual([tonight]);
  });
});

describe("typeOptions", () => {
  it("lists only the types in the data, in the site's order, with labels", () => {
    const events = [
      event({ shows: [kst18("2026-08-01")], eventType: "festival" }),
      event({ shows: [kst18("2026-08-02")], eventType: "concert" }),
      event({ shows: [kst18("2026-08-03")], eventType: "concert" }),
    ];
    expect(typeOptions(events)).toEqual([
      { value: "concert", label: "Concert" },
      { value: "festival", label: "Festival" },
    ]);
    expect(typeOptions([])).toEqual([]);
  });
});

describe("nextUpcomingShow", () => {
  it("picks the earliest show that has not started, across events", () => {
    const a = event({ shows: [kst18("2026-07-10"), kst18("2026-07-25")] });
    const b = event({ shows: [kst18("2026-07-22"), kst18("2026-07-23")] });
    expect(nextUpcomingShow([a, b], NOW)).toEqual({
      event: b,
      show: kst18("2026-07-22"),
    });
  });

  it("skips a show that already started in an event that is still on", () => {
    const e = event({
      shows: ["2026-07-19T23:00:00.000Z", kst18("2026-07-25")],
    });
    expect(nextUpcomingShow([e], NOW)?.show).toBe(kst18("2026-07-25"));
  });

  it("ignores cancelled and finished events", () => {
    const cancelled = event({
      shows: [kst18("2026-07-21")],
      isCancelled: true,
    });
    const over = event({ shows: [kst18("2026-06-01")] });
    expect(nextUpcomingShow([cancelled, over], NOW)).toBeNull();
    const real = event({ shows: [kst18("2026-09-01")] });
    expect(nextUpcomingShow([cancelled, over, real], NOW)?.event).toBe(real);
  });

  it("returns null when there is nothing", () => {
    expect(nextUpcomingShow([], NOW)).toBeNull();
  });
});

describe("yourTimeLabel", () => {
  const iso = "2026-07-25T09:00:00.000Z";

  it("is null for Korea, Thailand and an unknown or missing zone", () => {
    expect(yourTimeLabel(iso, "Asia/Seoul")).toBeNull();
    expect(yourTimeLabel(iso, "Asia/Bangkok")).toBeNull();
    expect(yourTimeLabel(iso, "Not/AZone")).toBeNull();
    expect(yourTimeLabel(iso, null)).toBeNull();
  });

  it("shows the visitor's own time and zone otherwise", () => {
    expect(yourTimeLabel(iso, "America/New_York")).toBe(
      "Sat, Jul 25, 05:00 · America/New York",
    );
  });
});

describe("monthGrid", () => {
  it("builds full Sunday-first weeks around the month", () => {
    const grid = monthGrid([], "2026-07"); // Jul 1, 2026 is a Wednesday
    expect(grid.every((w) => w.length === 7)).toBe(true);
    expect(grid).toHaveLength(5);
    expect(grid[0].map((d) => [d.day, d.inMonth])).toEqual([
      [28, false],
      [29, false],
      [30, false],
      [1, true],
      [2, true],
      [3, true],
      [4, true],
    ]);
    expect(grid[4].map((d) => d.key)).toEqual([
      "2026-07-26",
      "2026-07-27",
      "2026-07-28",
      "2026-07-29",
      "2026-07-30",
      "2026-07-31",
      "2026-08-01",
    ]);
  });

  it("needs six weeks when the month starts late in the week", () => {
    expect(monthGrid([], "2026-08")).toHaveLength(6); // Aug 1, 2026 is a Saturday
  });

  it("marks every show day of a multi-day stop, with the event on each", () => {
    const e = event({
      shows: [kst18("2026-07-23"), kst18("2026-07-25"), kst18("2026-07-26")],
    });
    const days = monthGrid([e], "2026-07").flat();
    const withEvents = days.filter((d) => d.events.length).map((d) => d.key);
    expect(withEvents).toEqual(["2026-07-23", "2026-07-25", "2026-07-26"]);
    expect(days.find((d) => d.key === "2026-07-24")!.events).toEqual([]);
  });

  it("puts an event on both days when a stop crosses a month end, each in its own month's grid", () => {
    const e = event({ shows: [kst18("2026-07-31"), kst18("2026-08-01")] });
    const jul = monthGrid([e], "2026-07").flat();
    const aug = monthGrid([e], "2026-08").flat();
    expect(jul.find((d) => d.key === "2026-07-31")!.events).toEqual([e]);
    // Aug 1 is shown in the July grid as a greyed neighbour: no events there.
    expect(jul.find((d) => d.key === "2026-08-01")!.events).toEqual([]);
    expect(aug.find((d) => d.key === "2026-08-01")!.events).toEqual([e]);
  });

  it("places a show just after midnight in Korea on the Korea day", () => {
    // 15:30 UTC Jul 31 is 00:30 KST Aug 1.
    const e = event({ shows: ["2026-07-31T15:30:00.000Z"] });
    const aug = monthGrid([e], "2026-08").flat();
    expect(aug.filter((d) => d.events.length).map((d) => d.key)).toEqual([
      "2026-08-01",
    ]);
    const jul = monthGrid([e], "2026-07").flat();
    expect(jul.find((d) => d.key === "2026-07-31")!.events).toEqual([]);
  });

  it("lists two events that share a day, earliest first", () => {
    const early = event({ title: "A", shows: ["2026-07-23T03:00:00.000Z"] });
    const late = event({ title: "B", shows: ["2026-07-23T10:00:00.000Z"] });
    const day = monthGrid([late, early], "2026-07")
      .flat()
      .find((d) => d.key === "2026-07-23")!;
    expect(day.events.map((e) => e.title)).toEqual(["A", "B"]);
  });
});

describe("calendar navigation", () => {
  it("moves by days across month and year ends", () => {
    expect(shiftDay("2026-07-31", 1)).toBe("2026-08-01");
    expect(shiftDay("2026-01-01", -1)).toBe("2025-12-31");
    expect(shiftDay("2026-07-23", 7)).toBe("2026-07-30");
  });

  it("moves by months, clamping to the shorter month's last day", () => {
    expect(shiftMonth("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftMonth("2026-03-31", -1)).toBe("2026-02-28");
    expect(shiftMonth("2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftMonth("2026-01-15", -1)).toBe("2025-12-15");
  });

  it("opens on the next show's Korea day, else the last show day, else today in Korea", () => {
    const e = event({ shows: [kst18("2026-07-25")] });
    expect(initialCalendarDay([e], NOW)).toBe("2026-07-25");
    const old = event({ shows: [kst18("2026-05-02")] });
    expect(initialCalendarDay([old], NOW)).toBe("2026-05-02");
    expect(initialCalendarDay([], NOW)).toBe("2026-07-20");
  });
});
