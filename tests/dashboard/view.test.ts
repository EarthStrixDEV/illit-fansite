import { describe, expect, it } from "vitest";
import { EMPTY_DASHBOARD } from "@/lib/dashboard/types";
import {
  activityHref,
  activityParts,
  activitySentence,
  activityTone,
  draftRows,
  eventWhen,
  nextAiRun,
  quickLinksFor,
  timeAgo,
  todayLabel,
  totalDrafts,
} from "@/lib/dashboard/view";

const NOW = new Date("2026-11-29T05:00:00.000Z");
const ago = (seconds: number) =>
  new Date(NOW.getTime() - seconds * 1000).toISOString();

describe("drafts", () => {
  it("totals the counts and lists only the kinds that have drafts, in display order", () => {
    const counts = { ...EMPTY_DASHBOARD.drafts, posts: 3, members: 1 };
    expect(totalDrafts(counts)).toBe(4);
    expect(draftRows(counts).map((r) => [r.label, r.count])).toEqual([
      ["Members", 1],
      ["Blog posts", 3],
    ]);
    expect(draftRows(EMPTY_DASHBOARD.drafts)).toEqual([]);
  });
});

describe("timeAgo", () => {
  it("reads naturally from seconds to weeks", () => {
    expect(timeAgo(ago(10), NOW)).toBe("just now");
    expect(timeAgo(ago(5 * 60), NOW)).toBe("5 min ago");
    expect(timeAgo(ago(3 * 3600), NOW)).toBe("3 h ago");
    expect(timeAgo(ago(2 * 86400), NOW)).toBe("2 d ago");
    expect(timeAgo(ago(30 * 86400), NOW)).toMatch(/Oct/);
  });
});

describe("activitySentence", () => {
  const base = { id: 1, action: "update", entity: "posts", at: ago(1) };
  it("names who did what to which row", () => {
    expect(
      activitySentence({ ...base, label: "Era recap", actor: "Mina" }),
    ).toBe("Mina updated post “Era recap”");
  });
  it("says System when nobody was signed in, and copes with no label or an unknown table", () => {
    expect(activitySentence({ ...base, label: null, actor: null })).toBe(
      "System updated a post",
    );
    expect(
      activitySentence({
        ...base,
        entity: "mystery",
        action: "insert",
        label: null,
        actor: "A",
      }),
    ).toBe("A added a mystery");
  });
});

describe("activityParts and activityTone", () => {
  it("splits the actor from the rest, and tones the marker by action", () => {
    const item = {
      id: 1,
      action: "insert",
      entity: "events",
      label: "Fan meeting",
      actor: "Mina",
      at: ago(1),
    };
    expect(activityParts(item)).toEqual({
      who: "Mina",
      what: "added event “Fan meeting”",
    });
    expect(activityTone("insert")).toBe("ok");
    expect(activityTone("delete")).toBe("bad");
    expect(activityTone("update")).toBe("muted");
  });
});

describe("nextAiRun and todayLabel", () => {
  it("is 02:00 UTC (09:00 Bangkok) today before that hour, tomorrow after it", () => {
    expect(nextAiRun(new Date("2026-11-29T01:59:00.000Z")).toISOString()).toBe(
      "2026-11-29T02:00:00.000Z",
    );
    expect(nextAiRun(new Date("2026-11-29T02:00:00.000Z")).toISOString()).toBe(
      "2026-11-30T02:00:00.000Z",
    );
    expect(nextAiRun(new Date("2026-12-31T05:00:00.000Z")).toISOString()).toBe(
      "2027-01-01T02:00:00.000Z",
    );
  });
  it("names the day in Bangkok time", () => {
    expect(todayLabel(new Date("2026-11-29T18:00:00.000Z"))).toBe(
      "Monday, Nov 30, 2026",
    );
  });
});

describe("activityHref", () => {
  it("links to the screen that owns the table, or nothing", () => {
    expect(activityHref("posts")).toBe("/admin/blog");
    expect(activityHref("hero_slides")).toBe("/admin/settings");
    expect(activityHref("mystery")).toBeNull();
  });
});

describe("eventWhen", () => {
  const event = {
    id: "1",
    title: "T",
    eventType: "concert",
    startsAt: "2026-12-01T09:00:00.000Z",
    timeUnknown: false,
    city: null,
    status: "published",
    isCancelled: false,
  };
  it("shows KST and ICT, plus local time only for a third zone", () => {
    const seoul = eventWhen({ ...event, timezone: "Asia/Seoul" });
    expect(seoul).toContain("KST");
    expect(seoul).not.toContain("local");
    expect(eventWhen({ ...event, timezone: "Asia/Tokyo" })).toMatch(
      /18:00 local/,
    );
  });

  it("shows only the venue's date for a time-unknown event, never a time", () => {
    for (const timezone of ["Asia/Seoul", "Asia/Tokyo", "Asia/Bangkok"]) {
      const when = eventWhen({ ...event, timeUnknown: true, timezone });
      expect(when, timezone).toBe("Tue, Dec 1 · Time to be announced");
      expect(when).not.toMatch(/\d:\d\d|KST|ICT|local/);
    }
    // The venue's date, not Korea's: 09:00 UTC on Dec 1 is still Nov 30 in Los Angeles.
    expect(
      eventWhen({
        ...event,
        timeUnknown: true,
        startsAt: "2026-12-01T02:00:00.000Z",
        timezone: "America/Los_Angeles",
      }),
    ).toBe("Mon, Nov 30 · Time to be announced");
  });
});

describe("quickLinksFor", () => {
  it("hides the settings link from editors", () => {
    expect(
      quickLinksFor("editor").some((l) => l.href === "/admin/settings"),
    ).toBe(false);
    expect(
      quickLinksFor("admin").some((l) => l.href === "/admin/settings"),
    ).toBe(true);
  });
});
