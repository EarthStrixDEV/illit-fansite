# Runbook

Unofficial ILLIT fan site on Vercel + Neon (Postgres, Auth) + Vercel Blob. Written from the repo; items marked **[owner]** need the Neon or Vercel console and could not be checked from code.

## 1. Environment variables

Set the same names in Vercel (Production and Preview) and in `.env.local`. `.env.example` is the checked list (`tests/security/env.test.ts` keeps it complete).

| Name                                            | What it is                       | Used by                                    |
| ----------------------------------------------- | -------------------------------- | ------------------------------------------ |
| `DATABASE_URL`                                  | Owner role, pooled               | crons, seed (`adminDb()`)                  |
| `DATABASE_URL_UNPOOLED`                         | Owner role, direct               | `npm run db:migrate` only                  |
| `DATABASE_URL_APP`                              | Role `site_app`, pooled          | every request (`withUser()`)               |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET` | Neon Auth (managed Better Auth)  | sign-in, sessions                          |
| `BLOB_READ_WRITE_TOKEN`                         | Vercel Blob                      | media uploads, notice images, Wrapped PNGs |
| `AI_API_KEY`, `AI_MODEL`                        | LLM client                       | daily blog cron, notice reader             |
| `CRON_SECRET`                                   | Bearer secret for `/api/cron/*`  | the 4 crons                                |
| `GAME_TOKEN_SECRET`                             | Signs quiz round tokens          | `/api/game/*`                              |
| `NEXT_PUBLIC_SITE_URL`                          | Public origin, no trailing slash | canonical URLs, OG, sitemap, robots        |
| `SEED_ADMIN_EMAIL`                              | First admin's email              | reserved (not read yet)                    |

## 2. Deploy

Order: **database first, code second.** Migrations are additive; the old code keeps working against the new schema.

1. **Neon branch first.** Create a Neon branch from `main` (console > Branches > Create, or copy of the current data). Point `DATABASE_URL_UNPOOLED` at the branch and run:
   ```powershell
   npm run db:migrate
   ```
   `scripts/migrate.ts` applies `drizzle/*.sql` in filename order (`0001_base`, `0002_fan`, `0003_rate_limits`, `0004_event_time_unknown`), each file once in its own transaction, and records it in `_migrations`. Check the app against the branch (`DATABASE_URL_APP` pointed at the same branch) before touching `main`.
2. **Never run migrations against `main` (production) without the owner's approval.** Then repeat step 1 with `main`'s unpooled URL.
3. **Role `site_app`** (first deploy only). `0001_base.sql` creates it as `nologin` when it does not exist, so it never runs in tests without one; for real use it needs a login and a password, and `DATABASE_URL_APP` must connect as it. Then verify it does **not** bypass RLS:
   ```sql
   select rolname, rolbypassrls, rolsuper from pg_roles where rolname = 'site_app';  -- both must be false
   ```
   **[owner]** If `rolbypassrls` is true, RLS does nothing for request code. Roles made in the Neon console UI belong to `neon_superuser`, which can bypass RLS; create `site_app` with SQL (`create role site_app login password '...'`, or `alter role site_app login password '...'` after the migration made it) instead, and re-check.
4. **Seed** (empty database only; keeps existing rows): `npm run db:seed` with `DATABASE_URL` set. Seeded content is `draft`; editors publish it in `/admin`.
   **Real content** (after the seed): `npm run db:import` loads `data/content/*.json` (members, discography, events, the About page, images) as draft rows with their sources, and `npm run db:publish` publishes the reviewed ones (events listed in `data/content/hold.json` stay draft). Both are safe to rerun and only touch draft rows. Cached pages show the new rows after the next deploy or after an editor revalidates (`POST /api/revalidate`). Every file under `public/images/commons/` is deployed with the code; its credit, licence and Commons page are in `data/content/images.json`.
5. **First admin.** Sign up on the site, then as the owner role: `update profiles set role = 'admin' where id = '<neon auth user id>';` After that, roles are managed in `/admin/users`.
6. **Deploy the code**: merge to `master`; Vercel builds and promotes. Smoke test: `/`, `/music`, `/game`, `/admin` (signed out redirects to sign-in), `curl -i https://<site>/api/cron/ai-blog` returns 401.

## 3. Rollback

- **Code:** Vercel > Deployments > the last good deployment > _Promote to Production_ (instant, no rebuild). Env var changes need a new deployment to apply.
- **Database:** migrations here are not reversible by script. Prefer a forward fix. To go back in time use Neon (below). Since `0003` only adds a table and a function, running old code against it is safe.
- **Neon point-in-time restore.** Console > the project > Branches > the branch > _Restore_ (history window depends on the plan).
  - _In place:_ restore `main` to a timestamp. Neon keeps the replaced state in an automatically created backup branch (`<branch>_old_<timestamp>`), and connection strings do not change. Use for a bad migration or a bad bulk edit.
  - _As a new branch (safer, nothing is overwritten):_ Branches > Create branch > _Past data_, pick the time, name it `restore-<date>`. Inspect it, then either copy the rows you need back, or repoint production at it: copy that branch's connection strings into Vercel as `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `DATABASE_URL_APP`, and redeploy. `site_app` and its password are project-level in Neon, so `DATABASE_URL_APP` only changes host and database parts; confirm it connects.
  - After any restore: run the smoke test above, then `select count(*) from profiles;` and check the newest `posts` row against what you expect. Blob files are **not** part of the database restore.
- **[owner] Confirm the restore window** (I cannot see the Neon console from here):
  - [ ] Neon console > Project settings > _Storage_ (or _Restore window / history retention_): window is ______ (hours/days) and covers the longest outage you accept.
  - [ ] The plan includes that retention (Free tiers keep the shortest window).
  - [ ] Do one trial: create a branch from _Past data_ and open it; delete it after.
  - [ ] Blob files are not part of a database restore: keep the originals of uploaded images elsewhere.

## 4. Rotating secrets

| Secret                                | How                                                                                                                                                                          | What breaks, for how long                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CRON_SECRET`                         | `openssl rand -base64 32`; set in Vercel (Production + Preview); **redeploy** (Vercel sends the value from the deployed environment). Update any manual `curl` that uses it. | Between the env change and the finished redeploy the new deployment holds the new value while the old one still holds the old: runs answer 401 and are skipped (no retry). Worst case one missed `match-trades` run (15 min), one `unlock-capsules` hour, or the day's `ai-blog` draft: trigger it by hand with the new bearer. `build-wrapped` runs once a year on 1 December 00:00 UTC: never rotate on that day. |
| `GAME_TOKEN_SECRET`                   | Same procedure.                                                                                                                                                              | Round tokens already issued become invalid: a player mid-round gets `bad_token` on save and starts a new round. Rounds last at most 30 minutes, so the effect is gone after that. Saved scores are unaffected.                                                                                                                                                                                                      |
| `NEON_AUTH_COOKIE_SECRET`             | Same procedure.                                                                                                                                                              | Every session cookie stops verifying: everyone is signed out once and signs in again.                                                                                                                                                                                                                                                                                                                               |
| `AI_API_KEY`, `BLOB_READ_WRITE_TOKEN` | Create the new key in the provider, set, redeploy, revoke the old key.                                                                                                       | Nothing while both keys work; features fail only if the old key is revoked before the redeploy finishes.                                                                                                                                                                                                                                                                                                            |

## 5. Crons

All four are in `vercel.json` (asserted by `tests/security/owner-client.test.ts`) and answer 401 without `Authorization: Bearer $CRON_SECRET` (500 when `CRON_SECRET` is unset).

| Path                        | Schedule (UTC)              | Does                                                                           |
| --------------------------- | --------------------------- | ------------------------------------------------------------------------------ |
| `/api/cron/ai-blog`         | `0 2 * * *` daily           | Drafts the day's blog post with the AI (`maxDuration` 120 s)                   |
| `/api/cron/match-trades`    | `0 1 * * *` daily           | Records new photocard trade matches                                            |
| `/api/cron/unlock-capsules` | `0 0 * * *` daily           | Counts capsule letters that opened in the last day; purges old live presence   |
| `/api/cron/build-wrapped`   | `0 0 1 12 *` 1 Dec          | Builds every fan's Wrapped snapshot and slide PNGs                             |

**Plan limit:** Vercel Hobby only runs crons once a day, so all four are daily (Hobby also fires within the hour, not on the minute). On Pro, `match-trades` can go back to `*/15 * * * *` and `unlock-capsules` to `0 * * * *` with `WINDOW_MINUTES` in `lib/fan/capsule-cron.ts` set to 60; keep that constant equal to the `unlock-capsules` interval, or letters are counted twice or missed.

Run one by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/match-trades`.

