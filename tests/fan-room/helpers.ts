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

export const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);
  `);
}

/** Obviously generic sample items: a rug (1 login), a lamp (3 logins), a shelf (2 cards), a draft item. */
export const RUG = id(1);
export const LAMP = id(2);
export const SHELF = id(3);
export const DRAFT = id(4);
export const MODEL = id(100);

export async function seedItems(pg: PGlite) {
  await pg.exec("delete from room_items; delete from media");
  await pg.query(
    `insert into media (id, path, url, mime_type, credit, kind, license)
     values ($1, 'models/test.glb', 'https://example.test/test.glb', 'model/gltf-binary', 'Sample', 'models', 'own')`,
    [MODEL],
  );
  const rows: [string, string, string, object, string, string | null][] = [
    [
      RUG,
      "welcome-rug",
      "Welcome rug",
      { kind: "login", count: 1 },
      "published",
      MODEL,
    ],
    [
      LAMP,
      "desk-lamp",
      "Desk lamp",
      { kind: "login", count: 3 },
      "published",
      null,
    ],
    [
      SHELF,
      "card-shelf",
      "Card shelf",
      { kind: "card", count: 2 },
      "published",
      null,
    ],
    [
      DRAFT,
      "draft-item",
      "Draft item",
      { kind: "login", count: 1 },
      "draft",
      null,
    ],
  ];
  for (const [rid, slug, name, rule, status, model] of rows) {
    await pg.query(
      `insert into room_items (id, slug, name, unlock_rule, status, model_id) values ($1, $2, $3, $4, $5, $6)`,
      [rid, slug, name, JSON.stringify(rule), status, model],
    );
  }
}

/**
 * The user signs in: `app.log_fan_activity('login', ref)` (once a day per ref), which unlocks what the rules allow.
 * A different `ref` stands for a different day, so a test can reach "log in on 3 days" without waiting.
 */
export async function logLogin(
  pg: PGlite,
  userId: string,
  ref: string | null = null,
) {
  await as(pg, userId, (tx) =>
    tx.query("select app.log_fan_activity('login', $1::uuid, 1)", [ref]),
  );
}

/** Logs `n` card activities on distinct fake cards (each card counts once). */
export async function logCards(pg: PGlite, userId: string, n: number) {
  for (let i = 0; i < n; i++) {
    await as(pg, userId, (tx) =>
      tx.query("select app.log_fan_activity('card', $1::uuid, 1)", [
        id(500 + i),
      ]),
    );
  }
}
