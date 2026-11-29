import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { GameDb } from "@/lib/game/admin-queries";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: GameDb) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as GameDb),
  );
}

export const ADMIN = "u-admin";
export const EDITOR = "u-editor";
export const FAN = "u-fan";

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ADMIN}', 'Admin', 'admin'), ('${EDITOR}', 'Editor', 'editor'), ('${FAN}', 'Fan', 'fan');
  `);
}

/** A valid sample question. Neutral content only. */
export const sample = (over: Record<string, unknown> = {}) => ({
  question: "Sample: which color do you get from mixing blue and yellow?",
  choices: ["Green", "Purple", "Orange"],
  answerIndex: 0,
  sourceUrl: "https://example.com/colors",
  ...over,
});

/** A row inserted by the owner (no RLS), for tests that need rows without going through the API. */
export async function insertItem(
  pg: PGlite,
  payload: unknown,
  over: { kind?: string; isActive?: boolean; sortOrder?: number } = {},
): Promise<string> {
  const {
    rows: [row],
  } = await pg.query<{ id: string }>(
    `insert into game_items (kind, payload, is_active, sort_order)
     values ($1, $2::jsonb, $3, $4) returning id`,
    [
      over.kind ?? "quiz",
      JSON.stringify(payload),
      over.isActive ?? false,
      over.sortOrder ?? 0,
    ],
  );
  return row.id;
}
