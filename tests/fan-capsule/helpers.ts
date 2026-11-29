import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

export const ALICE = "u-alice";
export const BOB = "u-bob";
export const BANNED = "u-banned";

/** Like withUser(): one transaction on the site_app role (RLS applies) for the given user. */
export function withUserOn<T>(
  pg: PGlite,
  userId: string | null,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  return as(pg, userId, (tx) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as Db),
  );
}

/** Like adminDb(): the owner, which RLS does not apply to. */
export const ownerDb = (pg: PGlite) => drizzle(pg, { schema }) as unknown as Db;

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);
  `);
}

/** A letter written by the owner, to place a letter at any open_at (a fan can only seal into the future). */
export async function ownerLetter(
  pg: PGlite,
  row: {
    user: string;
    openAt: string;
    toKind?: "group" | "self";
    body?: string;
    fanbook?: boolean;
    createdAt?: string;
  },
) {
  await pg.query(
    `insert into capsule_letters (user_id, to_kind, body, open_at, fanbook_opt_in, created_at)
     values ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))`,
    [
      row.user,
      row.toKind ?? "self",
      row.body ?? "sample letter",
      row.openAt,
      row.fanbook ?? false,
      row.createdAt ?? null,
    ],
  );
}

/** Far enough ahead that it stays in the future for the real clock the database uses. */
export const FUTURE = new Date("2040-03-24T15:00:00Z");
