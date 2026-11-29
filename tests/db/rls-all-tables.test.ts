import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(async () => {
  await db.close();
});

it("every table in the public schema has row-level security enabled", async () => {
  const { rows } = await db.query<{ relname: string }>(
    `select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity
      order by 1`,
  );
  expect(rows.map((r) => r.relname)).toEqual([]);
});
