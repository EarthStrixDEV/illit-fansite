import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/lib/db/schema";
import type { ReadDb } from "@/lib/members/public-queries";
import { as } from "../db/helpers";

export const MEMBER_A = "10000000-0000-4000-8000-000000000001";
export const MEMBER_DRAFT = "10000000-0000-4000-8000-000000000003";

export const TAGS = [
  { slug: "era-recap", name: "Era Recap" },
  { slug: "trivia", name: "Trivia" },
  { slug: "song-analysis", name: "Song Analysis" },
  { slug: "fun", name: "Fun" },
  { slug: "unused", name: "Unused" },
] as const;

export type Spec = {
  n: number;
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  body: string;
  status: "published" | "draft";
  /** UTC with microseconds, or `future` (a scheduled post). */
  publishedAt: string;
  licensed: boolean;
  hasCover: boolean;
  source: "ai" | "human";
  readMinutes: number | null;
  tags: string[];
  memberId: string | null;
};

const hex = (n: number) => n.toString(16).padStart(12, "0");
export const postId = (n: number) => `50000000-0000-4000-8000-${hex(n)}`;
const FUTURE = "2999-01-01T00:00:00.000000Z";

/**
 * 30 generated posts whose sort keys collide on purpose (three posts per timestamp, so the id breaks the tie),
 * plus three posts for the search tests. Some are drafts, scheduled, AI, human, with and without covers.
 */
export function postSpecs(): Spec[] {
  const generated = Array.from({ length: 30 }, (_, i): Spec => {
    const n = i + 1;
    const day = String(1 + Math.floor(i / 3)).padStart(2, "0");
    const tags = [TAGS[n % 4].slug];
    if (n % 6 === 0) tags.push(TAGS[(n + 1) % 4].slug);
    return {
      n,
      id: postId(n),
      slug: `post-${n}`,
      title: `Post ${n} title`,
      excerpt: n % 5 === 0 ? null : `Excerpt of post ${n}.`,
      body: `## Heading ${n}\n\nBody of post ${n}. ${"word ".repeat(n)}`,
      status: n % 10 === 0 ? "draft" : "published",
      publishedAt:
        n === 27
          ? FUTURE
          : `2026-10-${day}T06:00:00.${String(n % 2).padStart(6, "0")}Z`,
      licensed: n % 7 !== 0,
      hasCover: n % 2 === 0,
      source: n % 3 === 0 ? "ai" : "human",
      readMinutes: n % 4 === 0 ? null : (n % 5) + 1,
      tags,
      memberId: n === 8 ? MEMBER_A : n === 16 ? MEMBER_DRAFT : null,
    };
  });
  const extra = (n: number, over: Partial<Spec>): Spec => ({
    n,
    id: postId(n),
    slug: `post-${n}`,
    title: `Extra ${n}`,
    excerpt: "Extra excerpt",
    body: "Extra body",
    status: "published",
    publishedAt: `2026-09-${String(n - 30).padStart(2, "0")}T06:00:00.000000Z`,
    licensed: true,
    hasCover: false,
    source: "human",
    readMinutes: 2,
    tags: [],
    memberId: null,
    ...over,
  });
  return [
    ...generated,
    extra(31, { title: "100% fun_time", slug: "post-31" }),
    extra(32, { body: "Only the body has the needle phrase here." }),
    extra(33, { excerpt: "The excerpt has the NEEDLE phrase." }),
  ];
}

export const isVisible = (s: Spec) =>
  s.status === "published" && s.publishedAt !== FUTURE;

/** The ids a guest should get, newest first (id breaks ties), worked out in plain JS from the specs. */
export function expectedOrder(
  specs: Spec[],
  keep: (s: Spec) => boolean = () => true,
): string[] {
  return specs
    .filter((s) => isVisible(s) && keep(s))
    .sort((a, b) =>
      a.publishedAt !== b.publishedAt
        ? a.publishedAt < b.publishedAt
          ? 1
          : -1
        : a.id < b.id
          ? 1
          : -1,
    )
    .map((s) => s.id);
}

const q = (v: string | null) =>
  v === null ? "null" : `'${v.replace(/'/g, "''")}'`;

export async function seedBlog(pg: PGlite, specs: Spec[] = postSpecs()) {
  await pg.exec(`
    insert into members (id, slug, stage_name, color_hex, sort_order, status) values
      ('${MEMBER_A}', 'ay', 'Ay', '#FF4F9A', 1, 'published'),
      ('${MEMBER_DRAFT}', 'dee', 'Dee', '#8BE8D4', 3, 'draft');
    ${TAGS.map((t) => `insert into tags (slug, name) values ('${t.slug}', '${t.name}');`).join("\n")}
  `);
  for (const s of specs) {
    const media = `60000000-0000-4000-8000-${hex(s.n)}`;
    if (s.hasCover)
      await pg.exec(`
        insert into media (id, path, url, mime_type, width, height, alt, credit, source_url, license) values
          ('${media}', 'media/b${s.n}.webp', 'https://example.public.blob.vercel-storage.com/b${s.n}.webp', 'image/webp',
           1600, 900, ${s.n === 2 ? "'  Cover alt  '" : "null"}, 'Credit ${s.n}', 'https://example.com/source/${s.n}',
           '${s.licensed ? "licensed" : "todo"}');
      `);
    await pg.exec(`
      insert into posts (id, slug, title, excerpt, body_md, cover_id, member_id, source, status, published_at, read_minutes) values
        ('${s.id}', '${s.slug}', ${q(s.title)}, ${q(s.excerpt)}, ${q(s.body)}, ${s.hasCover ? `'${media}'` : "null"},
         ${s.memberId ? `'${s.memberId}'` : "null"}, '${s.source}', '${s.status}', '${s.publishedAt}',
         ${s.readMinutes === null ? "null" : s.readMinutes});
      ${s.tags.map((t) => `insert into post_tags (post_id, tag_id) select '${s.id}', id from tags where slug = '${t}';`).join("\n")}
    `);
  }
}

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
export const asGuest = <T>(pg: PGlite, fn: (db: ReadDb) => Promise<T>) =>
  as(pg, null, (tx: Transaction) =>
    fn(drizzle(tx as unknown as PGlite, { schema }) as unknown as ReadDb),
  );
