import { sql } from "drizzle-orm";
import { logFanActivity, type FanDb } from "./activity";
import type {
  BinderAlbum,
  BinderCard,
  MyTrade,
  SlotState,
  TradeCommand,
  TradeMatch,
  TradeState,
} from "./binder-logic";

// Photocard binder + trades. Every function takes the `db` of a `withUser(userId, ...)` transaction on `site_app`, so
// RLS applies (fan_cards / trade_requests are party-only, photocards are published-only). Cross-fan matching goes
// through the narrow definer functions of drizzle/0002_fan.sql (`app.my_trade_matches`, `app.can_trade`); the core
// `app.trade_pairs` is owner-only and used by the match-trades cron (lib/fan/binder-cron.ts).
// Database errors (42501, 23514, ...) are not caught here: the route maps them.

/** Rows of a raw `db.execute` result (node-postgres style `{ rows }`, as neon-serverless and PGlite return). */
function rowsOf<T>(res: unknown): T[] {
  if (Array.isArray(res)) return res as T[];
  return ((res as { rows?: T[] } | null)?.rows ?? []) as T[];
}

/** Published albums that have at least one published card, newest first (the first one is the default). */
export async function listBinderAlbums(db: FanDb): Promise<BinderAlbum[]> {
  const res = await db.execute(sql`
    select a.id, a.title, count(pc.id)::int as cards
      from albums a
      join photocards pc on pc.album_id = a.id and pc.status = 'published'
      join members m on m.id = pc.member_id and m.status = 'published'
     where a.status = 'published'
     group by a.id, a.title, a.release_date
     order by a.release_date desc nulls last, a.title
  `);
  return rowsOf<BinderAlbum>(res);
}

/** The album shown: the requested one when it is in `albums`, else the first (latest) one, else null. */
export function pickAlbumId(
  albums: readonly BinderAlbum[],
  requested: string | null | undefined,
): string | null {
  if (requested && albums.some((a) => a.id === requested)) return requested;
  return albums[0]?.id ?? null;
}

/** One album's published cards with the viewer's state for each (no fan_cards row = missing). */
export async function getBinderCards(
  db: FanDb,
  userId: string,
  albumId: string,
): Promise<BinderCard[]> {
  const res = await db.execute(sql`
    select pc.id, m.stage_name, m.color_hex, pc.version, fc.state,
           md.url as image_url, md.alt as image_alt, md.credit as image_credit
      from photocards pc
      join members m on m.id = pc.member_id and m.status = 'published'
      left join fan_cards fc on fc.photocard_id = pc.id and fc.user_id = ${userId}
      left join media md on md.id = pc.image_id and md.license <> 'todo'
     where pc.album_id = ${albumId}::uuid and pc.status = 'published'
     order by pc.sort_order, m.sort_order, pc.version
  `);
  return rowsOf<{
    id: string;
    stage_name: string;
    color_hex: string | null;
    version: string;
    state: "have" | "want" | null;
    image_url: string | null;
    image_alt: string | null;
    image_credit: string | null;
  }>(res).map((r) => ({
    id: r.id,
    memberName: r.stage_name,
    color: r.color_hex,
    version: r.version,
    state: r.state ?? "missing",
    image: r.image_url
      ? {
          url: r.image_url,
          alt: r.image_alt,
          credit: r.image_credit ?? "",
        }
      : null,
  }));
}

/** Top matches for the viewer (one per partner, most possible swaps first). Pass an album to keep both cards in it. */
export async function getTradeMatches(
  db: FanDb,
  albumId: string | null,
  limit = 3,
): Promise<TradeMatch[]> {
  const res = await db.execute(sql`
    select m.partner_id, m.partner_name, m.options,
           g.id as give_id, gm.stage_name as give_member, g.version as give_ver,
           t.id as get_id, tm.stage_name as get_member, t.version as get_ver
      from app.my_trade_matches(${albumId}::uuid, ${limit}::int) m
      join photocards g on g.id = m.give_card_id join members gm on gm.id = g.member_id
      join photocards t on t.id = m.get_card_id join members tm on tm.id = t.member_id
     order by m.options desc, m.partner_id
  `);
  return rowsOf<{
    partner_id: string;
    partner_name: string;
    options: number;
    give_id: string;
    give_member: string;
    give_ver: string;
    get_id: string;
    get_member: string;
    get_ver: string;
  }>(res).map((r) => ({
    partnerId: r.partner_id,
    partnerName: r.partner_name,
    options: r.options,
    give: { id: r.give_id, memberName: r.give_member, version: r.give_ver },
    get: { id: r.get_id, memberName: r.get_member, version: r.get_ver },
  }));
}

