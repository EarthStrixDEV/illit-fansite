-- 0001_base: content, users, settings. Every table has RLS on.
-- Request code connects as `site_app` and goes through withUser(), which sets app.user_id.
-- The owner role bypasses RLS and is for migrations, crons and the seed only.

create schema if not exists app;

-- The role is created in the Neon console (with a login password).
-- This block only makes the migration runnable where it does not exist yet (local tests).
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'site_app') then
    create role site_app nologin;
  end if;
end $$;

create type content_status as enum ('draft', 'published', 'archived');
create type user_role as enum ('admin', 'editor', 'fan');

create or replace function app.uid() returns text
language sql stable as $$ select nullif(current_setting('app.user_id', true), '') $$;

-- ---------------------------------------------------------------- tables

create table profiles (
  id text primary key,                      -- Neon Auth user id
  display_name text,
  avatar_url text,
  role user_role not null default 'fan',
  is_banned boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function app.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = app.uid() and role in ('admin', 'editor') and not is_banned)
$$;
create or replace function app.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = app.uid() and role = 'admin' and not is_banned)
$$;

create table media (
  id uuid primary key default gen_random_uuid(),
  path text not null unique,               -- Vercel Blob pathname
  url text not null,
  mime_type text not null,
  width int, height int,
  alt text,
  credit text not null check (char_length(btrim(credit)) > 0),
  kind text not null default 'photos' check (kind in ('photos', 'covers', 'graphics', 'models')),
  -- 'todo' means the license is unknown: the file stays hidden on the live site until it is set.
  license text not null default 'todo' check (license in ('own', 'licensed', 'press', 'todo')),
  source_url text,
  uploaded_by text references profiles,
  created_at timestamptz not null default now()
);

create table members (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  stage_name text not null,
  name_native text,
  real_name text,
  birth_date date,
  nationality text,
  position text[],
  color_hex text not null,
  bio text,
  avatar_id uuid references media,
  cover_id uuid references media,
  sort_order int not null default 0,
  status content_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text references profiles
);

create table member_facts (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references members on delete cascade,
  label text not null,
  value text not null,
  source_url text,                         -- every fact needs a source before publish
  sort_order int not null default 0
);

create table albums (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  -- Keep in step with ALBUM_TYPES in lib/music/types.ts (tests/db/music-schema.test.ts checks it).
  album_type text not null check (album_type in (
    'mini_album', 'single_album', 'digital_single', 'japanese_single', 'collab_ost', 'promo_single'
  )),
  release_date date,
  cover_id uuid references media,
  description text,
  spotify_url text,
  theme_from text, theme_to text,          -- era theming
  tracklist_complete boolean not null default false,  -- an editor checked the tracklist against official pages
  status content_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text references profiles
);

create table tracks (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references albums on delete cascade,
  track_no int not null,
  title text not null,
  duration_sec int,
  is_title_track boolean not null default false,
  spotify_url text,
  youtube_url text,
  -- Checked at commit, so one UPDATE can reorder tracks (swap two track numbers) without a clash.
  unique (album_id, track_no) deferrable initially deferred
);

create table track_members (
  track_id uuid references tracks on delete cascade,
  member_id uuid references members on delete cascade,
  primary key (track_id, member_id)
);

create table photos (
  id uuid primary key default gen_random_uuid(),
  media_id uuid not null references media on delete cascade,
  member_ids uuid[] not null default '{}',
  album_id uuid references albums on delete set null,
  caption text,
  -- Keep in step with PHOTO_KINDS in lib/photos/types.ts. Null when the kind is not known.
  kind text check (kind in ('concept_photo', 'teaser', 'jacket', 'mv_still', 'stage', 'behind_the_scenes')),
  taken_on date,
  sort_order int not null default 0,
  status content_status not null default 'draft',
  created_at timestamptz not null default now()
);
-- The photo page filters by member and by album, and the endless layout pages through the list in order.
create index photos_member_ids_idx on photos using gin (member_ids);
create index photos_album_idx on photos (album_id);
create index photos_order_idx on photos (sort_order, taken_on desc nulls last, created_at desc, id desc);

