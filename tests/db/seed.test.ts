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

  expect(await seed(db)).toEqual({ members: 0, albums: 0 });
  expect(await count("members")).toBe(5);
  expect(await count("member_facts")).toBe(5);
  expect(await count("tracks")).toBe(5);
});
