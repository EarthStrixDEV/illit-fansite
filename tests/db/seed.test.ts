import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { seed } from "@/scripts/seed-core";
import * as schema from "@/lib/db/schema";
import { createMigratedDb } from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
});
afterAll(async () => {
  await pg.close();
});

const count = async (table: string) =>
  Number(
    (await pg.query<{ n: string }>(`select count(*) as n from ${table}`))
      .rows[0].n,
  );

it("seeds the five members, five eras and settings as drafts, and a rerun adds nothing", async () => {
  const db = drizzle(pg, { schema });
  expect(await seed(db)).toEqual({ members: 5, albums: 5 });

  expect(await count("members")).toBe(5);
  expect(await count("member_facts")).toBe(5);
  expect(await count("albums")).toBe(5);
  expect(await count("tracks")).toBe(5);
  expect(await count("site_settings")).toBe(7);
  expect(await count("members where status <> 'draft'")).toBe(0);
  expect(await count("albums where status <> 'draft'")).toBe(0);
  expect(await count("member_facts where source_url is not null")).toBe(0);

  // The city: four landmarks and five member houses, all draft, each house linked to its member.
  expect(await count("city_spots")).toBe(9);
  expect(await count("city_spots where status <> 'draft'")).toBe(0);
  expect(await count("city_spots where link_type = 'member'")).toBe(5);
  expect(
    await count(
      "city_spots s join members m on m.id = s.link_id where s.name = 'Minju''s House' and m.slug = 'minju'",
    ),
  ).toBe(1);
  expect(await count("tags")).toBe(4);
  // Fan Club starter content: one countdown, 5 members x 2 versions for the latest album, 6 room items; all draft.
  expect(await count("countdowns where status = 'draft'")).toBe(1);
  expect(await count("photocards where status = 'draft'")).toBe(10);
  expect(
    await count(
      "photocards p join albums a on a.id = p.album_id where a.slug = 'mamihlapinatapai'",
    ),
  ).toBe(10);
  expect(await count("room_items where status = 'draft'")).toBe(6);

  expect(await seed(db)).toEqual({ members: 0, albums: 0 });
  expect(await count("city_spots")).toBe(9);
  expect(await count("photocards")).toBe(10);
  expect(await count("countdowns")).toBe(1);
  expect(await count("members")).toBe(5);
  expect(await count("member_facts")).toBe(5);
  expect(await count("tracks")).toBe(5);
});