create table posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  excerpt text,
  body_md text not null default '',
  cover_id uuid references media,
  member_id uuid references members,
  source text not null default 'human' check (source in ('human', 'ai')),
  status content_status not null default 'draft',
  published_at timestamptz,
  read_minutes int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text references profiles
);

create table tags (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

create table post_tags (
  post_id uuid references posts on delete cascade,
  tag_id uuid references tags on delete cascade,
  primary key (post_id, tag_id)
);

create table ai_jobs (
  id uuid primary key default gen_random_uuid(),
  run_date date not null unique,
  topic text,
  prompt text not null,
  model text not null,
  post_id uuid references posts on delete set null,
  state text not null default 'pending' check (state in ('pending', 'drafted', 'approved', 'rejected', 'failed')),
  error text,
  -- What the model was given (AiContext) and what it returned (the validated draft with per-paragraph source ids).
  -- The review screen reads these to show each paragraph next to the facts it claims to rest on.
  context jsonb,
  output jsonb,
  created_at timestamptz not null default now()
);

-- Public blog: the list sorts by published_at, and the tag filter joins from the tag side.
create index posts_published_idx on posts (published_at desc) where status = 'published';
create index post_tags_tag_idx on post_tags (tag_id);

create table events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- Keep in step with EVENT_TYPES in lib/schedule/types.ts. 'broadcast' is shown as "Music Show".
  event_type text not null check (event_type in ('concert', 'fanmeet', 'broadcast', 'festival', 'showcase', 'release', 'other')),
  -- One row is one stop (a city and venue). starts_at and ends_at span its shows, which live in event_shows;
  -- the admin queries keep them in step in the same transaction.
  starts_at timestamptz not null,
  ends_at timestamptz,
  timezone text not null default 'Asia/Seoul',   -- IANA zone of the venue, to show the times back in the admin form
  venue text, city text, country text,
  ticket_url text,
  source_url text,                         -- official notice or post the dates came from
  poster_id uuid references media,
  is_cancelled boolean not null default false,
  status content_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text references profiles,
  -- Official dates only: nothing goes live without the notice it came from.
  constraint published_event_has_source check (status <> 'published' or btrim(coalesce(source_url, '')) <> '')
);

-- Each show date of an event (a tour stop can have several, not always on consecutive days).
create table event_shows (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references events on delete cascade,
  starts_at timestamptz not null,
  unique (event_id, starts_at)
);

create table game_items (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  payload jsonb not null,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table game_scores (
  id bigint generated always as identity primary key,
  user_id text not null references profiles on delete cascade,
  season text not null default 'S1',
  score int not null check (score >= 0),
  -- The signed round this score came from. Unique, so one round can be submitted once.
  round_id uuid unique,
  played_at timestamptz not null default now()
);
create index on game_scores (season, score desc);

create table city_spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  -- Ground position on the city grid (x, y in 0..10) and height above the ground (z).
  pos_x real not null, pos_y real not null, pos_z real not null,
  -- A .glb from Media. Without one the city draws a plain building: `scale` sizes it and
  -- `color_hex` paints it (a spot linked to a member takes that member's color when this is empty).
  model_id uuid references media,
  scale real not null default 1 check (scale > 0 and scale <= 10),
  color_hex text check (color_hex ~ '^#[0-9A-Fa-f]{6}$'),
  link_type text check (link_type in ('member', 'event', 'post', 'url')),
  link_id uuid,
  link_url text,
  status content_status not null default 'draft'
);

create table hero_slides (
  id uuid primary key default gen_random_uuid(),
  image_id uuid not null references media,
  headline text, subline text, cta_label text, cta_url text,
  show_from timestamptz, show_until timestamptz,
  sort_order int not null default 0,
  status content_status not null default 'draft'
);

create table pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  body_md text not null default '',
  status content_status not null default 'draft',
  updated_at timestamptz not null default now(),
  updated_by text references profiles
);

