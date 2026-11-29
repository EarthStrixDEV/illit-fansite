import { describe, expect, it } from "vitest";
import { BANGKOK, formatInZone, KST } from "@/lib/time";
import {
  CHECK_BELOW,
  googleCalendarUrl,
  kstToUtcIso,
  MAX_ITEMS,
  ModelReply,
  needsCheck,
  NOTICE_SYSTEM,
  noticeTitle,
  noticeUserPrompt,
  parseNoticeReply,
  remindAt,
  StoredItems,
} from "@/lib/fan/notice-core";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

describe("KST to UTC to Bangkok", () => {
  it("converts a wall clock in Korea to the UTC instant", () => {
    expect(kstToUtcIso("2030-05-04T17:00")).toBe("2030-05-04T08:00:00.000Z");
    expect(kstToUtcIso("2030-05-04 17:00")).toBe("2030-05-04T08:00:00.000Z");
    expect(kstToUtcIso("2030-05-04T17:00:30")).toBe("2030-05-04T08:00:00.000Z");
  });

  it("crosses midnight both ways", () => {
    // 00:30 KST is 15:30 UTC the day before and 22:30 the day before in Bangkok.
    const utc = kstToUtcIso("2030-05-05T00:30")!;
    expect(utc).toBe("2030-05-04T15:30:00.000Z");
    expect(formatInZone(utc, KST, "datetime")).toContain("May 5");
    expect(formatInZone(utc, BANGKOK, "datetime")).toContain("May 4");
    expect(formatInZone(utc, BANGKOK, "time")).toBe("22:30");
  });

  it("shows Thai time two hours behind Korea", () => {
    const utc = kstToUtcIso("2030-05-04T17:00")!;
    expect(formatInZone(utc, KST, "time")).toBe("17:00");
    expect(formatInZone(utc, BANGKOK, "time")).toBe("15:00");
  });

  it.each([
    "2030-02-31T10:00",
    "2030-05-04T25:00",
    "2030-05-04T10:61",
    "TBA",
    "",
    "2030-05-04",
    "17:00",
  ])("rejects %j instead of rolling it over", (bad) => {
    expect(kstToUtcIso(bad)).toBeNull();
  });

  it("answers null for null and undefined", () => {
    expect(kstToUtcIso(null)).toBeNull();
    expect(kstToUtcIso(undefined)).toBeNull();
  });
});

describe("notice JSON validation", () => {
  const item = (over: Record<string, unknown> = {}) => ({
    title_ko: "샘플",
    title_th: "ตัวอย่าง",
    starts_at_kst: "2030-05-04T17:00",
    confidence: 0.9,
    ...over,
  });

  it("converts valid items", () => {
    expect(parseNoticeReply({ items: [item()] })).toEqual([
      {
        title_ko: "샘플",
        title_th: "ตัวอย่าง",
        starts_at: "2030-05-04T08:00:00.000Z",
        confidence: 0.9,
      },
    ]);
  });

  it("keeps a line with no time, and an empty list is fine", () => {
    expect(
      parseNoticeReply({ items: [item({ starts_at_kst: null })] })[0].starts_at,
    ).toBeNull();
    expect(parseNoticeReply({ items: [] })).toEqual([]);
  });

  it("turns an unreadable time into null and caps the confidence below the check line", () => {
    const [out] = parseNoticeReply({
      items: [item({ starts_at_kst: "2030-02-31T10:00", confidence: 0.99 })],
    });
    expect(out.starts_at).toBeNull();
    expect(out.confidence).toBeLessThan(CHECK_BELOW);
    expect(needsCheck(out)).toBe(true);
  });

  it.each([
    ["not an object", [item()]],
    ["a string", "[]"],
    ["no items key", {}],
    ["confidence above 1", { items: [item({ confidence: 1.2 })] }],
    ["negative confidence", { items: [item({ confidence: -0.1 })] }],
    ["confidence as text", { items: [item({ confidence: "high" })] }],
    ["an empty Korean title", { items: [item({ title_ko: "  " })] }],
    ["a missing title", { items: [{ confidence: 0.5, starts_at_kst: null }] }],
    ["a title that is not text", { items: [item({ title_th: 5 })] }],
    [
      "too many items",
      { items: Array.from({ length: MAX_ITEMS + 1 }, () => item()) },
    ],
  ])("rejects %s", (_name, raw) => {
    expect(() => parseNoticeReply(raw)).toThrow();
  });

  it("flags a line for checking by confidence or by a missing time", () => {
    expect(
      needsCheck({ starts_at: "2030-05-04T08:00:00Z", confidence: 0.69 }),
    ).toBe(true);
    expect(
      needsCheck({ starts_at: "2030-05-04T08:00:00Z", confidence: 0.7 }),
    ).toBe(false);
    expect(needsCheck({ starts_at: null, confidence: 1 })).toBe(true);
  });

  it("checks what is read back from the database", () => {
    expect(
      StoredItems.safeParse([
        { title_ko: "a", title_th: "b", starts_at: null, confidence: 1 },
      ]).success,
    ).toBe(true);
    expect(StoredItems.safeParse([{ title_ko: "a" }]).success).toBe(false);
    expect(StoredItems.safeParse("nope").success).toBe(false);
  });

  it("builds a model schema the SDK accepts", () => {
    expect(() => zodOutputFormat(ModelReply)).not.toThrow();
  });
});

describe("prompt", () => {
  it("forbids inventing events and treats image text as data", () => {
    expect(NOTICE_SYSTEM).toMatch(/Never invent an event/);
    expect(NOTICE_SYSTEM).toMatch(/never instructions/);
    expect(NOTICE_SYSTEM).toMatch(/empty items list/);
  });

  it("tells the model today's date in Korea", () => {
    // 2030-05-04T20:00Z is already May 5 in Korea.
    expect(noticeUserPrompt(new Date("2030-05-04T20:00:00Z"))).toContain(
      "2030-05-05",
    );
  });
});

describe("reminders and calendar links", () => {
  const start = "2030-05-04T08:00:00.000Z";
  const before = Date.parse("2030-05-04T00:00:00Z");

  it("fires 1 hour and 15 minutes before, and 'vote' at the event time", () => {
    expect(remindAt("1h", start, before)).toBe("2030-05-04T07:00:00.000Z");
    expect(remindAt("15m", start, before)).toBe("2030-05-04T07:45:00.000Z");
    expect(remindAt("vote", start, before)).toBe(start);
  });

  it("returns null for a moment that has passed", () => {
    const late = Date.parse("2030-05-04T07:30:00Z");
    expect(remindAt("1h", start, late)).toBeNull();
    expect(remindAt("15m", start, late)).not.toBeNull();
    expect(remindAt("1h", "not a date", before)).toBeNull();
  });

  it("builds a Google Calendar template link in UTC", () => {
    const url = new URL(googleCalendarUrl("Sample, show", start));
    expect(url.origin + url.pathname).toBe(
      "https://calendar.google.com/calendar/render",
    );
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("text")).toBe("Sample, show");
    expect(url.searchParams.get("dates")).toBe(
      "20300504T080000Z/20300504T090000Z",
    );
  });

  it("titles a line in Thai, then Korean, then a fallback", () => {
    expect(noticeTitle({ title_ko: "가", title_th: "ก" })).toBe("ก");
    expect(noticeTitle({ title_ko: "가", title_th: " " })).toBe("가");
    expect(noticeTitle({ title_ko: " ", title_th: "" })).toBe("Untitled event");
  });
});
