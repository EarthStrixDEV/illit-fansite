import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildContext, hasContent } from "@/lib/blog/ai-context";
import type { AiContext } from "@/lib/blog/ai-output";
import type { AiTopic } from "@/lib/settings/schema";
import { ID, NOW, createFixtureDb, createTestDb } from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createFixtureDb();
});
afterAll(async () => {
  await pg.close();
});

const fandom = {
  name: "TESTFANS",
  name_native: "테스트",
  debut_date: "2024-03-25",
};
const build = (topic: AiTopic, now = NOW) =>
  buildContext(createTestDb(pg), { topic, now, fandom });
const ids = (c: AiContext) => c.items.map((i) => i.id);
const everything = (c: AiContext) => JSON.stringify(c);

describe("buildContext: published rows only", () => {
  it("schedule: the next published upcoming event, not a draft, cancelled or past one", async () => {
    const c = await build("schedule");
    expect(ids(c)).toEqual([`event:${ID.eventNext}`, "fandom"]);
    expect(everything(c)).not.toMatch(
      /Draft Test Show|Cancelled Test Show|Past Test Show/,
    );
  });

  it("gives event times in Korea and Thailand, with the source link", async () => {
    const [event] = (await build("schedule")).items;
    expect(event).toMatchObject({
      kind: "event",
      title: "Test Fan Meeting",
      url: "https://example.test/next",
    });
    const starts = event.facts.find((f) => f.startsWith("Starts:")) ?? "";
    expect(starts).toMatch(/Jul 25/);
    expect(starts).toMatch(/18:00 KST/);
    expect(starts).toMatch(/16:00 ICT/);
    expect(event.facts).toContain("Where: Test Hall, Seoul, South Korea");
  });

  it("adds the venue's own clock only when it is a third zone", async () => {
    const c = await build("fan_events");
    const next = c.items.find((i) => i.id === `event:${ID.eventNext}`);
    const later = c.items.find((i) => i.id === `event:${ID.eventLater}`);
    expect(next?.facts.some((f) => f.startsWith("Venue local time"))).toBe(
      false,
    );
    expect(later?.facts.join("\n")).toMatch(
      /Venue local time \(Asia\/Tokyo\): .*18:00/,
    );
  });

  it("fan_events: the upcoming published events in date order", async () => {
    expect(ids(await build("fan_events"))).toEqual([
      `event:${ID.eventNext}`,
      `event:${ID.eventLater}`,
      "fandom",
    ]);
  });

  it("discography: released published albums only, newest first, with their tracks", async () => {
    const c = await build("discography");
    const albumIds = ids(c).filter((i) => i.startsWith("album:"));
    expect(albumIds).toEqual(["album:test-ep-one", "album:test-ep-old"]);
    const text = everything(c);
    expect(text).not.toMatch(
      /Draft Test EP|Unreleased Test Song|Future Test EP/,
    );

    const one = c.items.find((i) => i.id === "album:test-ep-one");
    expect(one?.facts).toContain("Release date: 2026-06-16");
    expect(one?.facts).toContain("Description: A test description.");
    expect(one?.facts).toContain(
      "Tracklist: 1. Test Title Track; 2. Test B-side",
    );
    // The old album's tracklist is not marked complete: only its title track is stated.
    const old = c.items.find((i) => i.id === "album:test-ep-old");
    expect(old?.facts).toContain("Title track: Old Test Title");
    expect(old?.facts.some((f) => f.startsWith("Tracklist"))).toBe(false);
  });

  it("member facts: sourced facts of published members only, with stable ids", async () => {
    const c = await build("discography");
    const members = c.items.filter((i) => i.kind === "member");
    expect(members.map((m) => m.id).sort()).toEqual([
      "member:test-member-a:1",
      "member:test-member-a:2",
    ]);
    const text = everything(c);
    expect(text).not.toMatch(
      /unsourced value|blank-source value|draft member value|Draft Test Member/,
    );
    expect(
      members.find((m) => m.id === "member:test-member-a:2"),
    ).toMatchObject({
      title: "Test Member A",
      facts: ["Test label four: sourced value four"],
      url: "https://example.test/m4",
    });
  });

  it("anniversaries: the release whose anniversary is next, plus the debut anniversary", async () => {
    const c = await build("anniversaries");
    const albums = c.items.filter((i) => i.kind === "album");
    expect(albums.map((a) => a.id)).toEqual(["album:test-ep-old"]);
    expect(albums[0].facts).toContain(
      "Next release anniversary: 2027-03-25 (Korea date), 2 years after release",
    );
    const fandomItem = c.items.find((i) => i.id === "fandom");
    expect(fandomItem?.facts).toContain(
      "Next debut anniversary: 2027-03-25 (Korea date), 3 years after debut",
    );
  });

  it("includes the fandom name for every topic", async () => {
    for (const topic of [
      "schedule",
      "fan_events",
      "discography",
      "anniversaries",
    ] as const) {
      const c = await build(topic);
      const f = c.items.find((i) => i.id === "fandom");
      expect(f?.facts).toContain("Fandom name: TESTFANS");
    }
  });

  it("changes when a row is unpublished", async () => {
    await pg.exec(
      "update events set status = 'draft' where id = '" + ID.eventNext + "'",
    );
    try {
      expect(ids(await build("schedule"))).toEqual([
        `event:${ID.eventLater}`,
        "fandom",
      ]);
    } finally {
      await pg.exec(
        "update events set status = 'published' where id = '" +
          ID.eventNext +
          "'",
      );
    }
  });
});

describe("hasContent", () => {
  it("needs an event or an album: the fandom name or member facts alone are not enough", () => {
    const base = { generatedAt: NOW.toISOString() };
    const fandomOnly: AiContext = {
      ...base,
      items: [{ id: "fandom", kind: "fandom", title: "x", facts: ["a"] }],
    };
    const memberOnly: AiContext = {
      ...base,
      items: [
        ...fandomOnly.items,
        { id: "member:m:1", kind: "member", title: "m", facts: ["a"] },
      ],
    };
    const withAlbum: AiContext = {
      ...base,
      items: [
        ...fandomOnly.items,
        { id: "album:a", kind: "album", title: "a", facts: ["a"] },
      ],
    };
    expect(hasContent(fandomOnly)).toBe(false);
    expect(hasContent(memberOnly)).toBe(false);
    expect(hasContent(withAlbum)).toBe(true);
  });
});
