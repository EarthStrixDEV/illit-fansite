-- 0002 Fan Club (GLLIT): tables, grants, RLS, functions, triggers. Requires 0001.
-- Ported from the Hearts2Hearts fan club (0010, 0012, 0014) with the ILLIT changes: request code runs as the
-- existing role `site_app` through withUser() (no separate fan role), user ids are text, and editors manage
-- the fan content (countdowns, photocards, room items, live rooms) from /admin/settings.
--
-- Written only through functions or the owner client (crons, seed):
--   fan_activity, fan_room_items  <- app.log_fan_activity()
--   trade_match_notices           <- match-trades cron
--   wrapped_snapshots             <- build-wrapped cron

-- ---------------------------------------------------------------- tables

create table fan_profiles (
  user_id text primary key references profiles on delete cascade,
  nickname text not null check (char_length(btrim(nickname)) between 1 and 30),
  bias_member_id uuid references members on delete set null,
  theme_mode text not null default 'era' check (theme_mode in ('bias', 'era')),
  era_album_id uuid references albums on delete set null,
  joined_fandom_at date not null default current_date,
  created_at timestamptz not null default now()
);

create table countdowns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null check (kind in ('comeback', 'anniversary', 'release')),
  target_at timestamptz not null,
  album_id uuid references albums,
  teasers jsonb not null default '[]',   -- [{label, unlock_at, media_id}]
  status content_status not null default 'draft',
  updated_at timestamptz not null default now()
);

create table live_rooms (
  id uuid primary key default gen_random_uuid(),
  countdown_id uuid not null unique references countdowns on delete cascade,
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  slow_mode_sec int not null default 5 check (slow_mode_sec between 0 and 60),
  cheers bigint not null default 0,
  check (closes_at > opens_at)
);

create table live_presence (
  room_id uuid not null references live_rooms on delete cascade,
  user_id text references profiles on delete cascade,
  anon_id text,
  seen_at timestamptz not null default now(),
  check ((user_id is not null) <> (anon_id is not null))
);
create unique index live_presence_user on live_presence (room_id, user_id) where user_id is not null;
create unique index live_presence_anon on live_presence (room_id, anon_id) where anon_id is not null;
create index live_presence_seen_idx on live_presence (room_id, seen_at);

create table live_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references live_rooms on delete cascade,
  user_id text not null references profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 200),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index live_messages_room_idx on live_messages (room_id, id);

create table notice_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references profiles on delete cascade,
  image_id uuid not null references media,
  state text not null default 'queued' check (state in ('queued', 'reading', 'done', 'failed')),
  model text,
  result jsonb,
  error text,
  created_at timestamptz not null default now()
);
create index notice_jobs_user_idx on notice_jobs (user_id, created_at);

create table event_reminders (
  user_id text not null references profiles on delete cascade,
  job_id uuid not null references notice_jobs on delete cascade,
  item_index int not null,
  remind_at timestamptz not null,
  kind text not null check (kind in ('1h', '15m', 'vote')),
  sent_at timestamptz,
  primary key (user_id, job_id, item_index, kind)
);

create table photocards (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references albums on delete cascade,
  member_id uuid not null references members on delete cascade,
  version text not null,
  image_id uuid references media,
  sort_order int not null default 0,
  status content_status not null default 'draft',
  unique (album_id, member_id, version)
);

create table fan_cards (
  user_id text references profiles on delete cascade,
  photocard_id uuid references photocards on delete cascade,
  state text not null check (state in ('have', 'want')),
  updated_at timestamptz not null default now(),
  primary key (user_id, photocard_id)
);
create index fan_cards_card_idx on fan_cards (photocard_id, state);

