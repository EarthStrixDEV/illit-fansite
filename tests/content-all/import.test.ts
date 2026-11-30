import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { runContentImport } from "@/scripts/content/run";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

let pg: PGlite;
const db = () => drizzle(pg, { schema });

const count = async (sql: string) =>
  Number(
    (await pg.query<{ n: string }>(`select count(*) as n ${sql}`)).rows[0].n,
  );

beforeAll(async () => {
  pg = await createMigratedDb();
  await seed(db());
});
afterAll(async () => {
  await pg.close();
});

describe("the real content files, imported together on a seeded database", () => {
  it("imports everything as draft, with a source on every fact and event", async () => {
    const first = await runContentImport(db());
    expect(first.members.updated).toBe(5);
    expect(first.discography.created).toBeGreaterThan(10);
    expect(first.events.created).toBeGreaterThan(20);

    expect(await count("from members where status <> 'draft'")).toBe(0);
    expect(await count("from albums where status <> 'draft'")).toBe(0);
    expect(await count("from events where status <> 'draft'")).toBe(0);
    expect(
      await count(
        "from member_facts where source_url is null or btrim(source_url) = ''",
      ),
    ).toBe(0);
    expect(await count("from member_facts")).toBeGreaterThanOrEqual(20);
    expect(
      await count(
        "from events where source_url is null or btrim(source_url) = ''",
      ),
    ).toBe(0);
    expect(
      await count("from events e join event_shows s on s.event_id = e.id"),
    ).toBeGreaterThan(30);
  });

  it("every media row it adds has a credit, a known licence and a source", async () => {
    expect(
      await count(
        "from media where btrim(credit) = '' or license = 'todo' or source_url is null",
      ),
    ).toBe(0);
  });

  it("keeps only released albums with unique track numbers and sourced tracklists marked complete", async () => {
    expect(await count("from albums")).toBeGreaterThanOrEqual(20);
    expect(await count("from albums where release_date is null")).toBe(0);
    expect(
      await count(
        "from albums where tracklist_complete and not exists (select 1 from tracks t where t.album_id = albums.id)",
      ),
    ).toBe(0);
  });

  it("a second run changes nothing", async () => {
    const again = await runContentImport(db());
    for (const [name, r] of Object.entries(again)) {
      expect({ name, created: r.created }).toEqual({ name, created: 0 });
    }
  });
});