create table site_settings (
  key text primary key,                    -- site_name, social_links, nav, footer, ai_prompt, fandom, photo_layout
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table activity_log (
  id bigint generated always as identity primary key,
  actor_id text references profiles,
  action text not null,
  entity text not null,
  entity_id text not null,
  diff jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- triggers

create or replace function app.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create or replace function app.set_updated_by() returns trigger language plpgsql as $$
begin new.updated_by = coalesce(app.uid(), new.updated_by); return new; end $$;

-- site_settings has key (not id) as its primary key, so the entity id comes from either.
create or replace function app.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  row_json jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into activity_log (actor_id, action, entity, entity_id, diff)
  values (
    app.uid(), lower(tg_op), tg_table_name, coalesce(row_json ->> 'id', row_json ->> 'key'),
    case when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new)) else row_json end
  );
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['members', 'albums', 'posts', 'events', 'pages', 'site_settings'] loop
    execute format('create trigger set_updated_at before insert or update on %I for each row execute function app.set_updated_at()', t);
  end loop;
  foreach t in array array['members', 'albums', 'posts', 'events', 'pages'] loop
    execute format('create trigger set_updated_by before insert or update on %I for each row execute function app.set_updated_by()', t);
  end loop;
  foreach t in array array['members', 'albums', 'tracks', 'photos', 'posts', 'events', 'city_spots', 'hero_slides', 'pages', 'site_settings'] loop
    execute format('create trigger log_activity after insert or update or delete on %I for each row execute function app.log_activity()', t);
  end loop;
end $$;

-- Every fact on a published member needs a source URL. Enforced here so no code path can skip it:
-- publishing a member checks all its facts, and a fact saved on a published member needs its own.
create or replace function app.require_fact_sources() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'members' then
    if exists (
      select 1 from member_facts f
      where f.member_id = new.id and btrim(coalesce(f.source_url, '')) = ''
    ) then
      raise exception 'Every fact needs a source URL before the member is published' using errcode = '23514';
    end if;
  elsif exists (select 1 from members m where m.id = new.member_id and m.status = 'published')
        and btrim(coalesce(new.source_url, '')) = '' then
    raise exception 'A fact on a published member needs a source URL' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger require_fact_sources before insert or update on members
  for each row when (new.status = 'published') execute function app.require_fact_sources();
create trigger require_fact_sources before insert or update on member_facts
  for each row execute function app.require_fact_sources();

-- ---------------------------------------------------------------- admin-only user management
-- Column grants cannot tell an admin from a fan (both connect as site_app),
-- so role and ban changes go through functions that check app.is_admin().

-- Nobody may lock the site out of its admin screens: the last active admin cannot be demoted or banned.
create or replace function app.require_another_admin(p_user text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from profiles where id = p_user and role = 'admin' and not is_banned)
     and not exists (select 1 from profiles where id <> p_user and role = 'admin' and not is_banned) then
    raise exception 'The last admin cannot be demoted or banned' using errcode = '23514';
  end if;
end $$;

create or replace function app.set_user_role(p_user text, p_role user_role) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_role <> 'admin' then perform app.require_another_admin(p_user); end if;
  update profiles set role = p_role where id = p_user;
end $$;

