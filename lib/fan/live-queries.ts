import { sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { sqlState } from "./errors";
import { logFanActivity } from "./activity";
import {
  FEED_BATCH,
  FEED_PAGE,
  toneOf,
  type FeedMessage,
  type FeedResponse,
  type LiveFailure,
} from "./live-core";

// Comeback waiting room data. Every function takes the `db` of a `withUser(userId, ...)` transaction on `site_app`, so
// RLS applies: guests read countdowns, rooms and counts but not the chat; chat and cheers need a signed-in, unbanned fan.

export interface LiveRoomInfo {
  id: string;
  opensAt: string;
  closesAt: string;
  slowModeSec: number;
  cheers: number;
  online: number;
}
export interface LiveCountdown {
  id: string;
  title: string;
  kind: "comeback" | "anniversary" | "release";
  targetAt: string;
}
export interface LiveView {
  countdown: LiveCountdown;
  room: LiveRoomInfo | null;
}

export class LiveError extends Error {
  constructor(
    readonly kind: LiveFailure,
    readonly slowModeSec?: number,
  ) {
    super(kind);
  }
}

/**
 * Postgres errors of the waiting room as a LiveError: H2H01 slow mode, H2H03 room closed, 28000 not signed in,
 * 42501 RLS or banned, 23503 unknown room. Anything else is rethrown untouched.
 */
export function toLiveError(e: unknown, slowModeSec?: number): never {
  switch (sqlState(e)) {
    case "H2H01":
      throw new LiveError("slow_mode", slowModeSec);
    case "H2H03":
      throw new LiveError("closed");
    case "28000":
      throw new LiveError("sign_in");
    case "42501":
      throw new LiveError("not_allowed");
    case "23503":
      throw new LiveError("not_found");
    default:
      throw e;
  }
}

const FALLBACK_NAME = "GLLIT fan";
const nameOf = (displayName: string | null) =>
  displayName?.trim().slice(0, 40) || FALLBACK_NAME;

type ViewRow = {
  c_id: string;
  title: string;
  kind: LiveCountdown["kind"];
  target_at: string;
  room_id: string | null;
  opens_at: string | null;
  closes_at: string | null;
  slow_mode_sec: number | null;
  cheers: string | number | null;
  online: number | null;
};
const iso = (v: string) => new Date(v).toISOString();

/** A published countdown and its waiting room (null room when no live_rooms row exists yet). Guests allowed. */
export async function getLiveView(
  db: Db,
  countdownId: string,
): Promise<LiveView | null> {
  const { rows } = await db.execute<ViewRow>(sql`
    select c.id as c_id, c.title, c.kind, to_json(c.target_at) #>> '{}' as target_at,
           r.id as room_id, to_json(r.opens_at) #>> '{}' as opens_at, to_json(r.closes_at) #>> '{}' as closes_at, r.slow_mode_sec, r.cheers,
           case when r.id is null then null else app.online_count(r.id) end as online
      from countdowns c
      left join live_rooms r on r.countdown_id = c.id
     where c.id = ${countdownId}::uuid and c.status = 'published'
  `);
  const row = rows[0];
  if (!row) return null;
  return {
    countdown: {
      id: row.c_id,
      title: row.title,
      kind: row.kind,
      targetAt: iso(row.target_at),
    },
    room: row.room_id
      ? {
          id: row.room_id,
          opensAt: iso(row.opens_at!),
          closesAt: iso(row.closes_at!),
          slowModeSec: row.slow_mode_sec ?? 5,
          cheers: Number(row.cheers ?? 0),
          online: row.online ?? 0,
        }
      : null,
  };
}

/**
 * Presence upsert. Signed-in fans are keyed by user id, guests by the anonymous id from their localStorage.
 * Returns the online count (app.online_count, 45 s window) so the caller answers in one round trip.
 */
export async function heartbeat(
  db: Db,
  userId: string | null,
  roomId: string,
  anonId: string | null,
): Promise<number> {
  if (userId === null && anonId === null)
    throw new Error("heartbeat needs a user or an anon id");
  try {
    if (userId !== null) {
      await db.execute(sql`
        insert into live_presence (room_id, user_id) values (${roomId}::uuid, ${userId})
        on conflict (room_id, user_id) where user_id is not null do update set seen_at = now()
      `);
    } else {
      await db.execute(sql`
        insert into live_presence (room_id, anon_id) values (${roomId}::uuid, ${anonId})
        on conflict (room_id, anon_id) where anon_id is not null do update set seen_at = now()
      `);
    }
    const { rows } = await db.execute<{ n: number }>(
      sql`select app.online_count(${roomId}::uuid) as n`,
    );
    return rows[0].n;
  } catch (e) {
    return toLiveError(e);
  }
}

type MessageRow = {
  id: string | number;
  body: string;
  at: string;
  display_name: string | null;
  user_id: string;
};
const toMessage = (m: MessageRow): FeedMessage => ({
  id: Number(m.id),
  name: nameOf(m.display_name),
  body: m.body,
  at: iso(m.at),
  tone: toneOf(m.user_id),
});

/**
 * One poll. `after` is the last message id the client has (0 or null = the latest page). Guests get counts only (RLS hides
 * the chat). Display names come from `public_profiles` (a banned author keeps a message, under the fallback name).
 * Returns null when the room does not exist.
 */
export async function getFeed(
  db: Db,
  userId: string | null,
  roomId: string,
  after: number | null,
  now: () => number = Date.now,
): Promise<FeedResponse | null> {
  const { rows: rooms } = await db.execute<{
    cheers: string | number;
    online: number;
  }>(sql`
    select r.cheers, app.online_count(r.id) as online from live_rooms r where r.id = ${roomId}::uuid
  `);
  const room = rooms[0];
  if (!room) return null;

  let messages: FeedMessage[] = [];
  if (userId !== null) {
    const { rows } = after
      ? await db.execute<MessageRow>(sql`
          select m.id, m.body, to_json(m.created_at) #>> '{}' as at, p.display_name, m.user_id
            from live_messages m left join public_profiles p on p.id = m.user_id
           where m.room_id = ${roomId}::uuid and m.id > ${after}
           order by m.id limit ${FEED_BATCH}
        `)
      : await db.execute<MessageRow>(sql`
          select * from (
            select m.id, m.body, to_json(m.created_at) #>> '{}' as at, p.display_name, m.user_id
              from live_messages m left join public_profiles p on p.id = m.user_id
             where m.room_id = ${roomId}::uuid
             order by m.id desc limit ${FEED_PAGE}
          ) t order by id
        `);
    messages = rows.map(toMessage);
  }
  return {
    serverNow: now(),
    cheers: Number(room.cheers),
    online: room.online,
    canRead: userId !== null,
    messages,
  };
}

/** Posts a chat message. Slow mode (trigger) and RLS (room open, not banned) decide; refusals become LiveError. */
export async function postMessage(
  db: Db,
  userId: string,
  roomId: string,
  body: string,
): Promise<FeedMessage> {
  const { rows: rooms } = await db.execute<{
    slow_mode_sec: number;
    open: boolean;
  }>(sql`
    select slow_mode_sec, (now() between opens_at and closes_at) as open
      from live_rooms where id = ${roomId}::uuid
  `);
  const room = rooms[0];
  if (!room) throw new LiveError("not_found");
  if (!room.open) throw new LiveError("closed");
  try {
    const { rows } = await db.execute<MessageRow>(sql`
      with ins as (
        insert into live_messages (room_id, user_id, body)
        values (${roomId}::uuid, ${userId}, ${body})
        returning id, body, to_json(created_at) #>> '{}' as created_at, user_id
      )
      select ins.id, ins.body, ins.created_at as at, p.display_name, ins.user_id
        from ins left join public_profiles p on p.id = ins.user_id
    `);
    return toMessage(rows[0]);
  } catch (e) {
    return toLiveError(e, room.slow_mode_sec);
  }
}

/** Adds one cheer (app.cheer: signed in, unbanned, room open). Returns the new total. */
export async function cheer(db: Db, roomId: string): Promise<number> {
  try {
    const { rows } = await db.execute<{ total: string | number }>(
      sql`select app.cheer(${roomId}::uuid) as total`,
    );
    return Number(rows[0].total);
  } catch (e) {
    return toLiveError(e);
  }
}

/**
 * Logs "I was here" once the countdown reached zero (3 s grace for clock skew) while the room is open.
 * app.log_fan_activity is idempotent per user, countdown and Thai day. Returns false when it is too early or the room
 * is closed.
 */
export async function logAttendance(db: Db, roomId: string): Promise<boolean> {
  const { rows } = await db.execute<{ countdown_id: string; ok: boolean }>(sql`
    select r.countdown_id,
           (c.target_at <= now() + interval '3 seconds' and now() between r.opens_at and r.closes_at) as ok
      from live_rooms r join countdowns c on c.id = r.countdown_id
     where r.id = ${roomId}::uuid
  `);
  const room = rows[0];
  if (!room) throw new LiveError("not_found");
  if (!room.ok) return false;
  try {
    await logFanActivity(db, "live_attend", room.countdown_id);
    return true;
  } catch (e) {
    return toLiveError(e);
  }
}
