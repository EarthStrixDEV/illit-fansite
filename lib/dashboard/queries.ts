// Admin dashboard reads. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser as an editor, so RLS applies) and on PGlite in tests.
import { and, desc, eq, gt, lte, sql } from "drizzle-orm";
import type {
  AnyPgColumn,
  PgDatabase,
  PgQueryResultHKT,
  PgTable,
} from "drizzle-orm/pg-core";
import {
  activityLog,
  aiJobs,
  albums,
  events,
  heroSlides,
  members,
  pages,
  photos,
  posts,
  profiles,
} from "../db/schema";
import type * as schema from "../db/schema";
import {
  ACTIVITY_LIMIT,
  EVENT_WINDOW_DAYS,
  type ActivityItem,
  type AiWaiting,
  type Dashboard,
  type DraftCounts,
  type UpcomingEvent,
} from "./types";

export type DashboardDb = PgDatabase<PgQueryResultHKT, typeof schema>;

/** A count of draft rows per table. Run one after another: a withUser transaction is one connection. */
export async function loadDraftCounts(db: DashboardDb): Promise<DraftCounts> {
  const drafts = async (
    table: PgTable & { status: AnyPgColumn },
  ): Promise<number> => {
    const [row] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(table)
      .where(eq(table.status, "draft"));
    return row.n;
  };
  return {
    members: await drafts(members),
    albums: await drafts(albums),
    posts: await drafts(posts),
    events: await drafts(events),
    photos: await drafts(photos),
    heroSlides: await drafts(heroSlides),
    pages: await drafts(pages),
  };
}

export async function loadAiWaiting(db: DashboardDb): Promise<AiWaiting> {
  const [{ waiting }] = await db
    .select({ waiting: sql<number>`count(*)::int` })
    .from(aiJobs)
    .where(eq(aiJobs.state, "drafted"));
  const [last] = await db
    .select({
      runDate: aiJobs.runDate,
      state: aiJobs.state,
      error: aiJobs.error,
    })
    .from(aiJobs)
    .orderBy(desc(aiJobs.runDate))
    .limit(1);
  return { waiting, last: last ?? null };
}

/** Events that start from now to `days` ahead, soonest first. Editors see drafts and cancelled ones too, flagged. */
export async function loadUpcomingEvents(
  db: DashboardDb,
  now: Date,
  days = EVENT_WINDOW_DAYS,
): Promise<UpcomingEvent[]> {
  const until = new Date(now.getTime() + days * 86_400_000);
  const rows = await db
    .select({
      id: events.id,
      title: events.title,
      eventType: events.eventType,
      startsAt: events.startsAt,
      timezone: events.timezone,
      timeUnknown: events.timeUnknown,
      city: events.city,
      status: events.status,
      isCancelled: events.isCancelled,
    })
    .from(events)
    .where(and(gt(events.startsAt, now), lte(events.startsAt, until)))
    .orderBy(events.startsAt, events.id);
  return rows.map((r) => ({ ...r, startsAt: r.startsAt.toISOString() }));
}

/**
 * The newest log rows. An update logs `{old, new}` and an insert or delete logs the row itself,
 * so the label is read from `new` when there is one.
 */
export async function loadActivity(
  db: DashboardDb,
  limit = ACTIVITY_LIMIT,
): Promise<ActivityItem[]> {
  const row = sql`coalesce(${activityLog.diff} -> 'new', ${activityLog.diff})`;
  const rows = await db
    .select({
      id: activityLog.id,
      action: activityLog.action,
      entity: activityLog.entity,
      label: sql<
        string | null
      >`coalesce(${row} ->> 'title', ${row} ->> 'stage_name', ${row} ->> 'headline', ${row} ->> 'slug', ${row} ->> 'key')`,
      actor: profiles.displayName,
      at: activityLog.createdAt,
    })
    .from(activityLog)
    .leftJoin(profiles, eq(profiles.id, activityLog.actorId))
    .orderBy(desc(activityLog.createdAt), desc(activityLog.id))
    .limit(limit);
  return rows.map((r) => ({ ...r, at: r.at.toISOString() }));
}

export async function loadDashboard(
  db: DashboardDb,
  now: Date = new Date(),
): Promise<Dashboard> {
  return {
    drafts: await loadDraftCounts(db),
    ai: await loadAiWaiting(db),
    events: await loadUpcomingEvents(db, now),
    activity: await loadActivity(db),
  };
}
