-- 0003 Rate limits: a tiny fixed-window counter in Postgres (no Redis). Requires 0001 (role site_app, schema app).
--
-- app.rate_limit_hit(bucket, key, max, window_sec) -> true when this call is allowed, false when the window is full.
-- Callers pass the bucket ("auth", "game-score", ...) and a key (user id, or the client IP for guests).
-- The table is not readable or writable by site_app: RLS is on with no policy, and the only way in is the
-- SECURITY DEFINER function below. Expired rows of the called bucket are deleted opportunistically on every
-- call, so no cron has to clean up.

create table rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, key)
);

-- The opportunistic cleanup scans one bucket by age.
create index rate_limits_bucket_window_idx on rate_limits (bucket, window_start);

alter table rate_limits enable row level security;
-- No policy and no grant for site_app on purpose.

create or replace function app.rate_limit_hit(p_bucket text, p_key text, p_max int, p_window_sec int)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_window interval := make_interval(secs => p_window_sec);
  v_hits int;
begin
  if p_bucket is null or p_key is null or p_max < 1 or p_window_sec < 1 then
    raise exception 'bad rate limit arguments' using errcode = '22023';
  end if;

  -- Drop windows of this bucket that have ended (bounded, so one call never does a huge delete).
  delete from rate_limits
   where ctid in (
     select ctid from rate_limits
      where bucket = p_bucket and window_start < now() - v_window
      limit 50
   );

  -- One row per (bucket, key). A new call after the window ended starts a fresh window.
  insert into rate_limits as r (bucket, key, window_start, hits)
  values (p_bucket, p_key, now(), 1)
  on conflict (bucket, key) do update
    set window_start = case when r.window_start <= now() - v_window then now() else r.window_start end,
        hits = case when r.window_start <= now() - v_window then 1 else r.hits + 1 end
  returning hits into v_hits;

  return v_hits <= p_max;
end;
$$;

revoke all on function app.rate_limit_hit(text, text, int, int) from public;
grant execute on function app.rate_limit_hit(text, text, int, int) to site_app;
