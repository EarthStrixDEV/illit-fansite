import { and, asc, desc, eq, gt, inArray, lte, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "@/lib/db/schema";
import { AI_TOPICS, type AiTopic } from "@/lib/settings/schema";
import {
  BANGKOK,
  KST,
  dayKeyInZone,
  formatInZone,
  formatKstAndBangkok,
  nextAnniversary,
} from "@/lib/time";
import type { AiContext, AiContextItem } from "./ai-output";

/** The slice of drizzle the AI draft needs. Both the Neon pool and a PGlite-backed db fit it. */
export type AiDb = PgDatabase<PgQueryResultHKT, typeof schema>;

const { albums, events, memberFacts, members, tracks } = schema;

const MS_PER_DAY = 24 * 3600 * 1000;

/** Whole days since 1970-01-01 for a `YYYY-MM-DD` key: the number the daily rotations count in. */
export function dayNumber(dateKey: string): number {
  return Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / MS_PER_DAY);
}

/**
 * The topic for a run date. Deterministic: the enabled topics in the canonical `AI_TOPICS` order,
 * indexed by the day number, so every enabled topic comes up once per cycle and a re-run of the same
 * date lands on the same topic. Null when the admin enabled none.
 */
export function pickTopic(
  enabled: readonly AiTopic[],
  runDate: string,
): AiTopic | null {
  const pool = AI_TOPICS.filter((t) => enabled.includes(t));
  if (pool.length === 0) return null;
  return pool[dayNumber(runDate) % pool.length];
}

export type ContextInput = {
  topic: AiTopic;
  now: Date;
  fandom: { name: string; name_native?: string; debut_date: string };
};

const humanize = (code: string) => code.replace(/_/g, " ");

/** Every item comes from a row the public site already shows; nothing unpublished or unsourced gets in. */
async function nextEvents(
  db: AiDb,
  now: Date,
  limit: number,
): Promise<AiContextItem[]> {
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        eq(events.status, "published"),
        eq(events.isCancelled, false),
        gt(events.startsAt, now),
      ),
    )
    .orderBy(asc(events.startsAt), asc(events.id))
    .limit(limit);

  return rows.map((e) => {
    const facts = [`Type: ${humanize(e.eventType)}`];
    if (e.timeUnknown) {
      // Only the day is known: `starts_at` is a placeholder, so the model gets the venue's date and no time at all.
      facts.push(
        `Date: ${dayKeyInZone(e.startsAt, e.timezone)} (date at the venue)`,
        "Start time: not announced yet",
      );
    } else {
      facts.push(`Starts: ${formatKstAndBangkok(e.startsAt).label}`);
      // The venue's own clock, only when it is a third zone the reader would not already see.
      if (e.timezone !== KST && e.timezone !== BANGKOK) {
        facts.push(
          `Venue local time (${e.timezone}): ${formatInZone(e.startsAt, e.timezone, "datetime")}`,
        );
      }
    }
    const place = [e.venue, e.city, e.country]
      .filter((p): p is string => !!p?.trim())
      .join(", ");
    if (place) facts.push(`Where: ${place}`);
    return {
      id: `event:${e.id}`,
      kind: "event" as const,
      title: e.title,
      facts,
      url: e.sourceUrl ?? undefined,
    };
  });
}

/** Published albums already out (release date today or earlier in Korea), newest first. */
async function releasedAlbums(
  db: AiDb,
  today: string,
  limit?: number,
): Promise<(typeof albums.$inferSelect)[]> {
  const query = db
    .select()
    .from(albums)
    .where(and(eq(albums.status, "published"), lte(albums.releaseDate, today)))
    .orderBy(desc(albums.releaseDate), asc(albums.slug));
  return limit ? query.limit(limit) : query;
}

async function albumItems(
  db: AiDb,
  rows: (typeof albums.$inferSelect)[],
  extra: (album: typeof albums.$inferSelect) => string[] = () => [],
): Promise<AiContextItem[]> {
  if (rows.length === 0) return [];
  const trackRows = await db
    .select({
      albumId: tracks.albumId,
      trackNo: tracks.trackNo,
      title: tracks.title,
      isTitleTrack: tracks.isTitleTrack,
    })
    .from(tracks)
    .where(
      inArray(
        tracks.albumId,
        rows.map((a) => a.id),
      ),
    )
    .orderBy(asc(tracks.albumId), asc(tracks.trackNo));

  return rows.map((a) => {
    const own = trackRows.filter((t) => t.albumId === a.id);
    const facts = [`Type: ${humanize(a.albumType)}`];
    if (a.releaseDate) facts.push(`Release date: ${a.releaseDate}`);
    if (a.description?.trim())
      facts.push(`Description: ${a.description.trim()}`);
    if (a.tracklistComplete && own.length > 0) {
      facts.push(
        `Tracklist: ${own.map((t) => `${t.trackNo}. ${t.title}`).join("; ")}`,
      );
    } else {
      const titleTracks = own.filter((t) => t.isTitleTrack).map((t) => t.title);
      if (titleTracks.length)
        facts.push(`Title track: ${titleTracks.join("; ")}`);
    }
    facts.push(...extra(a));
    return {
      id: `album:${a.slug}`,
      kind: "album" as const,
      title: a.title,
      facts,
      url: a.spotifyUrl ?? undefined,
    };
  });
}

