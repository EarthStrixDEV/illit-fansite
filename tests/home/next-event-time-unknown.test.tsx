// The home page's next-event strip for an event that only has a day: its date, the note, and no countdown.
import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextEvent } from "@/components/home/NextEvent";
import * as schema from "@/lib/db/schema";
import { readHome } from "@/lib/home/queries";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;
const asGuest = <T,>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const text = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

beforeAll(async () => {
  pg = await createMigratedDb();
  // readHome reads the real clock, so the events are set relative to now().
  await pg.exec(`
    insert into events (title, event_type, starts_at, timezone, time_unknown, city, source_url, status) values
      ('Day only soon', 'concert', now() + interval '5 days', 'Asia/Tokyo', true, 'Tokyo', 'https://example.com/a', 'published'),
      ('Timed later', 'concert', now() + interval '20 days', 'Asia/Seoul', false, 'Seoul', 'https://example.com/b', 'published');
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("home next event", () => {
  it("passes the flag and the venue zone through, so the page can leave the time out", async () => {
    const home = await asGuest((db) => readHome(db));
    expect(home.nextEvent?.event).toMatchObject({
      title: "Day only soon",
      timeUnknown: true,
      timeZone: "Asia/Tokyo",
    });
    // The result goes through the JSON cache.
    expect(JSON.parse(JSON.stringify(home.nextEvent))).toEqual(home.nextEvent);
  });

  it("shows the date and 'Time to be announced', with no countdown and no clock time", async () => {
    const { nextEvent } = await asGuest((db) => readHome(db));
    const html = renderToStaticMarkup(<NextEvent next={nextEvent!} />);
    expect(text(html)).toContain("Day only soon");
    expect(text(html)).toContain("Time to be announced");
    expect(text(html)).not.toMatch(/\d{1,2}:\d{2}|KST|ICT/);
    expect(html).not.toContain('role="timer"');
    expect(html).toContain("Full schedule");
  });

  it("counts down again when the next event has a real time", async () => {
    await pg.exec(
      `update events set status = 'draft' where title = 'Day only soon'`,
    );
    const { nextEvent } = await asGuest((db) => readHome(db));
    expect(nextEvent?.event).toMatchObject({
      title: "Timed later",
      timeUnknown: false,
    });
    const html = renderToStaticMarkup(<NextEvent next={nextEvent!} />);
    expect(html).toContain('role="timer"');
    expect(text(html)).toMatch(/\d{2}:\d{2} KST/);
  });
});
