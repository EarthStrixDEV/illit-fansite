import { put } from "@vercel/blob";
import { sql } from "drizzle-orm";
import { parseSetting } from "@/lib/settings/schema";
import type { Db } from "@/lib/db/client";
import { buildSlides, WrappedData, type WrappedSlide } from "./wrapped";

// Yearly Wrapped build. Runs on the OWNER client (bypasses RLS): only the build-wrapped cron route and tests import
// this file, never a request route. Safe to rerun: snapshots are upserted on (user_id, year); rendered images are kept
// while the numbers on the slides are unchanged (the fandom totals are on no slide, so a change there alone does not
// render again).

/** Where a PNG goes; returns the URL to keep in the snapshot. */
export interface WrappedStore {
  put(key: string, png: Uint8Array): Promise<string>;
}

/** Vercel Blob, under `wrapped/<year>/<user>/<n>.png`. Fixed paths, so a rerun overwrites instead of piling up. */
export const blobStore: WrappedStore = {
  put: async (key, png) => {
    const blob = await put(key, Buffer.from(png), {
      access: "public",
      contentType: "image/png",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return blob.url;
  },
};

export type SlideRenderer = (
  slide: WrappedSlide,
  index: number,
  total: number,
  nickname: string,
  fandomName: string,
) => Promise<Uint8Array>;

export interface BuildOptions {
  /** Only write snapshots for these users (ranks are still computed among every fan). Tests and one-off repairs. */
  only?: string[] | null;
  /** Where PNGs go. Default: Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise images are skipped. */
  store?: WrappedStore | null;
  /** Renders one slide to a PNG. Default: next/og. */
  render?: SlideRenderer;
  /** Stop rendering after this many ms (the cron has a time limit); the next run continues where this one stopped. */
  budgetMs?: number;
  /** Clock for the budget (tests). */
  now?: () => number;
}

export interface BuildResult {
  year: number;
  upserted: number;
  rendered: number;
  failed: number;
  remaining: number;
  imagesSkipped: boolean;
}

/** Object key of slide `i` of a fan's Wrapped. */
export const wrappedKey = (year: number, userId: string, i: number) =>
  `wrapped/${year}/${userId}/${i}.png`;

const onlyParam = (only: string[] | null) =>
  only === null ? null : JSON.stringify(only);

/** The fandom's display name from the `fandom` site setting (default GLLIT when unset or invalid). */
export async function readFandomName(db: Db): Promise<string> {
  const { rows } = await db.execute<{ value: unknown }>(
    sql`select value from site_settings where key = 'fandom'`,
  );
  return parseSetting("fandom", rows[0]?.value).name;
}

/**
 * Aggregates one year of fan_activity per fan into wrapped_snapshots. The year is Thai calendar time (the daily
 * limits in app.log_fan_activity use it too). Counted: login, live_attend and card rows only: stream_log and mission
 * have no source on this site, so nothing is claimed about them.
 * Rank: standard competition rank by action count among non-banned fans with at least one action that year.
 * Binder: the fan's cards now against all published photocards.
 */
export async function upsertSnapshots(
  db: Db,
  year: number,
  fandomName: string,
  only: string[] | null = null,
): Promise<number> {
  const { rows } = await db.execute<{ user_id: string }>(sql`
    with win as (
      select make_timestamptz(${year}::int, 1, 1, 0, 0, 0, 'Asia/Bangkok') as s,
             make_timestamptz(${year}::int + 1, 1, 1, 0, 0, 0, 'Asia/Bangkok') as e
    ), act as (
      select a.user_id,
             count(*)::int as score,
             count(*) filter (where a.kind = 'login')::int as logins,
             count(*) filter (where a.kind = 'live_attend')::int as live_attended,
             count(*) filter (where a.kind = 'card')::int as cards_added,
             count(distinct (a.created_at at time zone 'Asia/Bangkok')::date)::int as active_days
        from fan_activity a
        join profiles p on p.id = a.user_id and not p.is_banned
       cross join win
       where a.kind in ('login', 'live_attend', 'card') and a.created_at >= win.s and a.created_at < win.e
       group by a.user_id
    ), ranked as (
      select act.*,
             rank() over (order by score desc)::int as rank,
             count(*) over ()::int as fans,
             (sum(score) over ())::int as actions
        from act
    ), cards as (
      select fc.user_id,
             count(*) filter (where fc.state = 'have')::int as have,
             count(*) filter (where fc.state = 'want')::int as want
        from fan_cards fc join photocards pc on pc.id = fc.photocard_id and pc.status = 'published'
       group by fc.user_id
    ), total as (select count(*)::int as n from photocards where status = 'published'),
    built as (
      select r.user_id,
             jsonb_build_object(
               'v', 1, 'year', ${year}::int, 'fandomName', ${fandomName}::text,
               'nickname', coalesce(nullif(btrim(fp.nickname), ''), nullif(btrim(p.display_name), ''), ${fandomName}::text || ' fan'),
               'score', r.score, 'rank', r.rank, 'fans', r.fans,
               'activeDays', r.active_days, 'logins', r.logins, 'liveAttended', r.live_attended, 'cardsAdded', r.cards_added,
               'binder', jsonb_build_object('have', coalesce(c.have, 0), 'want', coalesce(c.want, 0), 'total', (select n from total)),
               'bias', case when m.id is null then null else jsonb_build_object(
                         'id', m.id, 'name', m.stage_name, 'color', m.color_hex,
                         'have', (select count(*)::int from fan_cards fc2
                                   join photocards pc2 on pc2.id = fc2.photocard_id and pc2.status = 'published'
                                  where fc2.user_id = r.user_id and fc2.state = 'have' and pc2.member_id = m.id)) end,
               'fandom', jsonb_build_object('fans', r.fans, 'actions', r.actions),
               'images', '[]'::jsonb
             ) as data
        from ranked r
        join profiles p on p.id = r.user_id
        left join fan_profiles fp on fp.user_id = r.user_id
        left join members m on m.id = fp.bias_member_id and m.status = 'published'
        left join cards c on c.user_id = r.user_id
       where ${onlyParam(only)}::jsonb is null
          or r.user_id in (select jsonb_array_elements_text(${onlyParam(only)}::jsonb))
    )
    insert into wrapped_snapshots as w (user_id, year, data)
    select user_id, ${year}::int, data from built
    on conflict (user_id, year) do update set
      data = case when (w.data - 'images' - 'fandom') = (excluded.data - 'images' - 'fandom')
                  then excluded.data || jsonb_build_object('images', coalesce(w.data -> 'images', '[]'::jsonb))
                  else excluded.data end
    returning user_id
  `);
  return rows.length;
}

const pending = (year: number, only: string[] | null) => sql`
  year = ${year} and jsonb_array_length(coalesce(data -> 'images', '[]'::jsonb)) = 0
  and (${onlyParam(only)}::jsonb is null or user_id in (select jsonb_array_elements_text(${onlyParam(only)}::jsonb)))`;

/** Renders and stores the PNGs of every snapshot of `year` that has none yet. */
async function renderPending(
  db: Db,
  year: number,
  o: {
    only: string[] | null;
    store: WrappedStore;
    render: SlideRenderer;
    budgetMs: number;
    now: () => number;
  },
) {
  const deadline = o.now() + o.budgetMs;
  const { rows: todo } = await db.execute<{ user_id: string; data: unknown }>(
    sql`select user_id, data from wrapped_snapshots where ${pending(year, o.only)} order by user_id limit 5000`,
  );
  let rendered = 0;
  let failed = 0;
  for (const row of todo) {
    if (o.now() >= deadline) break;
    const parsed = WrappedData.safeParse(row.data);
    if (!parsed.success) {
      failed++;
      console.error("build-wrapped: bad snapshot", row.user_id);
      continue;
    }
    const data = parsed.data;
    try {
      const slides = buildSlides(data);
      const urls: string[] = [];
      for (let i = 0; i < slides.length; i++) {
        const png = await o.render(
          slides[i],
          i,
          slides.length,
          data.nickname,
          data.fandomName,
        );
        urls.push(await o.store.put(wrappedKey(year, row.user_id, i), png));
      }
      // Only fill the images in if the numbers are still the ones that were rendered (else the next run redoes it).
      const { images, fandom, ...numbers } = row.data as Record<
        string,
        unknown
      >;
      void images;
      void fandom;
      const { rows: done } = await db.execute(sql`
        update wrapped_snapshots
           set data = data || jsonb_build_object('images', ${JSON.stringify(urls)}::jsonb)
         where user_id = ${row.user_id} and year = ${year}
           and (data - 'images' - 'fandom') = ${JSON.stringify(numbers)}::jsonb
        returning user_id`);
      if (done.length) rendered++;
    } catch (e) {
      failed++;
      console.error("build-wrapped: render failed for", row.user_id, e);
    }
  }
  return { rendered, failed };
}

/** The whole yearly job: upsert every fan's snapshot, then render what is missing within the time budget. */
export async function buildWrapped(
  db: Db,
  year: number,
  opts: BuildOptions = {},
): Promise<BuildResult> {
  if (!Number.isInteger(year) || year < 2000 || year > 2100)
    throw new Error(`buildWrapped: bad year ${year}`);
  const only = opts.only ?? null;
  const fandomName = await readFandomName(db);
  const upserted = await upsertSnapshots(db, year, fandomName, only);

  const store =
    opts.store === undefined
      ? process.env.BLOB_READ_WRITE_TOKEN
        ? blobStore
        : null
      : opts.store;
  let rendered = 0;
  let failed = 0;
  if (store) {
    ({ rendered, failed } = await renderPending(db, year, {
      only,
      store,
      // Loaded on demand: next/og pulls in a wasm renderer that a run with no image storage never needs.
      render: opts.render ?? (await import("./wrapped-image")).renderSlidePng,
      budgetMs: opts.budgetMs ?? 240_000,
      now: opts.now ?? Date.now,
    }));
  }
  const { rows } = await db.execute<{ n: number }>(
    sql`select count(*)::int as n from wrapped_snapshots where ${pending(year, only)}`,
  );
  return {
    year,
    upserted,
    rendered,
    failed,
    remaining: rows[0]?.n ?? 0,
    imagesSkipped: store === null,
  };
}
