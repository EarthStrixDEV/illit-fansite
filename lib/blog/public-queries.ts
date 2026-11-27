// Public Blog reads. The `load*` functions take any Drizzle Postgres database, so tests run them on PGlite as
// `site_app` (RLS applies). The /blog pages read them through `cachedRead` (a tagged guest read) and /api/blog reads
// `loadBlogPage` through `withUser(null, ...)`.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
// Covers come from a left join on `media`: RLS hides unlicensed media, so such a post still lists, without a cover.
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { postTags as postTagKeys, TAG } from "../cache";
import { cachedRead } from "../db/public";
import { media, members, posts, postTags, tags } from "../db/schema";
import { safeHttpUrl } from "../members/public-view";
import type { ReadDb } from "../members/public-queries";
import {
  cursorScope,
  decodeCursor,
  encodeCursor,
  type BlogCursorKey,
} from "./public-cursor";
import type {
  BlogCalendar,
  BlogCalendarDay,
  BlogCard,
  BlogCover,
  BlogNeighbour,
  BlogPage,
  BlogPost,
  BlogTagCount,
  BlogTagRef,
} from "./public-types";
import { cleanQuery, monthRange } from "./public-view";
import { excerptFrom, readingMinutes } from "./text";

/** The cursor was malformed, tampered with, or issued for other filters. */
export class InvalidCursorError extends Error {
  constructor() {
    super("Invalid cursor");
  }
}

const MAX_LIMIT = 50;
const RELATED_LIMIT = 3;
const SLUG_LIMIT = 200;
const EMPTY_PAGE: BlogPage = { items: [], nextCursor: null };

