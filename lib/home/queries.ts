// Public Home read. `readHome` takes any Drizzle Postgres database, so tests run it on PGlite as `site_app`
// (RLS applies). On the site it runs through `cachedRead`, which is a tagged guest read.
// The explicit `published` and license filters repeat what RLS already guarantees, so the query is right on any connection.
// It reuses the Members, Music, Schedule and Blog reads, so the home page can never show what those pages hide.
import {
  and,
  asc,
  eq,
  gt,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { loadBlogPage } from "../blog/public-queries";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { heroSlides, media, memberFacts, members } from "../db/schema";
import { readMemberList, type ReadDb } from "../members/public-queries";
import { safeHttpUrl } from "../members/public-view";
import { readMusic } from "../music/public-queries";
import { latestRelease } from "../music/public-view";
import { readSchedule } from "../schedule/public-queries";
import { nextUpcomingShow } from "../schedule/public-view";
import {
  EMPTY_HOME,
  type HeroSlide,
  type HomeData,
  type HomeMember,
} from "./types";
import { pickCarousel, safeCtaUrl, titleTrackItems } from "./view";

const POSTS_ON_HOME = 3;

/**
 * Published hero slides whose show window includes now, in `sort_order`. A slide whose image is hidden
 * (unknown license, or no usable URL or credit) is dropped: the image is the slide.
 */
export async function readHeroSlides(db: ReadDb): Promise<HeroSlide[]> {
  const rows = await db
    .select({
      id: heroSlides.id,
      headline: heroSlides.headline,
      subline: heroSlides.subline,
      ctaLabel: heroSlides.ctaLabel,
      ctaUrl: heroSlides.ctaUrl,
      url: media.url,
      alt: media.alt,
      credit: media.credit,
      width: media.width,
      height: media.height,
    })
    .from(heroSlides)
    .innerJoin(media, eq(media.id, heroSlides.imageId))
    .where(
      and(
        eq(heroSlides.status, "published"),
        ne(media.license, "todo"),
        or(isNull(heroSlides.showFrom), lte(heroSlides.showFrom, sql`now()`)),
        or(isNull(heroSlides.showUntil), gt(heroSlides.showUntil, sql`now()`)),
      ),
    )
    .orderBy(asc(heroSlides.sortOrder), asc(heroSlides.id));

  return rows.flatMap((row) => {
    const url = safeHttpUrl(row.url);
    if (!url || !row.credit) return [];
    const headline = row.headline?.trim() || null;
    const ctaUrl = safeCtaUrl(row.ctaUrl);
    const ctaLabel = row.ctaLabel?.trim() || null;
    const slide: HeroSlide = {
      id: row.id,
      image: {
        url,
        alt: row.alt?.trim() || headline || "ILLIT highlight",
        credit: row.credit,
        width: row.width,
        height: row.height,
      },
      headline,
      subline: row.subline?.trim() || null,
      // A button needs both a label and a usable link.
      ctaLabel: ctaUrl ? ctaLabel : null,
      ctaUrl: ctaLabel ? ctaUrl : null,
    };
    return [slide];
  });
}

/**
 * Published members in `sort_order` for the photocard row. The back of a card shows ONE fact, and only a fact that
 * has a source link; a member with no sourced fact gets none (never the first unsourced one).
 */
export async function readHomeMembers(db: ReadDb): Promise<HomeMember[]> {
  const list = await readMemberList(db);
  if (list.length === 0) return [];

  const factRows = await db
    .select({
      slug: members.slug,
      label: memberFacts.label,
      value: memberFacts.value,
      sourceUrl: memberFacts.sourceUrl,
    })
    .from(memberFacts)
    .innerJoin(members, eq(members.id, memberFacts.memberId))
    .where(
      and(eq(members.status, "published"), isNotNull(memberFacts.sourceUrl)),
    )
    .orderBy(asc(memberFacts.sortOrder), asc(memberFacts.id));

  const factBySlug = new Map<string, string>();
  for (const f of factRows) {
    if (!safeHttpUrl(f.sourceUrl) || factBySlug.has(f.slug)) continue;
    factBySlug.set(f.slug, `${f.label}: ${f.value}`);
  }

  return list.map((m) => ({
    slug: m.slug,
    stageName: m.stageName,
    nameNative: m.nameNative,
    colorHex: m.colorHex,
    birthDate: m.birthDate,
    nationality: m.nationality,
    avatar: m.avatar,
    fact: factBySlug.get(m.slug) ?? null,
  }));
}

/** Everything the home page shows, in one read. Every part may be empty. */
export async function readHome(db: ReadDb): Promise<HomeData> {
  const [slides, albums, homeMembers, schedule, posts] = await Promise.all([
    readHeroSlides(db),
    readMusic(db),
    readHomeMembers(db),
    readSchedule(db),
    loadBlogPage(db, {
      tag: null,
      q: null,
      cursor: null,
      limit: POSTS_ON_HOME,
    }),
  ]);
  return {
    carousel: pickCarousel(slides, albums),
    members: homeMembers,
    latest: latestRelease(albums),
    titleTracks: titleTrackItems(albums),
    nextEvent: nextUpcomingShow(schedule, new Date()),
    posts: posts.items,
  };
}

/**
 * The home page. Members, music, event and post saves revalidate TAG.home (see lib/cache.ts); slides and the
 * next event also change with the clock (a show window opens or closes, a show starts), so the read expires by time too.
 */
export const getHome = cachedRead(
  "home:all",
  [TAG.home],
  (db) => readHome(db),
  EMPTY_HOME,
  { revalidate: 300 },
);