create or replace function app.set_user_banned(p_user text, p_banned boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not app.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_banned then perform app.require_another_admin(p_user); end if;
  update profiles set is_banned = p_banned where id = p_user;
end $$;

-- Approving or rejecting an AI draft is an editor job, but ai_jobs writes stay admin-only,
-- so the review goes through a function that only moves a job between the three review states.
create or replace function app.review_ai_job(p_job uuid, p_state text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_state text;
begin
  if not app.is_editor() then raise exception 'editor only' using errcode = '42501'; end if;
  if p_state not in ('drafted', 'approved', 'rejected') then
    raise exception 'invalid review state: %', p_state using errcode = '22023';
  end if;
  select state into v_state from ai_jobs where id = p_job for update;
  if not found then raise exception 'ai job not found' using errcode = 'P0002'; end if;
  if v_state not in ('drafted', 'approved', 'rejected') then
    raise exception 'a % job cannot be reviewed', v_state using errcode = '22023';
  end if;
  update ai_jobs set state = p_state where id = p_job;
end $$;

-- A media row is public only while published content uses it.
-- Later migrations that add media references (fan club) replace this function.
create or replace function app.media_is_public(mid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where status = 'published' and mid in (avatar_id, cover_id))
      or exists (select 1 from albums where status = 'published' and cover_id = mid)
      or exists (select 1 from photos where status = 'published' and media_id = mid)
      or exists (select 1 from posts where status = 'published' and published_at <= now() and cover_id = mid)
      or exists (select 1 from events where status = 'published' and poster_id = mid)
      or exists (select 1 from hero_slides where status = 'published' and image_id = mid)
      or exists (select 1 from city_spots where status = 'published' and model_id = mid)
$$;

-- ---------------------------------------------------------------- RLS

grant usage on schema public, app to site_app;
grant execute on all functions in schema app to site_app;

do $$ declare t text; begin
  foreach t in array array[
    'profiles', 'media', 'members', 'member_facts', 'albums', 'tracks', 'track_members', 'photos',
    'posts', 'tags', 'post_tags', 'ai_jobs', 'events', 'event_shows', 'game_items', 'game_scores', 'city_spots',
    'hero_slides', 'pages', 'site_settings', 'activity_log'
  ] loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Content tables: editors do everything, guests and fans read published rows only.
do $$ declare t text; begin
  foreach t in array array[
    'media', 'members', 'member_facts', 'albums', 'tracks', 'track_members', 'photos', 'posts',
    'tags', 'post_tags', 'events', 'event_shows', 'game_items', 'city_spots', 'hero_slides', 'pages'
  ] loop
    execute format('grant select, insert, update, delete on %I to site_app', t);
    execute format('create policy editor_all on %I for all using (app.is_editor()) with check (app.is_editor())', t);
  end loop;
  foreach t in array array['members', 'albums', 'photos', 'events', 'city_spots', 'hero_slides', 'pages'] loop
    execute format('create policy read_published on %I for select using (status = ''published'')', t);
  end loop;
end $$;

create policy read_published on posts for select
  using (status = 'published' and published_at <= now());

create policy read_published on member_facts for select
  using (exists (select 1 from members m where m.id = member_id and m.status = 'published'));

create policy read_published on tracks for select
  using (exists (select 1 from albums a where a.id = album_id and a.status = 'published'));

create policy read_published on track_members for select
  using (exists (
    select 1 from tracks t join albums a on a.id = t.album_id
    where t.id = track_id and a.status = 'published'
  ));

create policy read_published on event_shows for select
  using (exists (select 1 from events e where e.id = event_id and e.status = 'published'));

create policy read_published on post_tags for select
  using (exists (select 1 from posts p where p.id = post_id and p.status = 'published' and p.published_at <= now()));

create policy read_all on tags for select using (true);
create policy read_active on game_items for select using (is_active);
create policy read_public on media for select using (license <> 'todo' and app.media_is_public(id));

-- Game scores: everyone reads, editors delete. Inserts go through /api/game/score (owner client).
grant select, delete on game_scores to site_app;
create policy read_all on game_scores for select using (true);
create policy editor_delete on game_scores for delete using (app.is_editor());

-- Profiles: a user sees their own row, editors see all. Public data comes from the view below.
-- role and is_banned have no column grant for update: changes go through app.set_user_role/banned.
grant select on profiles to site_app;
grant insert (id, display_name, avatar_url) on profiles to site_app;
grant update (display_name, avatar_url) on profiles to site_app;
create policy read_own_or_editor on profiles for select using (id = app.uid() or app.is_editor());
create policy insert_own on profiles for insert with check (id = app.uid());
create policy update_own on profiles for update using (id = app.uid()) with check (id = app.uid());

create view public_profiles as
  select id, display_name, avatar_url from profiles where not is_banned;
grant select on public_profiles to site_app;

-- Site settings: public keys for everyone, all keys for editors, writes for admins.
grant select, insert, update, delete on site_settings to site_app;
create policy read_public on site_settings for select
  using (key in ('site_name', 'social_links', 'nav', 'footer', 'fandom', 'photo_layout'));
create policy editor_read on site_settings for select using (app.is_editor());
create policy admin_write on site_settings for all using (app.is_admin()) with check (app.is_admin());

-- AI jobs: editors read, admins write. Crons use the owner role.
grant select, insert, update, delete on ai_jobs to site_app;
create policy editor_read on ai_jobs for select using (app.is_editor());
create policy admin_write on ai_jobs for all using (app.is_admin()) with check (app.is_admin());

-- Activity log: editors read. Rows are written by the log_activity trigger only.
grant select on activity_log to site_app;
create policy editor_read on activity_log for select using (app.is_editor());