create table trade_requests (
  id uuid primary key default gen_random_uuid(),
  from_user text not null references profiles on delete cascade,
  to_user text not null references profiles on delete cascade,
  give_card_id uuid not null references photocards,
  get_card_id uuid not null references photocards,
  state text not null default 'pending' check (state in ('pending', 'accepted', 'shipped', 'done', 'cancelled')),
  tracking_no text,
  shipped_by text references profiles,   -- set by trade_state_guard: "done" must come from the other party
  rating_from smallint check (rating_from between 1 and 5),
  rating_to smallint check (rating_to between 1 and 5),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index trade_requests_from_idx on trade_requests (from_user);
create index trade_requests_to_idx on trade_requests (to_user);

create table trade_match_notices (
  user_id text not null references profiles on delete cascade,
  partner_id text not null references profiles on delete cascade,
  give_card_id uuid not null references photocards on delete cascade,
  get_card_id uuid not null references photocards on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (user_id, partner_id, give_card_id, get_card_id)
);

create table capsule_letters (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references profiles on delete cascade,
  to_kind text not null check (to_kind in ('group', 'self')),
  paper text not null default 'sky' check (paper in ('sky', 'blush', 'lilac', 'lemon')),
  body text not null check (char_length(body) between 1 and 1000),
  open_at timestamptz not null,
  fanbook_opt_in boolean not null default false,
  created_at timestamptz not null default now()
);
create index capsule_letters_user_idx on capsule_letters (user_id);
create index capsule_letters_open_idx on capsule_letters (open_at);

create table fan_activity (
  id bigint generated always as identity primary key,
  user_id text not null references profiles on delete cascade,
  kind text not null check (kind in ('stream_log', 'mission', 'card', 'live_attend', 'login')),
  ref_id uuid,
  amount int not null default 1 check (amount between 1 and 600),
  created_at timestamptz not null default now()
);
create index fan_activity_user_idx on fan_activity (user_id, created_at);

create table wrapped_snapshots (
  user_id text references profiles on delete cascade,
  year int not null,
  data jsonb not null,
  image_id uuid references media,
  created_at timestamptz not null default now(),
  primary key (user_id, year)
);

create table room_items (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  unlock_rule jsonb not null,            -- {"kind":"live_attend","count":1}; count = sum of fan_activity.amount for that kind
  model_id uuid references media,
  status content_status not null default 'draft',
  -- log_fan_activity() casts count to int for every user: a bad rule would break every activity write, so reject it here
  check (unlock_rule ->> 'kind' in ('stream_log', 'mission', 'card', 'live_attend', 'login')
         and (unlock_rule ->> 'count') ~ '^[1-9][0-9]{0,8}$')
);

create table fan_room_items (
  user_id text references profiles on delete cascade,
  item_id uuid references room_items on delete cascade,
  unlocked_at timestamptz not null default now(),
  placed boolean not null default false,
  placement jsonb,                       -- {x, y, z, rot}
  primary key (user_id, item_id)
);

-- ---------------------------------------------------------------- functions
-- Daily limits use Thai time (the fan base the UI is written for). Error codes the app maps:
--   H2H01 slow mode, H2H02 stream cap, H2H03 room closed, 28000 not signed in, 42501 not allowed, 23514 trade rule.

-- Counts online fans in a room. live_presence is own-rows-only under RLS, so the count needs definer rights.
create or replace function app.online_count(p_room uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from live_presence where room_id = p_room and seen_at > now() - interval '45 seconds'
$$;

-- The only write path into fan_activity / fan_room_items. Idempotent for login, live_attend and card.
create or replace function app.log_fan_activity(p_kind text, p_ref uuid default null, p_amount int default 1)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := app.uid();
  v_day timestamptz := date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok';
  v_sum int;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if not exists (select 1 from profiles where id = v_uid and not is_banned) then
    raise exception 'account not allowed' using errcode = '42501';
  end if;
  -- serialise this user's writes of this kind so the cap / once-per-day checks cannot race
  perform pg_advisory_xact_lock(hashtextextended(v_uid || ':' || p_kind, 0));

  if p_kind = 'stream_log' then
    select coalesce(sum(amount), 0) into v_sum
      from fan_activity where user_id = v_uid and kind = 'stream_log' and created_at >= v_day;
    if v_sum + p_amount > 600 then
      raise exception 'stream_log is capped at 600 minutes per day' using errcode = 'H2H02';
    end if;
  elsif p_kind in ('live_attend', 'login') then
    if exists (select 1 from fan_activity
                where user_id = v_uid and kind = p_kind and ref_id is not distinct from p_ref and created_at >= v_day) then
      return;
    end if;
  elsif p_kind = 'card' then
    -- toggling have/want must not farm the counter: one row per card, ever
    if exists (select 1 from fan_activity where user_id = v_uid and kind = 'card' and ref_id is not distinct from p_ref) then
      return;
    end if;
  end if;

  insert into fan_activity (user_id, kind, ref_id, amount) values (v_uid, p_kind, p_ref, p_amount);

  insert into fan_room_items (user_id, item_id)
  select v_uid, ri.id
    from room_items ri
   where ri.status = 'published'
     and not exists (select 1 from fan_room_items f where f.user_id = v_uid and f.item_id = ri.id)
     and (select coalesce(sum(a.amount), 0) from fan_activity a
           where a.user_id = v_uid and a.kind = ri.unlock_rule ->> 'kind') >= (ri.unlock_rule ->> 'count')::int
  on conflict do nothing;
end;
$$;

-- Letter metadata only. The body is never returned before open_at (the RLS select policy covers the opened ones).
create or replace function app.my_capsules()
returns table (id uuid, to_kind text, paper text, created_at timestamptz, open_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.to_kind, c.paper, c.created_at, c.open_at
    from capsule_letters c where c.user_id = app.uid() order by c.created_at desc
$$;

-- "Fandom capsule [COUNT]": letters to the group whose author opted in to the fan book. One number, nothing else.
create or replace function app.fandom_capsule_count() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from capsule_letters where to_kind = 'group' and fanbook_opt_in
$$;

create or replace function app.cheer(p_room uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := app.uid();
  v_total bigint;
begin
  if v_uid is null then
    raise exception 'sign in required' using errcode = '28000';
  end if;
  if not exists (select 1 from profiles where id = v_uid and not is_banned) then
    raise exception 'account not allowed' using errcode = '42501';
  end if;
  update live_rooms set cheers = cheers + 1
   where id = p_room and now() between opens_at and closes_at
  returning cheers into v_total;
  if v_total is null then
    raise exception 'room is not open' using errcode = 'H2H03';
  end if;
  return v_total;
end;
$$;

-- Slow mode: one message per user per room per slow_mode_sec. Definer so hidden messages still count.
create or replace function app.live_messages_slow_mode() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_slow int;
begin
  select slow_mode_sec into v_slow from live_rooms where id = new.room_id;
  perform pg_advisory_xact_lock(hashtextextended(new.room_id::text || ':' || new.user_id, 0));
  if exists (select 1 from live_messages m
              where m.room_id = new.room_id and m.user_id = new.user_id
                and m.created_at > now() - make_interval(secs => coalesce(v_slow, 0))) then
    raise exception 'slow mode: one message every % s', v_slow using errcode = 'H2H01';
  end if;
  return new;
end;
$$;
create trigger live_messages_slow_mode before insert on live_messages
  for each row execute function app.live_messages_slow_mode();

-- Trade lifecycle: pending -> accepted -> shipped -> done, or cancelled before shipping. No payments, ever.
create or replace function app.trade_state_guard() returns trigger
language plpgsql set search_path = public as $$
declare
  v_uid text := app.uid();
begin
  if v_uid is null or v_uid not in (old.from_user, old.to_user) then
    raise exception 'not a party of this trade' using errcode = '42501';
  end if;

  if new.state is distinct from old.state then
    if old.state = 'pending' and new.state = 'accepted' then
      if v_uid <> old.to_user then raise exception 'only the recipient can accept' using errcode = '42501'; end if;
    elsif old.state = 'accepted' and new.state = 'shipped' then
      if nullif(btrim(new.tracking_no), '') is null then raise exception 'tracking_no is required to ship' using errcode = '23514'; end if;
      new.shipped_by := v_uid;
    elsif old.state = 'shipped' and new.state = 'done' then
      if v_uid = old.shipped_by then raise exception 'the receiver confirms delivery' using errcode = '42501'; end if;
    elsif new.state = 'cancelled' and old.state in ('pending', 'accepted') then
      null;
    else
      raise exception 'illegal trade move % -> %', old.state, new.state using errcode = '23514';
    end if;
  end if;

  if new.tracking_no is distinct from old.tracking_no and not (old.state = 'accepted' and new.state = 'shipped') then
    raise exception 'tracking_no can only be set when shipping' using errcode = '23514';
  end if;

  if new.rating_from is distinct from old.rating_from then
    if old.rating_from is not null or new.state <> 'done' or v_uid <> old.from_user then
      raise exception 'rating_from is set once, by the sender, after done' using errcode = '23514';
    end if;
  end if;
  if new.rating_to is distinct from old.rating_to then
    if old.rating_to is not null or new.state <> 'done' or v_uid <> old.to_user then
      raise exception 'rating_to is set once, by the recipient, after done' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger trade_state_guard before update on trade_requests
  for each row execute function app.trade_state_guard();

-- Photocard trade matching. fan_cards is own-rows-only under RLS, so matching two fans needs definer rights.
-- The core function is owner-only (the match-trades cron); site_app gets narrow wrappers that only expose the
-- caller's own matches and the partner's display name.

-- Every (user, partner, give, get) where the user has `give` and wants `get`, and the partner has `get` and wants `give`.
-- p_user null = all users (cron). Published cards and non-banned fans only; pairs with an open trade are left out.
create or replace function app.trade_pairs(p_user text default null, p_album uuid default null)
returns table (user_id text, partner_id text, give_card_id uuid, get_card_id uuid)
language sql stable security definer set search_path = public as $$
  select a_have.user_id, b_have.user_id, a_have.photocard_id, b_have.photocard_id
    from fan_cards a_have
    join fan_cards a_want on a_want.user_id = a_have.user_id and a_want.state = 'want'
    join fan_cards b_have on b_have.user_id <> a_have.user_id and b_have.state = 'have' and b_have.photocard_id = a_want.photocard_id
    join fan_cards b_want on b_want.user_id = b_have.user_id and b_want.state = 'want' and b_want.photocard_id = a_have.photocard_id
    join photocards pg on pg.id = a_have.photocard_id and pg.status = 'published'
    join photocards pt on pt.id = b_have.photocard_id and pt.status = 'published'
    join profiles ua on ua.id = a_have.user_id and not ua.is_banned
    join profiles ub on ub.id = b_have.user_id and not ub.is_banned
   where a_have.state = 'have'
     and (p_user is null or a_have.user_id = p_user)
     and (p_album is null or (pg.album_id = p_album and pt.album_id = p_album))
     and not exists (
       select 1 from trade_requests t
        where t.state in ('pending', 'accepted', 'shipped')
          and ((t.from_user = a_have.user_id and t.to_user = b_have.user_id and t.give_card_id = a_have.photocard_id and t.get_card_id = b_have.photocard_id)
            or (t.from_user = b_have.user_id and t.to_user = a_have.user_id and t.give_card_id = b_have.photocard_id and t.get_card_id = a_have.photocard_id)))
$$;

-- The caller's best match per partner, partners with the most possible swaps first.
create or replace function app.my_trade_matches(p_album uuid default null, p_limit int default 3)
returns table (partner_id text, partner_name text, give_card_id uuid, get_card_id uuid, options int)
language sql stable security definer set search_path = public as $$
  with p as (
    select * from app.trade_pairs(app.uid(), p_album) where app.uid() is not null
  ), ranked as (
    select p.partner_id, p.give_card_id, p.get_card_id,
           count(*) over (partition by p.partner_id)::int as options,
           row_number() over (partition by p.partner_id order by p.give_card_id, p.get_card_id) as rn
      from p
  )
  select r.partner_id, coalesce(nullif(btrim(pr.display_name), ''), 'GLLIT fan'), r.give_card_id, r.get_card_id, r.options
    from ranked r join profiles pr on pr.id = r.partner_id
   where r.rn = 1
   order by r.options desc, r.partner_id
   limit greatest(1, least(p_limit, 20))
$$;

-- True when the caller really is in a match with p_partner for exactly these cards (guards "Send trade request").
create or replace function app.can_trade(p_partner text, p_give uuid, p_get uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select app.uid() is not null and exists (
    select 1 from app.trade_pairs(app.uid(), null) p
     where p.partner_id = p_partner and p.give_card_id = p_give and p.get_card_id = p_get)
$$;

-- ---------------------------------------------------------------- triggers

create trigger set_updated_at before insert or update on countdowns
  for each row execute function app.set_updated_at();
do $$ declare t text; begin
  foreach t in array array['countdowns', 'photocards', 'room_items', 'live_rooms'] loop
    execute format('create trigger log_activity after insert or update or delete on %I for each row execute function app.log_activity()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- media visibility
-- A media row is public only while published content uses it (replaces the 0001 function, adds the fan content).
create or replace function app.media_is_public(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where status = 'published' and mid in (avatar_id, cover_id))
      or exists (select 1 from albums where status = 'published' and cover_id = mid)
      or exists (select 1 from photos where status = 'published' and media_id = mid)
      or exists (select 1 from posts where status = 'published' and published_at <= now() and cover_id = mid)
      or exists (select 1 from events where status = 'published' and poster_id = mid)
      or exists (select 1 from hero_slides where status = 'published' and image_id = mid)
      or exists (select 1 from city_spots where status = 'published' and model_id = mid)
      or exists (select 1 from photocards where status = 'published' and image_id = mid)
      or exists (select 1 from room_items where status = 'published' and model_id = mid)
      -- a teaser image goes public when its own unlock time has passed
      or exists (select 1 from countdowns c, jsonb_array_elements(c.teasers) t
                  where c.status = 'published' and t ->> 'media_id' = mid::text
                    and (t ->> 'unlock_at')::timestamptz <= now())
$$;

-- ---------------------------------------------------------------- grants
-- Owner-only: the match core and the match notices. Everything else below goes to site_app.
revoke all on function app.trade_pairs(text, uuid) from public;
revoke execute on function app.trade_pairs(text, uuid) from site_app;
grant execute on function app.online_count(uuid), app.log_fan_activity(text, uuid, int), app.my_capsules(),
  app.fandom_capsule_count(), app.cheer(uuid), app.my_trade_matches(uuid, int), app.can_trade(text, uuid, uuid)
  to site_app;

-- Fan content the editors manage (and guests read once published).
grant select, insert, update, delete on countdowns, live_rooms, photocards, room_items to site_app;
-- Own data.
grant select, insert, update on fan_profiles to site_app;
grant select, insert, update, delete on fan_cards, event_reminders to site_app;
grant select, insert on live_messages, notice_jobs, capsule_letters to site_app;
grant update (is_hidden) on live_messages to site_app;
grant select, insert, update on live_presence to site_app;
grant select, insert on trade_requests to site_app;
grant update (state, tracking_no, rating_from, rating_to) on trade_requests to site_app;
grant select on fan_activity, wrapped_snapshots, fan_room_items to site_app;
grant update (placed, placement) on fan_room_items to site_app;
grant usage on all sequences in schema public to site_app;
-- fan_activity / fan_room_items inserts: only through app.log_fan_activity(). trade_match_notices: owner only.

-- ---------------------------------------------------------------- RLS

do $$ declare t text; begin
  foreach t in array array['fan_profiles', 'countdowns', 'live_rooms', 'live_presence', 'live_messages', 'notice_jobs',
    'event_reminders', 'photocards', 'fan_cards', 'trade_requests', 'trade_match_notices', 'capsule_letters',
    'fan_activity', 'wrapped_snapshots', 'room_items', 'fan_room_items']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Published content: everyone reads published rows, editors read and write all.
do $$ declare t text; begin
  foreach t in array array['countdowns', 'photocards', 'room_items'] loop
    execute format('create policy read_published on %I for select using (status = ''published'')', t);
    execute format('create policy editor_all on %I for all using (app.is_editor()) with check (app.is_editor())', t);
  end loop;
end $$;
create policy read_all on live_rooms for select using (true);
create policy editor_write on live_rooms for all using (app.is_editor()) with check (app.is_editor());

-- Waiting room: guests can hold a presence row keyed by anon_id; they cannot read the chat.
create policy presence_rw on live_presence for all
  using (user_id = app.uid() or (user_id is null and app.uid() is null))
  with check (user_id = app.uid() or (user_id is null and app.uid() is null));
create policy read_visible on live_messages for select
  using (app.uid() is not null and (not is_hidden or app.is_editor()));
create policy insert_own on live_messages for insert with check (
  user_id = app.uid()
  and not coalesce((select is_banned from profiles where id = app.uid()), false)
  and exists (select 1 from live_rooms r where r.id = room_id and now() between r.opens_at and r.closes_at)
);
create policy editor_hide on live_messages for update using (app.is_editor()) with check (app.is_editor());

-- Owner-only
create policy own on fan_profiles for all using (user_id = app.uid()) with check (user_id = app.uid());
create policy own on fan_cards for all using (user_id = app.uid()) with check (user_id = app.uid());
create policy own on event_reminders for all using (user_id = app.uid()) with check (user_id = app.uid());
create policy own_read on notice_jobs for select using (user_id = app.uid());
create policy own_insert on notice_jobs for insert with check (user_id = app.uid());
create policy own_read on fan_room_items for select using (user_id = app.uid());
create policy own_update on fan_room_items for update using (user_id = app.uid()) with check (user_id = app.uid());
create policy own_read on fan_activity for select using (user_id = app.uid());
create policy own_read on wrapped_snapshots for select using (user_id = app.uid());

-- Trades
create policy parties_read on trade_requests for select using (app.uid() in (from_user, to_user));
create policy sender_insert on trade_requests for insert with check (from_user = app.uid() and state = 'pending');
create policy parties_update on trade_requests for update
  using (app.uid() in (from_user, to_user)) with check (app.uid() in (from_user, to_user));

-- Capsule: sealed until open_at, never editable (no update grant, no update policy).
-- Inserts must not use RETURNING: the new row is not selectable until open_at.
create policy own_read_after_open on capsule_letters for select using (user_id = app.uid() and now() >= open_at);
create policy own_insert on capsule_letters for insert with check (user_id = app.uid() and open_at > now());

-- Notice photos a fan uploads to be read: only that fan sees them (they are never public content).
create policy own_notice_insert on media for insert
  with check (uploaded_by = app.uid() and path like 'notices/%');
create policy own_notice_read on media for select
  using (uploaded_by = app.uid() and path like 'notices/%');
