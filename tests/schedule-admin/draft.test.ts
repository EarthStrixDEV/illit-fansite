import { describe, expect, it } from "vitest";
import {
  emptyDraft,
  isDirty,
  newDateRow,
  toBody,
  validate,
  type EventDraft,
} from "@/components/admin/schedule/draft";
import { eventStatusBadge, formatShowDays } from "@/lib/schedule/admin-view";

const filled = (over: Partial<EventDraft> = {}): EventDraft => ({
  ...emptyDraft(),
  title: "Press Start 2026",
  city: "Tokyo",
  venue: "Toyota Arena Tokyo",
  dates: [newDateRow("2026-07-23")],
  startTime: "18:00",
  sourceUrl: "https://example.com/notice/1",
  ...over,
});

describe("formatShowDays", () => {
  it("writes the first day in full and the later days of the same month as numbers", () => {
    expect(formatShowDays(["2026-07-23", "2026-07-25", "2026-07-26"])).toEqual({
      label: "Thu Jul 23 · 25, 26",
      year: "2026",
    });
  });

  it("names the month again when the run crosses into another, and the years when it crosses new year", () => {
    expect(formatShowDays(["2026-07-31", "2026-08-01"]).label).toBe(
      "Fri Jul 31 · Aug 1",
    );
    expect(formatShowDays(["2026-12-31", "2027-01-01"]).year).toBe("2026–2027");
  });

  it("says so when there are no dates", () => {
    expect(formatShowDays([]).label).toBe("No dates");
  });
});

describe("eventStatusBadge", () => {
  it("cancelled wins, then draft and archived, then upcoming or past", () => {
    const e = { isCancelled: false, status: "published" as const };
    expect(
      eventStatusBadge({ ...e, isCancelled: true, phase: "cancelled" }).label,
    ).toBe("Cancelled");
    expect(
      eventStatusBadge({ ...e, status: "draft", phase: "past" }).label,
    ).toBe("Draft");
    expect(
      eventStatusBadge({ ...e, status: "archived", phase: "past" }).label,
    ).toBe("Archived");
    expect(eventStatusBadge({ ...e, phase: "upcoming" }).label).toBe(
      "Upcoming",
    );
    expect(eventStatusBadge({ ...e, phase: "past" }).label).toBe("Past");
  });
});

describe("validate", () => {
  it("lists what is still needed, in form order", () => {
    expect(validate(emptyDraft()).missing).toEqual([
      "event name",
      "city",
      "venue",
      "a show date",
      "start time",
      "official source link",
    ]);
    expect(validate(filled()).missing).toEqual([]);
  });

  it("flags a source that is not a web link, a bad ticket link and a repeated date", () => {
    const repeated = filled({
      dates: [newDateRow("2026-07-23"), newDateRow("2026-07-23")],
      sourceUrl: "see the notice",
      ticketUrl: "tickets",
    });
    const { errors } = validate(repeated);
    expect(errors.sourceUrl).toBeDefined();
    expect(errors.ticketUrl).toBeDefined();
    expect(Object.keys(errors.dates)).toEqual([repeated.dates[1].key]);
    expect(errors.any).toBe(true);
  });

  it("flags a start time that does not exist on one of the show dates", () => {
    const d = filled({
      timezone: "America/New_York",
      startTime: "02:30",
      dates: [newDateRow("2026-03-07"), newDateRow("2026-03-08")],
    });
    expect(validate(d).errors.startTime).toMatch(
      /2026-03-08 02:30 does not exist in America\/New_York/,
    );
  });
});

describe("toBody / isDirty", () => {
  it("sends the dates earliest first and without blank rows", () => {
    const d = filled({
      dates: [
        newDateRow("2026-07-26"),
        newDateRow(""),
        newDateRow("2026-07-23"),
      ],
    });
    expect(toBody(d).showDates).toEqual(["2026-07-23", "2026-07-26"]);
  });

  it("adding an empty date row or reordering the dates is not a change", () => {
    const a = filled({
      dates: [newDateRow("2026-07-23"), newDateRow("2026-07-26")],
    });
    const b = {
      ...a,
      dates: [newDateRow("2026-07-26"), newDateRow("2026-07-23"), newDateRow()],
    };
    expect(isDirty(b, a)).toBe(false);
    expect(isDirty({ ...a, startTime: "19:00" }, a)).toBe(true);
  });
});
