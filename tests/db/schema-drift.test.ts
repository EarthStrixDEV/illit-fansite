import type { PGlite } from "@electric-sql/pglite";
import { getTableColumns, getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(async () => {
  await db.close();
});

it("lib/db/schema.ts has the same tables and columns as the migrated database", async () => {
  const fromCode: Record<string, string[]> = {};
  for (const value of Object.values(schema)) {
    if (is(value, PgTable)) {
      fromCode[getTableName(value)] = Object.values(getTableColumns(value))
        .map((c) => c.name)
        .sort();
    }
  }

  const { rows } = await db.query<{ table_name: string; column_name: string }>(
    `select c.table_name, c.column_name
       from information_schema.columns c
       join information_schema.tables t using (table_schema, table_name)
      where c.table_schema = 'public' and t.table_type = 'BASE TABLE'`,
  );
  const fromDb: Record<string, string[]> = {};
  for (const r of rows) (fromDb[r.table_name] ??= []).push(r.column_name);
  for (const cols of Object.values(fromDb)) cols.sort();

  expect(fromCode).toEqual(fromDb);
});