## 6. Security notes

- **Access:** every `app/api/**/route.ts` is listed with its access level in `tests/security/route-table.ts`; the test fails for a new route that is not listed or lacks its guard. There are no server actions.
- **Database access:** request code uses `withUser()` (role `site_app`, RLS on every table). The owner client `adminDb()` is limited to crons, the seed, the game season read and score insert, and the notice job state update (`tests/security/owner-client.test.ts`).
- **Rate limits:** Postgres fixed-window counter `app.rate_limit_hit` (`lib/rate-limit.ts`). Sign-in/sign-up/password POSTs 20 per 10 min per IP; game round 30/min and score 20/min; notice upload 5/min on top of the 10-per-day SQL cap; live chat 20/min on top of room slow mode. Counts are per user when signed in, else per client IP. If the limiter cannot reach the database it lets the request through (and logs).
  - _IP trust:_ the key is the first `x-forwarded-for` hop. Behind Vercel that header is set by the edge and a client-sent value is dropped, so it is reliable. On any other host it can be spoofed, and the limit then only protects against careless clients.
- **CSP** (`lib/security-headers.ts`, applied in `next.config.ts`): `default-src 'self'`; images from self, `data:`, `blob:` and the Vercel Blob host; frames only for the official Spotify and YouTube (nocookie) embeds; Google Fonts for styles and fonts; `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, `base-uri 'self'`. Also `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera, microphone, geolocation off), HSTS in production.
  - **Known trade-off:** `script-src` is `'self' 'unsafe-inline'`, not a nonce policy. Next needs inline bootstrap scripts, and a nonce needs a fresh value per request, which makes every page dynamic and removes the ISR the public site depends on. Inline-script XSS is therefore not blocked by CSP; the other directives still limit what an injected script can load or where a form can post. `'unsafe-eval'` is added only in development. To tighten later, either use Next's experimental SRI hashes or give up ISR for nonces.
  - Adding a new third-party embed, font host or image host means editing `lib/security-headers.ts` and `tests/security/headers.test.ts`; a blocked resource shows as a CSP violation in the browser console.
