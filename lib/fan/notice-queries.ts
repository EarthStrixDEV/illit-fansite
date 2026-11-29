// Data layer of the AI notice reader. Every function takes the `db` of a transaction: request code passes the one from
// `withUser(userId, ...)` (RLS applies), and only `claimForReading` / `finishJob` / `failJob` take the owner client,
// because the `site_app` role has no UPDATE grant on notice_jobs.
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/lib/db/client";
import {
  eventReminders,
  events,
  eventShows,
  media,
  noticeJobs,
} from "@/lib/db/schema";
import { BANGKOK, KST } from "@/lib/time";
import {
  DAILY_JOB_LIMIT,
  noticeTitle,
  remindAt,
  StoredItems,
  type NoticeItem,
  type NoticeJobState,
  type ReminderKind,
} from "./notice-core";

export class RateLimitError extends Error {
  constructor(readonly limit: number) {
    super(`Daily limit of ${limit} notices reached`);
    this.name = "RateLimitError";
  }
}

export type NoticeJob = {
  id: string;
  state: NoticeJobState;
  model: string | null;
  /** null until the job is done (or when the stored JSON no longer validates). */
  items: NoticeItem[] | null;
  error: string | null;
  createdAt: Date;
  /** The stored image: `media.url`. */
  imageUrl: string;
};

const jobId = z.uuid();

/** Start of the current Thai day: "10 per day" follows the Thai calendar, like the rest of the fan club. */
const THAI_DAY_START = sql`date_trunc('day', now() at time zone ${BANGKOK}::text) at time zone ${BANGKOK}::text`;

async function jobsSince(db: Db, userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(noticeJobs)
    .where(
      and(
        eq(noticeJobs.userId, userId),
        gte(noticeJobs.createdAt, THAI_DAY_START),
      ),
    );
  return row.n;
}

/** How many jobs the user created today (Thai time): a cheap check before the image is stored. */
export const jobsToday = jobsSince;

/**
 * Registers an uploaded image: a `media` row and a `queued` job, in the caller's transaction. The limit is checked
 * here in SQL under a per-user advisory lock, so parallel uploads cannot slip past it. Throws `RateLimitError`
 * (the caller then deletes the stored file).
 */