/** The viewer's trades (either side), newest first, cancelled ones left out. `give`/`get` are from the viewer's side. */
export async function getMyTrades(
  db: FanDb,
  userId: string,
): Promise<MyTrade[]> {
  const res = await db.execute(sql`
    select t.id, t.state, (t.from_user = ${userId}) as outgoing,
           coalesce(nullif(btrim(pp.display_name), ''), 'GLLIT fan') as partner_name,
           gm.stage_name || ' ver. ' || g.version as give,
           tm.stage_name || ' ver. ' || c.version as get,
           t.tracking_no, coalesce(t.shipped_by = ${userId}, false) as shipped_by_me,
           case when t.from_user = ${userId} then t.rating_from else t.rating_to end as my_rating,
           case when t.from_user = ${userId} then t.rating_to else t.rating_from end as their_rating,
           to_json(t.created_at) #>> '{}' as created_at
      from trade_requests t
      left join public_profiles pp on pp.id = case when t.from_user = ${userId} then t.to_user else t.from_user end
      left join photocards g on g.id = case when t.from_user = ${userId} then t.give_card_id else t.get_card_id end
      left join members gm on gm.id = g.member_id
      left join photocards c on c.id = case when t.from_user = ${userId} then t.get_card_id else t.give_card_id end
      left join members tm on tm.id = c.member_id
     where t.state <> 'cancelled'
     order by t.created_at desc limit 20
  `);
  return rowsOf<{
    id: string;
    state: TradeState;
    outgoing: boolean;
    partner_name: string;
    give: string | null;
    get: string | null;
    tracking_no: string | null;
    shipped_by_me: boolean;
    my_rating: number | null;
    their_rating: number | null;
    created_at: string;
  }>(res).map((r) => ({
    id: r.id,
    state: r.state,
    outgoing: r.outgoing,
    partnerName: r.partner_name,
    give: r.give ?? "a card",
    get: r.get ?? "a card",
    trackingNo: r.tracking_no,
    shippedByMe: r.shipped_by_me,
    myRating: r.my_rating,
    theirRating: r.their_rating,
    createdAt: r.created_at,
  }));
}

/**
 * Sets one slot. `missing` deletes the row. The row is written only when the card (and its member) is published, and a
 * card that becomes `have` is logged through app.log_fan_activity('card') (idempotent per card: toggling cannot farm
 * the counter). Returns false when the card does not exist or is not published.
 */
export async function setCardState(
  db: FanDb,
  userId: string,
  photocardId: string,
  state: SlotState,
): Promise<boolean> {
  if (state === "missing") {
    await db.execute(
      sql`delete from fan_cards where user_id = ${userId} and photocard_id = ${photocardId}::uuid`,
    );
    return true;
  }
  const res = await db.execute(sql`
    insert into fan_cards (user_id, photocard_id, state)
    select ${userId}, pc.id, ${state}
      from photocards pc join members m on m.id = pc.member_id and m.status = 'published'
     where pc.id = ${photocardId}::uuid and pc.status = 'published'
    on conflict (user_id, photocard_id) do update set state = excluded.state, updated_at = now()
    returning state
  `);
  if (rowsOf(res).length === 0) return false;
  if (state === "have") await logFanActivity(db, "card", photocardId);
  return true;
}

export type TradeResult = { ok: true; id: string } | { ok: false };

/** Inserts a `pending` request, only when app.can_trade() says the two fans really match on exactly these cards. */
export async function sendTradeRequest(
  db: FanDb,
  userId: string,
  t: { partnerId: string; giveCardId: string; getCardId: string },
): Promise<TradeResult> {
  const res = await db.execute(sql`
    insert into trade_requests (from_user, to_user, give_card_id, get_card_id)
    select ${userId}, ${t.partnerId}, ${t.giveCardId}::uuid, ${t.getCardId}::uuid
     where app.can_trade(${t.partnerId}, ${t.giveCardId}::uuid, ${t.getCardId}::uuid)
    returning id
  `);
  const row = rowsOf<{ id: string }>(res)[0];
  return row ? { ok: true, id: row.id } : { ok: false };
}

/**
 * One lifecycle step. The WHERE clause pins the expected current state (`{ ok: false }` = the trade is not in that
 * state or is not yours: refresh); app.trade_state_guard enforces who may do what and raises 42501 / 23514.
 */
export async function updateTrade(
  db: FanDb,
  userId: string,
  id: string,
  c: TradeCommand,
): Promise<TradeResult> {
  const tid = sql`${id}::uuid`;
  const stmt = (() => {
    switch (c.kind) {
      case "accept":
        return sql`update trade_requests set state = 'accepted' where id = ${tid} and state = 'pending' returning id`;
      case "cancel":
        return sql`update trade_requests set state = 'cancelled' where id = ${tid} and state in ('pending', 'accepted') returning id`;
      case "ship":
        return sql`update trade_requests set state = 'shipped', tracking_no = ${c.trackingNo} where id = ${tid} and state = 'accepted' returning id`;
      case "receive":
        return sql`update trade_requests set state = 'done' where id = ${tid} and state = 'shipped' returning id`;
      case "rate":
        return sql`update trade_requests
                      set rating_from = case when from_user = ${userId} then ${c.rating}::smallint else rating_from end,
                          rating_to = case when to_user = ${userId} then ${c.rating}::smallint else rating_to end
                    where id = ${tid} and state = 'done' returning id`;
    }
  })();
  const row = rowsOf<{ id: string }>(await db.execute(stmt))[0];
  return row ? { ok: true, id: row.id } : { ok: false };
}
