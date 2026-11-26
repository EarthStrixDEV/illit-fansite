import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { ReadDb } from "@/lib/members/public-queries";
import { as } from "../db/helpers";

export const MEMBER_A = "10000000-0000-4000-8000-000000000001";
export const MEMBER_B = "10000000-0000-4000-8000-000000000002";
export const MEMBER_DRAFT = "10000000-0000-4000-8000-000000000003";
export const ALBUM_X = "20000000-0000-4000-8000-000000000001";
export const ALBUM_Y = "20000000-0000-4000-8000-000000000002";
export const ALBUM_DRAFT = "20000000-0000-4000-8000-000000000003";
export const ALBUM_EMPTY = "20000000-0000-4000-8000-000000000004";

export type Spec = {
  n: number;
  id: string;
  sortOrder: number;
  takenOn: string | null;
  createdAt: string;
  status: "published" | "draft";
  licensed: boolean;
  albumId: string | null;
  memberIds: string[];
};

const hex = (n: number) => n.toString(16).padStart(12, "0");

/** 60 photos whose sort keys collide on purpose: same sort_order, same date, and created_at values 100µs apart. */
export function photoSpecs(): Spec[] {
  const dates = [null, "2025-03-01", "2025-03-02", "2024-12-31"];
  const albums = [ALBUM_X, ALBUM_Y, null, ALBUM_DRAFT];
  return Array.from({ length: 60 }, (_, i) => {
    const n = i + 1;
    const memberIds =
      n % 6 === 0
        ? [MEMBER_B, MEMBER_A, MEMBER_DRAFT]
        : n % 3 === 0
          ? [MEMBER_A, MEMBER_B]
          : n % 2 === 0
            ? [MEMBER_A]
            : [];
    return {
      n,
      id: `30000000-0000-4000-8000-${hex(n)}`,
      sortOrder: n % 3,
      takenOn: dates[n % 4],
      createdAt: `2026-01-01T00:00:00.${String(100 * (n % 5)).padStart(6, "0")}Z`,
      status: n % 10 === 0 ? "draft" : "published",
      licensed: n % 7 !== 0,
      albumId: albums[n % 4],
      memberIds,
    };
  });
}

/** The ids a guest should get, in list order, worked out in plain JS from the specs. */
export function expectedOrder(specs: Spec[]): string[] {
  return specs
    .filter((s) => s.status === "published" && s.licensed)
    .sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      if (a.takenOn !== b.takenOn) {
        if (a.takenOn === null) return 1;
        if (b.takenOn === null) return -1;
        return a.takenOn < b.takenOn ? 1 : -1;
      }
      if (a.createdAt !== b.createdAt)
        return a.createdAt < b.createdAt ? 1 : -1;
      return a.id < b.id ? 1 : -1;
    })
    .map((s) => s.id);
}

const sqlText = (v: string | null) => (v === null ? "null" : `'${v}'`);

export async function seedPhotos(pg: PGlite, specs: Spec[] = photoSpecs()) {
  await pg.exec(`
    insert into members (id, slug, stage_name, color_hex, sort_order, status) values
      ('${MEMBER_B}', 'bee', 'Bee', '#4D7CFF', 2, 'published'),
      ('${MEMBER_A}', 'ay', 'Ay', '#FF4F9A', 1, 'published'),
      ('${MEMBER_DRAFT}', 'dee', 'Dee', '#8BE8D4', 3, 'draft');
    insert into albums (id, slug, title, album_type, release_date, theme_from, theme_to, status) values
      ('${ALBUM_X}', 'x-era', 'X Era', 'mini_album', '2025-06-01', '#FF8CC0', '#4D7CFF', 'published'),
      ('${ALBUM_Y}', 'y-era', 'Y Era', 'single_album', '2026-01-01', '#4D7CFF', 'not-a-color', 'published'),
      ('${ALBUM_DRAFT}', 'z-draft', 'Z Draft', 'mini_album', '2026-02-01', null, null, 'draft'),
      ('${ALBUM_EMPTY}', 'empty-era', 'Empty Era', 'mini_album', '2027-01-01', null, null, 'published');
  `);
  for (const s of specs) {
    const media = `40000000-0000-4000-8000-${hex(s.n)}`;
    await pg.exec(`
      insert into media (id, path, url, mime_type, width, height, alt, credit, source_url, license) values
        ('${media}', 'media/p${s.n}.webp', 'https://example.public.blob.vercel-storage.com/p${s.n}.webp', 'image/webp',
         ${s.n % 3 === 0 ? 800 : 1200}, ${s.n % 3 === 0 ? 1200 : 800},
         ${s.n === 1 ? "'  A friendly alt  '" : "null"}, 'Credit ${s.n}',
         ${s.n % 2 === 0 ? `'https://example.com/source/${s.n}'` : "null"}, '${s.licensed ? "licensed" : "todo"}');
      insert into photos (id, media_id, member_ids, album_id, caption, kind, taken_on, sort_order, created_at, status) values
        ('${s.id}', '${media}', '{${s.memberIds.join(",")}}', ${sqlText(s.albumId)}, ${s.n === 2 ? "'A caption'" : "null"},
         ${s.n % 2 === 0 ? "'stage'" : "null"}, ${sqlText(s.takenOn)}, ${s.sortOrder}, '${s.createdAt}', '${s.status}');
    `);
  }
}

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
export const asGuest = <T>(pg: PGlite, fn: (db: ReadDb) => Promise<T>) =>
  as(pg, null, (tx: Transaction) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as ReadDb),
  );
