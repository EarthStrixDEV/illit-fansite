import { describe, expect, it } from "vitest";
import {
  anniversaryNumber,
  capsuleOpenAt,
  daysUntil,
  formatDay,
  openingMoment,
  ordinal,
} from "@/lib/fan/capsule-open";
import { BANGKOK, KST } from "@/lib/time";

const DEBUT = "2024-03-25";
// Mar 25 00:00 KST is Mar 24 15:00 UTC.
const at = (iso: string) => new Date(iso);

describe("capsuleOpenAt", () => {
  it("is the coming Mar 25, 00:00 KST for a letter sealed any time before it", () => {
    expect(capsuleOpenAt(DEBUT, at("2026-11-29T05:00:00Z")).toISOString()).toBe(
      "2027-03-24T15:00:00.000Z",
    );
    expect(capsuleOpenAt(DEBUT, at("2027-01-01T00:00:00Z")).toISOString()).toBe(
      "2027-03-24T15:00:00.000Z",
    );
  });

  it("on the anniversary itself, a letter sealed before 00:00 KST opens at that midnight", () => {
    // 23:59:59 KST on Mar 24 = 14:59:59 UTC
    expect(capsuleOpenAt(DEBUT, at("2027-03-24T14:59:59Z")).toISOString()).toBe(
      "2027-03-24T15:00:00.000Z",
    );
  });

  it("on the anniversary itself, a letter sealed after 00:00 KST waits a whole year", () => {
    expect(capsuleOpenAt(DEBUT, at("2027-03-24T15:00:01Z")).toISOString()).toBe(
      "2028-03-24T15:00:00.000Z",
    );
    // 12:00 KST on Mar 25
    expect(capsuleOpenAt(DEBUT, at("2027-03-25T03:00:00Z")).toISOString()).toBe(
      "2028-03-24T15:00:00.000Z",
    );
  });

  it("at the exact midnight moves on a year: the database refuses open_at = now()", () => {
    expect(
      capsuleOpenAt(DEBUT, at("2027-03-24T15:00:00.000Z")).toISOString(),
    ).toBe("2028-03-24T15:00:00.000Z");
    expect(
      capsuleOpenAt(DEBUT, at("2027-03-24T14:59:59.999Z")).toISOString(),
    ).toBe("2027-03-24T15:00:00.000Z");
  });

  it("follows the calendar day in Korea, not in UTC", () => {
    // 2027-03-24T16:00Z is already Mar 25, 01:00 KST
    expect(capsuleOpenAt(DEBUT, at("2027-03-24T16:00:00Z")).toISOString()).toBe(
      "2028-03-24T15:00:00.000Z",
    );
  });

  it("rejects a debut date that is not YYYY-MM-DD", () => {
    expect(() => capsuleOpenAt("March 25", at("2027-01-01T00:00:00Z"))).toThrow(
      RangeError,
    );
  });
});

describe("anniversaryNumber and ordinal", () => {
  it("counts the years from the debut to the opening day", () => {
    expect(anniversaryNumber(DEBUT, at("2027-03-24T15:00:00Z"))).toBe(3);
    expect(anniversaryNumber(DEBUT, at("2025-03-24T15:00:00Z"))).toBe(1);
  });

  it("writes 1st, 2nd, 3rd, 4th and the teens correctly", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(
      [
        "1st",
        "2nd",
        "3rd",
        "4th",
        "11th",
        "12th",
        "13th",
        "21st",
        "22nd",
        "23rd",
        "101st",
        "111th",
      ],
    );
  });
});

describe("daysUntil", () => {
  it("rounds up and never goes below zero", () => {
    const open = at("2027-03-24T15:00:00Z");
    expect(daysUntil(open, at("2027-03-23T15:00:00Z"))).toBe(1);
    expect(daysUntil(open, at("2027-03-23T14:59:59Z"))).toBe(2);
    expect(daysUntil(open, open)).toBe(0);
    expect(daysUntil(open, at("2027-04-01T00:00:00Z"))).toBe(0);
  });
});

describe("how the date reads", () => {
  const open = at("2027-03-24T15:00:00Z");

  it("shows the calendar day in each zone", () => {
    expect(formatDay(open, KST)).toBe("Mar 25, 2027");
    expect(formatDay(open, BANGKOK)).toBe("Mar 24, 2027");
  });

  it("gives Korean and Thai time for the opening moment", () => {
    expect(openingMoment(open)).toBe(
      "00:00 KST on Mar 25, 2027, which is Mar 24, 2027, 22:00 in Thailand (ICT)",
    );
  });
});
