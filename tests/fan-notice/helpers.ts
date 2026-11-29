import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "@/lib/db/client";
import * as schema from "@/lib/db/schema";
import { as } from "../db/helpers";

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

export const ALICE = "u-alice";
export const BOB = "u-bob";
export const EDITOR = "u-editor";
export const BANNED = "u-banned";

export async function seedProfiles(pg: PGlite) {
  await pg.exec(`
    insert into profiles (id, display_name, role) values
      ('${ALICE}', 'Alice Sample', 'fan'), ('${BOB}', 'Bob Sample', 'fan'), ('${EDITOR}', 'Editor Sample', 'editor');
    insert into profiles (id, display_name, role, is_banned) values ('${BANNED}', 'Banned Sample', 'fan', true);
  `);
}

/** A real 1x1 PNG (the bytes are what the upload check reads). */
export const PNG = Uint8Array.from(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  ),
);

export const SAMPLE_REPLY = {
  items: [
    {
      title_ko: "샘플 일정 1",
      title_th: "Sample line 1",
      starts_at_kst: "2030-05-04T17:00",
      confidence: 0.95,
    },
    {
      title_ko: "샘플 일정 2",
      title_th: "",
      starts_at_kst: null,
      confidence: 0.4,
    },
  ],
};

let counter = 0;

/**
 * A notice job written by the owner (RLS does not apply), with its media row. `daysAgo` moves created_at back.
 * `result` is stored as given, so a test can store a broken value too.
 */
export async function seedJob(
  pg: PGlite,
  userId: string,
  opts: {
    state?: "queued" | "reading" | "done" | "failed";
    result?: unknown;
    daysAgo?: number;
  } = {},
): Promise<string> {
  counter += 1;
  const media = await pg.query<{ id: string }>(
    `insert into media (path, url, mime_type, credit, kind, uploaded_by)
     values ($1, $2, 'image/png', 'Fan upload', 'graphics', $3) returning id`,
    [
      `notices/seed-${counter}.png`,
      `https://blob.test/notices/seed-${counter}.png`,
      userId,
    ],
  );
  const job = await pg.query<{ id: string }>(
    `insert into notice_jobs (user_id, image_id, state, result, created_at)
     values ($1, $2, $3, $4, now() - ($5 || ' days')::interval) returning id`,
    [
      userId,
      media.rows[0].id,
      opts.state ?? "queued",
      opts.result === undefined ? null : JSON.stringify(opts.result),
      String(opts.daysAgo ?? 0),
    ],
  );
  return job.rows[0].id;
}

/** Stored items of a finished job: one timed line (2030-05-04 17:00 KST), one without a time. */
export const DONE_ITEMS = [
  {
    title_ko: "샘플 일정 1",
    title_th: "Sample line 1",
    starts_at: "2030-05-04T08:00:00.000Z",
    confidence: 0.95,
  },
  {
    title_ko: "샘플 일정 2",
    title_th: "",
    starts_at: null,
    confidence: 0.4,
  },
];