export async function createJob(
  db: Db,
  userId: string,
  file: {
    path: string;
    url: string;
    mimeType: string;
    width: number | null;
    height: number | null;
  },
): Promise<{ id: string }> {
  await db.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`notice:${userId}`}, 0))`,
  );
  if ((await jobsSince(db, userId)) >= DAILY_JOB_LIMIT)
    throw new RateLimitError(DAILY_JOB_LIMIT);

  // The DB policy `own_notice_insert` lets a fan insert media only for `notices/%`. The licence stays 'todo', so the
  // file is never public content.
  const [m] = await db
    .insert(media)
    .values({
      path: file.path,
      url: file.url,
      mimeType: file.mimeType,
      width: file.width,
      height: file.height,
      alt: "Fan-uploaded schedule notice",
      credit: "Fan upload",
      kind: "graphics",
      uploadedBy: userId,
    })
    .returning({ id: media.id });
  const [j] = await db
    .insert(noticeJobs)
    .values({ userId, imageId: m.id })
    .returning({ id: noticeJobs.id });
  return { id: j.id };
}

const jobSelect = (db: Db) =>
  db
    .select({
      id: noticeJobs.id,
      state: noticeJobs.state,
      model: noticeJobs.model,
      result: noticeJobs.result,
      error: noticeJobs.error,
      createdAt: noticeJobs.createdAt,
      imageUrl: media.url,
    })
    .from(noticeJobs)
    .innerJoin(media, eq(media.id, noticeJobs.imageId));

type JobRow = Awaited<ReturnType<typeof jobSelect>>[number];

function toJob(r: JobRow): NoticeJob {
  const parsed = StoredItems.safeParse(r.result);
  const state = r.state as NoticeJobState;
  return {
    id: r.id,
    state,
    model: r.model,
    items: state === "done" && parsed.success ? parsed.data : null,
    error: r.error,
    createdAt: r.createdAt,
    imageUrl: r.imageUrl,
  };
}

/** One of the user's own jobs (RLS plus an explicit user filter). null when it does not exist or is someone else's. */
export async function getJob(
  db: Db,
  userId: string,
  id: string,
): Promise<NoticeJob | null> {
  if (!jobId.safeParse(id).success) return null;
  const [row] = await jobSelect(db).where(
    and(eq(noticeJobs.id, id), eq(noticeJobs.userId, userId)),
  );
  return row ? toJob(row) : null;
}

/** The user's most recent job, so a refresh does not lose the last reading. */
export async function getLatestJob(
  db: Db,
  userId: string,
): Promise<NoticeJob | null> {
  const [row] = await jobSelect(db)
    .where(eq(noticeJobs.userId, userId))
    .orderBy(desc(noticeJobs.createdAt))
    .limit(1);
  return row ? toJob(row) : null;
}

// ---- state changes (owner client, always after the caller proved the job is the user's) ----------------
/**
 * queued/failed -> reading. false when the job is already being read or is done: a double click cannot pay for
 * the model twice.
 */
export async function claimForReading(
  owner: Db,
  id: string,
  userId: string,
  model: string,
): Promise<boolean> {
  const rows = await owner
    .update(noticeJobs)
    .set({ state: "reading", model, error: null })
    .where(
      and(
        eq(noticeJobs.id, id),
        eq(noticeJobs.userId, userId),
        inArray(noticeJobs.state, ["queued", "failed"]),
      ),
    )
    .returning({ id: noticeJobs.id });
  return rows.length === 1;
}

export async function finishJob(
  owner: Db,
  id: string,
  items: NoticeItem[],
): Promise<void> {
  await owner
    .update(noticeJobs)
    .set({ state: "done", result: items, error: null })
    .where(and(eq(noticeJobs.id, id), eq(noticeJobs.state, "reading")));
}

export async function failJob(
  owner: Db,
  id: string,
  message: string,
): Promise<void> {
  await owner
    .update(noticeJobs)
    .set({ state: "failed", error: message.slice(0, 300) })
    .where(and(eq(noticeJobs.id, id), eq(noticeJobs.state, "reading")));
}

// ---- reminders (own rows, RLS) --------------------------------------------------------------------------
/** Reminder kinds the user has switched on for this job (unsent rows only). */
export async function getReminderKinds(
  db: Db,
  userId: string,
  id: string,
): Promise<ReminderKind[]> {
  if (!jobId.safeParse(id).success) return [];
  const rows = await db
    .selectDistinct({ kind: eventReminders.kind })
    .from(eventReminders)
    .where(
      and(
        eq(eventReminders.userId, userId),
        eq(eventReminders.jobId, id),
        sql`${eventReminders.sentAt} is null`,
      ),
    )
    .orderBy(eventReminders.kind);
  return rows.map((r) => r.kind as ReminderKind);
}

/**
 * Switches a reminder kind on or off for every timed event of a job. The times come from the stored result, never
 * from the browser. Returns how many reminders are set (0 when every moment has passed), or null when there is no
 * finished job of the user's. Nothing sends them yet: there is no notification channel in this repo.
 */
export async function setReminders(
  db: Db,
  userId: string,
  id: string,
  kind: ReminderKind,
  on: boolean,
  now: number,
): Promise<number | null> {
  const job = await getJob(db, userId, id);
  if (!job || job.state !== "done" || !job.items) return null;

  if (!on) {
    await db
      .delete(eventReminders)
      .where(
        and(
          eq(eventReminders.userId, userId),
          eq(eventReminders.jobId, id),
          eq(eventReminders.kind, kind),
          sql`${eventReminders.sentAt} is null`,
        ),
      );
    return 0;
  }
  const rows = job.items.flatMap((it, itemIndex) => {
    const at = it.starts_at ? remindAt(kind, it.starts_at, now) : null;
    return at
      ? [{ userId, jobId: id, itemIndex, kind, remindAt: new Date(at) }]
      : [];
  });
  if (rows.length === 0) return 0;
  await db.insert(eventReminders).values(rows).onConflictDoNothing();
  return rows.length;
}

// ---- send to /schedule (editors: the caller checked the role) -------------------------------------------
export type ScheduleResult = {
  created: number;
  alreadyThere: number;
  skippedNoTime: number;
};

/**
 * Inserts one DRAFT `events` row (with its single show, like the admin form) per timed item. Drafts go through the
 * normal admin review before /schedule shows them: they have no city, venue or source link yet. Sending the same
 * notice again does not duplicate rows. Run it inside `withUser(editorId, ...)`: RLS lets only editors write events.
 */
export async function sendToSchedule(
  db: Db,
  job: NoticeJob,
  indexes?: number[],
): Promise<ScheduleResult> {
  const want = indexes ? new Set(indexes) : null;
  const result: ScheduleResult = {
    created: 0,
    alreadyThere: 0,
    skippedNoTime: 0,
  };
  for (const [i, item] of (job.items ?? []).entries()) {
    if (want && !want.has(i)) continue;
    if (!item.starts_at) {
      result.skippedNoTime++;
      continue;
    }
    const title = noticeTitle(item).slice(0, 200);
    const startsAt = new Date(item.starts_at);
    const [same] = await db
      .select({ id: events.id })
      .from(events)
      .where(and(eq(events.title, title), eq(events.startsAt, startsAt)))
      .limit(1);
    if (same) {
      result.alreadyThere++;
      continue;
    }
    const [row] = await db
      .insert(events)
      .values({
        title,
        eventType: "other",
        startsAt,
        endsAt: startsAt,
        timezone: KST,
        status: "draft",
      })
      .returning({ id: events.id });
    await db.insert(eventShows).values({ eventId: row.id, startsAt });
    result.created++;
  }
  return result;
}