/** Microsecond-exact text of `published_at`: a JS Date would round it and break "after this row" comparisons. */
const publishedKey = sql<string>`to_char(${posts.publishedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Published and not scheduled for later. RLS says the same; repeating it keeps the query right on any connection. */
const visible = and(
  eq(posts.status, "published"),
  lte(posts.publishedAt, sql`now()`),
);

/** Escapes `\`, `%` and `_` so a search term is matched as plain text by `ilike`. */
export const escapeLike = (text: string): string =>
  text.replace(/[\\%_]/g, (ch) => `\\${ch}`);

// ---------- Cards ----------

const cardCols = {
  id: posts.id,
  slug: posts.slug,
  title: posts.title,
  excerpt: posts.excerpt,
  source: posts.source,
  readMinutes: posts.readMinutes,
  publishedAt: publishedKey,
  // The body only travels when a card has to derive its excerpt or reading time from it.
  body: sql<
    string | null
  >`case when ${posts.readMinutes} is null or ${posts.excerpt} is null or btrim(${posts.excerpt}) = '' then ${posts.bodyMd} end`,
  coverUrl: media.url,
  coverAlt: media.alt,
  coverWidth: media.width,
  coverHeight: media.height,
  coverCredit: media.credit,
  coverSourceUrl: media.sourceUrl,
};

type CardRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  source: string;
  readMinutes: number | null;
  publishedAt: string;
  body: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  coverWidth: number | null;
  coverHeight: number | null;
  coverCredit: string | null;
  coverSourceUrl: string | null;
};

const selectCards = (db: ReadDb) =>
  db.select(cardCols).from(posts).leftJoin(media, eq(media.id, posts.coverId));

function coverOf(row: CardRow): BlogCover | null {
  const url = safeHttpUrl(row.coverUrl);
  if (!url || row.coverCredit === null) return null;
  return {
    url,
    alt: row.coverAlt?.trim() || `Cover image for ${row.title}`,
    width: row.coverWidth,
    height: row.coverHeight,
    credit: row.coverCredit,
    sourceUrl: safeHttpUrl(row.coverSourceUrl),
  };
}

function toCard(row: CardRow, tagRefs: BlogTagRef[]): BlogCard {
  const body = row.body ?? "";
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt?.trim() || excerptFrom(body),
    publishedAt: row.publishedAt,
    readMinutes: row.readMinutes ?? readingMinutes(body),
    isAi: row.source === "ai",
    cover: coverOf(row),
    tags: tagRefs,
  };
}

/** The tags of each post, by name, in one query. */
async function tagsByPost(
  db: ReadDb,
  ids: string[],
): Promise<Map<string, BlogTagRef[]>> {
  const out = new Map<string, BlogTagRef[]>();
  if (ids.length === 0) return out;
  const rows = await db
    .select({ postId: postTags.postId, slug: tags.slug, name: tags.name })
    .from(postTags)
    .innerJoin(tags, eq(tags.id, postTags.tagId))
    .where(inArray(postTags.postId, ids))
    .orderBy(asc(tags.name), asc(tags.slug));
  for (const row of rows) {
    if (!row.postId) continue;
    const list = out.get(row.postId) ?? [];
    list.push({ slug: row.slug, name: row.name });
    out.set(row.postId, list);
  }
  return out;
}

async function toCards(db: ReadDb, rows: CardRow[]): Promise<BlogCard[]> {
  const byPost = await tagsByPost(
    db,
    rows.map((r) => r.id),
  );
  return rows.map((row) => toCard(row, byPost.get(row.id) ?? []));
}

// ---------- The list ----------

/**
 * One page of published posts, newest first. `tag` is a tag slug (a slug nobody has gives an empty page); `q` is a
 * search text matched against title, excerpt and body; `exclude` leaves one post out by slug. Throws
 * `InvalidCursorError` for a cursor that does not belong to these filters.
 */
export async function loadBlogPage(
  db: ReadDb,
  opts: {
    tag: string | null;
    q: string | null;
    exclude?: string | null;
    cursor: string | null;
    limit: number;
  },
): Promise<BlogPage> {
  const limit = Math.min(Math.max(1, Math.floor(opts.limit)), MAX_LIMIT);
  const q = cleanQuery(opts.q);
  const scope = cursorScope(opts.tag, q);
  const key = opts.cursor ? decodeCursor(opts.cursor, scope) : null;
  if (opts.cursor && !key) throw new InvalidCursorError();
  const pattern = q ? `%${escapeLike(q)}%` : null;

  const rows = await selectCards(db)
    .where(
      and(
        visible,
        opts.tag
          ? inArray(
              posts.id,
              db
                .select({ id: postTags.postId })
                .from(postTags)
                .innerJoin(tags, eq(tags.id, postTags.tagId))
                .where(eq(tags.slug, opts.tag)),
            )
          : undefined,
        pattern
          ? or(
              ilike(posts.title, pattern),
              ilike(posts.excerpt, pattern),
              ilike(posts.bodyMd, pattern),
            )
          : undefined,
        opts.exclude ? ne(posts.slug, opts.exclude) : undefined,
        key
          ? sql`(${posts.publishedAt}, ${posts.id}) < (${key.publishedAt}::timestamptz, ${key.id}::uuid)`
          : undefined,
      ),
    )
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(limit + 1);

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const cursorKey: BlogCursorKey | null =
    rows.length > limit && last
      ? { publishedAt: last.publishedAt, id: last.id }
      : null;
  return {
    items: await toCards(db, page),
    nextCursor: cursorKey ? encodeCursor(cursorKey, scope) : null,
  };
}

/** Tags that have published posts, with counts, by name. */
export async function loadBlogTags(db: ReadDb): Promise<BlogTagCount[]> {
  return db
    .select({
      slug: tags.slug,
      name: tags.name,
      count: sql<number>`count(*)::int`,
    })
    .from(tags)
    .innerJoin(postTags, eq(postTags.tagId, tags.id))
    .innerJoin(posts, eq(posts.id, postTags.postId))
    .where(visible)
    .groupBy(tags.id, tags.slug, tags.name)
    .orderBy(asc(tags.name), asc(tags.slug));
}

/** The days of `month` (`YYYY-MM`, UTC) that have a post, each with its newest post. */
export async function loadBlogCalendar(
  db: ReadDb,
  month: string,
): Promise<BlogCalendar> {
  const range = monthRange(month);
  if (!range) return { month, days: [] };
  const rows = await db
    .select({
      slug: posts.slug,
      title: posts.title,
      date: sql<string>`to_char(${posts.publishedAt} at time zone 'UTC', 'YYYY-MM-DD')`,
    })
    .from(posts)
    .where(
      and(
        visible,
        sql`${posts.publishedAt} >= ${range.start}::timestamptz`,
        sql`${posts.publishedAt} < ${range.end}::timestamptz`,
      ),
    )
    .orderBy(desc(posts.publishedAt), desc(posts.id));
  // Newest first, so the first row of a day is the day's newest post.
  const days = new Map<string, BlogCalendarDay>();
  for (const row of rows) if (!days.has(row.date)) days.set(row.date, row);
  return {
    month,
    days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

/** Slugs of the newest published posts, for `generateStaticParams`. */
export async function loadBlogSlugs(db: ReadDb): Promise<string[]> {
  const rows = await db
    .select({ slug: posts.slug })
    .from(posts)
    .where(visible)
    .orderBy(desc(posts.publishedAt), desc(posts.id))
    .limit(SLUG_LIMIT);
  return rows.map((r) => r.slug);
}

// ---------- One post ----------

/** One published post with its body, neighbours and related posts, or null for an unknown or unpublished slug. */
export async function loadBlogPost(
  db: ReadDb,
  slug: string,
): Promise<BlogPost | null> {
  const [row] = await db
    .select({
      ...cardCols,
      bodyMd: posts.bodyMd,
      memberSlug: members.slug,
      memberName: members.stageName,
    })
    .from(posts)
    .leftJoin(media, eq(media.id, posts.coverId))
    .leftJoin(
      members,
      and(eq(members.id, posts.memberId), eq(members.status, "published")),
    )
    .where(and(eq(posts.slug, slug), visible))
    .limit(1);
  if (!row) return null;

  const after = (op: "<" | ">") =>
    sql`(${posts.publishedAt}, ${posts.id}) ${sql.raw(op)} (${row.publishedAt}::timestamptz, ${row.id}::uuid)`;
  const neighbour = async (op: "<" | ">"): Promise<BlogNeighbour | null> => {
    const [n] = await db
      .select({
        slug: posts.slug,
        title: posts.title,
        publishedAt: publishedKey,
      })
      .from(posts)
      .where(and(visible, after(op)))
      .orderBy(
        op === "<" ? desc(posts.publishedAt) : asc(posts.publishedAt),
        op === "<" ? desc(posts.id) : asc(posts.id),
      )
      .limit(1);
    return n ?? null;
  };
  // Posts that share the most tags come first, then the newest.
  const shared = sql<number>`(select count(*)::int from post_tags pt where pt.post_id = ${posts.id} and pt.tag_id in (select tag_id from post_tags where post_id = ${row.id}::uuid))`;
  const relatedRows = () =>
    selectCards(db)
      .where(and(visible, ne(posts.id, row.id)))
      .orderBy(desc(shared), desc(posts.publishedAt), desc(posts.id))
      .limit(RELATED_LIMIT);

  const [own, prev, next, related] = await Promise.all([
    tagsByPost(db, [row.id]),
    neighbour("<"),
    neighbour(">"),
    relatedRows(),
  ]);
  const card = toCard({ ...row, body: row.bodyMd }, own.get(row.id) ?? []);
  return {
    ...card,
    bodyMd: row.bodyMd,
    member:
      row.memberSlug && row.memberName
        ? { slug: row.memberSlug, stageName: row.memberName }
        : null,
    prev,
    next,
    related: await toCards(db, related),
  };
}

// ---------- The pages' cached reads ----------
// A post save revalidates TAG.posts (and the post's own tag), so these refresh when a post is published or edited.
// A post scheduled for later goes public by the clock, with no save at that moment, so every read also expires by time.
const SCHEDULE_REFRESH = { revalidate: 300 };

/** The first page for a view. Arguments are plain values because they become part of the cache key. */
export const getFirstBlogPage = cachedRead(
  "blog:first",
  [TAG.posts],
  (db, tag: string | null, exclude: string | null, limit: number) =>
    loadBlogPage(db, { tag, q: null, exclude, cursor: null, limit }),
  EMPTY_PAGE,
  SCHEDULE_REFRESH,
);

export const getBlogTags = cachedRead(
  "blog:tags",
  [TAG.posts],
  loadBlogTags,
  [] as BlogTagCount[],
  SCHEDULE_REFRESH,
);

export const getBlogCalendar = cachedRead(
  "blog:calendar",
  [TAG.posts],
  loadBlogCalendar,
  { month: "", days: [] } as BlogCalendar,
  SCHEDULE_REFRESH,
);

/** One post's page. A member save refreshes it too, because the post links to the member. */
export const getBlogPost = cachedRead(
  "blog:post",
  (slug: string) => [...postTagKeys(slug), TAG.members],
  loadBlogPost,
  null as BlogPost | null,
  SCHEDULE_REFRESH,
);

const getSlugs = cachedRead(
  "blog:slugs",
  [TAG.posts],
  loadBlogSlugs,
  [] as string[],
  SCHEDULE_REFRESH,
);

/** For `generateStaticParams`. Empty when there is no database (a build or dev server without credentials). */
export async function listBlogSlugs(): Promise<string[]> {
  if (!process.env.DATABASE_URL_APP) return [];
  return getSlugs();
}