/** The release whose yearly anniversary comes up next, with the date and the number of years. */
async function nextAnniversaryAlbum(
  db: AiDb,
  today: string,
  now: Date,
): Promise<AiContextItem[]> {
  const released = (await releasedAlbums(db, today)).filter(
    (a) => a.releaseDate,
  );
  let best: { album: (typeof released)[number]; at: Date } | null = null;
  for (const album of released) {
    const at = nextAnniversary(album.releaseDate as string, now);
    if (!best || at.getTime() < best.at.getTime()) best = { album, at };
  }
  if (!best) return [];
  const years =
    Number(dayKeyInZone(best.at, KST).slice(0, 4)) -
    Number((best.album.releaseDate as string).slice(0, 4));
  return albumItems(db, [best.album], () => [
    `Next release anniversary: ${dayKeyInZone(best.at, KST)} (Korea date), ${years} ${years === 1 ? "year" : "years"} after release`,
  ]);
}

/**
 * A few member facts the CMS holds with a source link, from published members only.
 * Which ones rotates with the date so the same three do not appear every day.
 * The id's number is the fact's position among that member's sourced facts, so it does not move
 * when the window does.
 */
async function sourcedMemberFacts(
  db: AiDb,
  runDate: string,
  limit: number,
): Promise<AiContextItem[]> {
  const rows = await db
    .select({
      slug: members.slug,
      stageName: members.stageName,
      label: memberFacts.label,
      value: memberFacts.value,
      sourceUrl: memberFacts.sourceUrl,
    })
    .from(memberFacts)
    .innerJoin(members, eq(members.id, memberFacts.memberId))
    .where(
      and(
        eq(members.status, "published"),
        sql`btrim(coalesce(${memberFacts.sourceUrl}, '')) <> ''`,
      ),
    )
    .orderBy(
      asc(members.sortOrder),
      asc(members.slug),
      asc(memberFacts.sortOrder),
      asc(memberFacts.id),
    );
  if (rows.length === 0) return [];

  const seen = new Map<string, number>();
  const numbered = rows.map((r) => {
    const n = (seen.get(r.slug) ?? 0) + 1;
    seen.set(r.slug, n);
    return { ...r, n };
  });
  const start = dayNumber(runDate) % numbered.length;
  const count = Math.min(limit, numbered.length);
  return Array.from({ length: count }, (_, i) => {
    const r = numbered[(start + i) % numbered.length];
    return {
      id: `member:${r.slug}:${r.n}`,
      kind: "member" as const,
      title: r.stageName,
      facts: [`${r.label}: ${r.value}`],
      url: r.sourceUrl ?? undefined,
    };
  });
}

function fandomItem(
  fandom: ContextInput["fandom"],
  topic: AiTopic,
  now: Date,
): AiContextItem {
  const facts = [`Fandom name: ${fandom.name}`];
  if (fandom.name_native)
    facts.push(`Fandom name (native): ${fandom.name_native}`);
  if (topic === "anniversaries") {
    const at = nextAnniversary(fandom.debut_date, now);
    const years =
      Number(dayKeyInZone(at, KST).slice(0, 4)) -
      Number(fandom.debut_date.slice(0, 4));
    facts.push(
      `Debut date: ${fandom.debut_date}`,
      `Next debut anniversary: ${dayKeyInZone(at, KST)} (Korea date), ${years} ${years === 1 ? "year" : "years"} after debut`,
    );
  }
  return { id: "fandom", kind: "fandom", title: fandom.name, facts };
}

/**
 * Builds what the model may write from, for one topic:
 *  - anniversaries: the release whose anniversary is next, the debut anniversary, a few sourced member facts
 *  - schedule: the next published upcoming event
 *  - discography: the latest release and the one before it (tracks included), a few sourced member facts
 *  - fan_events: the next three published upcoming events
 * plus the fandom name. Published rows only; an event needs `starts_at` in the future and is not cancelled,
 * an album needs a release date that has come, a member fact needs a source link and a published member.
 */
export async function buildContext(
  db: AiDb,
  { topic, now, fandom }: ContextInput,
): Promise<AiContext> {
  const today = dayKeyInZone(now, KST);
  const runDate = dayKeyInZone(now, BANGKOK);
  let items: AiContextItem[] = [];

  switch (topic) {
    case "schedule":
      items = await nextEvents(db, now, 1);
      break;
    case "fan_events":
      items = await nextEvents(db, now, 3);
      break;
    case "discography":
      items = [
        ...(await albumItems(db, await releasedAlbums(db, today, 2))),
        ...(await sourcedMemberFacts(db, runDate, 3)),
      ];
      break;
    case "anniversaries":
      items = [
        ...(await nextAnniversaryAlbum(db, today, now)),
        ...(await sourcedMemberFacts(db, runDate, 3)),
      ];
      break;
  }

  return {
    generatedAt: now.toISOString(),
    items: [...items, fandomItem(fandom, topic, now)],
  };
}

/**
 * True when there is something to write about. The fandom name alone is not: a post needs an event or a
 * release to stand on, so a day with neither fails the job instead of asking the model to fill the gap.
 */
export const hasContent = (context: AiContext): boolean =>
  context.items.some((i) => i.kind === "event" || i.kind === "album");
