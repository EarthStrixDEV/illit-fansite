import { describe, expect, it } from "vitest";
import { eventPhase, SHOW_LENGTH_MS } from "@/lib/schedule/types";
import {
  BANGKOK,
  dayKeyInZone,
  formatInZone,
  formatKstAndBangkok,
  isValidTimeZone,
  KST,
  nextAnniversary,
  timeKeyInZone,
  zonedToUtc,
} from "@/lib/time";

const iso = (d: Date) => d.toISOString();

describe("zonedToUtc", () => {
  it("converts a Seoul wall clock (no DST) to UTC", () => {
    expect(iso(zonedToUtc("2026-07-25", "18:00", KST))).toBe(
      "2026-07-25T09:00:00.000Z",
    );
    expect(iso(zonedToUtc("2026-03-14", "00:00", KST))).toBe(
      "2026-03-13T15:00:00.000Z",
    );
  });

  it("follows daylight saving time", () => {
    expect(iso(zonedToUtc("2026-07-20", "19:00", "America/New_York"))).toBe(
      "2026-07-20T23:00:00.000Z",
    ); // EDT, -4
    expect(iso(zonedToUtc("2026-01-20", "19:00", "America/New_York"))).toBe(
      "2026-01-21T00:00:00.000Z",
    ); // EST, -5
    expect(iso(zonedToUtc("2026-07-01", "20:00", "Europe/London"))).toBe(
      "2026-07-01T19:00:00.000Z",
    ); // BST, +1
  });

  it("rejects a time that does not exist when clocks go forward", () => {
    expect(() => zonedToUtc("2026-03-08", "02:30", "America/New_York")).toThrow(
      RangeError,
    );
  });

  it("takes the first of a time that happens twice when clocks go back", () => {
    // 01:30 on 2026-11-01 in New York is 05:30Z (EDT) and 06:30Z (EST).
    expect(iso(zonedToUtc("2026-11-01", "01:30", "America/New_York"))).toBe(
      "2026-11-01T05:30:00.000Z",
    );
  });

  it("rejects impossible dates, times and zones", () => {
    for (const [d, t] of [
      ["2026-02-30", "10:00"],
      ["2026-13-01", "10:00"],
      ["2026-07-25", "25:00"],
      ["2026-07-25", "10:60"],
      ["26-07-25", "10:00"],
      ["2026-07-25", "6pm"],
    ]) {
      expect(() => zonedToUtc(d, t, KST), `${d} ${t}`).toThrow(RangeError);
    }
    expect(() => zonedToUtc("2026-07-25", "10:00", "Mars/Olympus")).toThrow(
      RangeError,
    );
  });

  it("round-trips through the day and time keys", () => {
    for (const zone of [
      "Asia/Seoul",
      "Asia/Tokyo",
      "America/Mexico_City",
      "Europe/London",
      "Asia/Hong_Kong",
    ]) {
      const utc = zonedToUtc("2026-08-22", "18:30", zone);
      expect(dayKeyInZone(utc, zone), zone).toBe("2026-08-22");
      expect(timeKeyInZone(utc, zone), zone).toBe("18:30");
    }
  });
});

describe("formatting", () => {
  const instant = "2026-07-25T09:00:00.000Z"; // 18:00 in Seoul, 16:00 in Bangkok

  it("shows the same instant in Korea and Thailand", () => {
    expect(formatInZone(instant, KST, "time")).toBe("18:00");
    expect(formatInZone(instant, BANGKOK, "time")).toBe("16:00");
    expect(formatInZone(instant, KST, "date")).toBe("Sat, Jul 25");
    expect(formatKstAndBangkok(instant).label).toBe(
      "Sat, Jul 25, 18:00 KST · 16:00 ICT",
    );
  });

  it("moves the date when the zones disagree about the day", () => {
    // 20:00Z on Jul 24 is already Jul 25 05:00 in Seoul.
    expect(dayKeyInZone("2026-07-24T20:00:00Z", KST)).toBe("2026-07-25");
    expect(dayKeyInZone("2026-07-24T20:00:00Z", "America/Los_Angeles")).toBe(
      "2026-07-24",
    );
  });

  it("validates zones", () => {
    expect(isValidTimeZone("Asia/Seoul")).toBe(true);
    expect(isValidTimeZone("Nope/Nowhere")).toBe(false);
  });
});

describe("nextAnniversary", () => {
  it("is Mar 25 at 00:00 KST (15:00Z the day before)", () => {
    expect(
      iso(nextAnniversary("2024-03-25", new Date("2026-11-25T00:00:00Z"))),
    ).toBe("2027-03-24T15:00:00.000Z");
  });

  it("is this year's while it is still ahead", () => {
    expect(
      iso(nextAnniversary("2024-03-25", new Date("2026-01-01T00:00:00Z"))),
    ).toBe("2026-03-24T15:00:00.000Z");
  });

  it("is the same instant at exactly midnight and rolls to next year one moment later", () => {
    const at = new Date("2026-03-24T15:00:00.000Z");
    expect(iso(nextAnniversary("2024-03-25", at))).toBe(
      "2026-03-24T15:00:00.000Z",
    );
    expect(iso(nextAnniversary("2024-03-25", new Date(at.getTime() + 1)))).toBe(
      "2027-03-24T15:00:00.000Z",
    );
  });

  it("uses the KST calendar year around New Year", () => {
    // 2026-12-31T16:00Z is already 2027-01-01 in Seoul.
    expect(
      iso(nextAnniversary("2024-03-25", new Date("2026-12-31T16:00:00Z"))),
    ).toBe("2027-03-24T15:00:00.000Z");
  });

  it("rejects a bad debut date", () => {
    expect(() => nextAnniversary("March 25")).toThrow(RangeError);
  });
});

describe("eventPhase", () => {
  const now = new Date("2026-07-25T10:00:00Z");
  const show = (iso: string) => new Date(iso);

  it("is upcoming until the last show is over", () => {
    expect(
      eventPhase(
        {
          isCancelled: false,
          shows: [show("2026-07-23T09:00:00Z"), show("2026-07-26T09:00:00Z")],
        },
        now,
      ),
    ).toBe("upcoming");
    // started an hour ago, still on
    expect(
      eventPhase(
        { isCancelled: false, shows: [show("2026-07-25T09:00:00Z")] },
        now,
      ),
    ).toBe("upcoming");
  });

  it("is past once the last show ended", () => {
    const late = new Date(now.getTime() + SHOW_LENGTH_MS + 1);
    expect(
      eventPhase(
        { isCancelled: false, shows: [show("2026-07-25T10:00:00Z")] },
        late,
      ),
    ).toBe("past");
  });

  it("cancelled wins over everything, and an event with no shows is upcoming", () => {
    expect(
      eventPhase(
        { isCancelled: true, shows: [show("2026-07-26T09:00:00Z")] },
        now,
      ),
    ).toBe("cancelled");
    expect(eventPhase({ isCancelled: false, shows: [] }, now)).toBe("upcoming");
  });
});
