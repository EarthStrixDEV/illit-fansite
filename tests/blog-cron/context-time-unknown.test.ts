// An event with only a day: the AI model is given the date and never a time (not even the stored placeholder).
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildContext } from "@/lib/blog/ai-context";
import { ID, NOW, createFixtureDb, createTestDb } from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createFixtureDb();
  // The next event (Seoul, stored at 18:00 KST) and the later one (Tokyo, stored at 18:00 JST) only have a day.
  await pg.exec(
    `update events set time_unknown = true where id in ('${ID.eventNext}', '${ID.eventLater}')`,
  );
});
afterAll(async () => {
  await pg.close();
});

const fandom = { name: "TESTFANS", debut_date: "2024-03-25" };
const build = (topic: "schedule" | "fan_events") =>
  buildContext(createTestDb(pg), { topic, now: NOW, fandom });

describe("buildContext for a time-unknown event", () => {
  it("gives the date at the venue and says the time is not announced, with no time at all", async () => {
    const [event] = (await build("schedule")).items;
    expect(event.id).toBe(`event:${ID.eventNext}`);
    expect(event.facts).toContain("Date: 2026-07-25 (date at the venue)");
    expect(event.facts).toContain("Start time: not announced yet");
    expect(event.facts).toContain("Where: Test Hall, Seoul, South Korea");

    const shown = JSON.stringify(event);
    expect(shown).not.toMatch(/Starts:|KST|ICT|Venue local time/);
    expect(shown).not.toMatch(/\d{1,2}:\d{2}/);
  });

  it("uses the venue's own date for a venue far from Korea, and never a local time", async () => {
    const c = await build("fan_events");
    const later = c.items.find((i) => i.id === `event:${ID.eventLater}`);
    // 2026-08-30 18:00 JST is stored as 09:00 UTC.
    expect(later?.facts).toContain("Date: 2026-08-30 (date at the venue)");
    expect(JSON.stringify(later)).not.toMatch(/\d{1,2}:\d{2}|Venue local time/);
  });

  it("an event with a real time still gets its Korea and Thailand times", async () => {
    await pg.exec(
      `update events set time_unknown = false where id = '${ID.eventNext}'`,
    );
    const [event] = (await build("schedule")).items;
    const starts = event.facts.find((f) => f.startsWith("Starts:")) ?? "";
    expect(starts).toMatch(/18:00 KST/);
    expect(starts).toMatch(/16:00 ICT/);
    expect(event.facts.some((f) => f.startsWith("Start time"))).toBe(false);
  });
});
