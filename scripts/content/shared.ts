// Shared helpers for the content importers (scripts/content/<topic>.ts). Each importer reads one JSON file from
// data/content/, validates it with zod, and upserts rows by their natural key (slug, title + date), so it is safe to rerun.
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { z } from "zod";
import type * as schema from "../../lib/db/schema";

/** Any Drizzle Postgres database: the owner connection in `npm run db:import`, PGlite in tests. */
export type ContentDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export const CONTENT_DIR = path.join(process.cwd(), "data", "content");

/** An http(s) URL: every fact, event and image in the content files must point at its source. */
export const sourceUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "http:" || u.protocol === "https:";
    } catch {
      return false;
    }
  }, "Use an http(s) URL");

/** Reads `data/content/<name>.json` and validates it. A missing file gives `null`, so an importer can be skipped. */
export async function readContent<T>(
  name: string,
  schemaOf: z.ZodType<T>,
  dir: string = CONTENT_DIR,
): Promise<T | null> {
  let text: string;
  try {
    text = await readFile(path.join(dir, `${name}.json`), "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
  const parsed = schemaOf.safeParse(JSON.parse(text));
  if (!parsed.success) {
    throw new Error(
      `data/content/${name}.json is not valid:\n${parsed.error.issues
        .slice(0, 10)
        .map((i) => `  ${i.path.join(".")}: ${i.message}`)
        .join("\n")}`,
    );
  }
  return parsed.data;
}

/** What an importer reports back: rows it created and rows it changed. */
export type ImportResult = { created: number; updated: number };
