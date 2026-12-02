# Open decisions and known gaps (Phase 17)

Pasted into the PR description. Each item says what the code does today and what the owner must decide. Nothing here was decided silently.

## Decisions for the owner

1. **Official GLLIT color.** We use `#FF8CC0`, read from `site_settings.fandom.color` (admin: Settings > Fandom). It is editable without a deploy, but it is **not verified against any official source**. _Decide:_ confirm or replace the value, and say where it comes from.
2. **Where hero slides and game content are edited.** Today both live in the Settings sections of `/admin/settings` (hero slides: `/api/admin/hero-slides`; game questions and season: `/api/admin/game/*`, `game_season` setting). The admin Dashboard (built to its artboard) has no hero block, so hero slides stay in Settings. _Decide:_ keep it there, or ask for a hero shortcut on the Dashboard.
3. **Media read policy.** RLS function `media_is_public`: a media row is readable by guests only when its license is known (not `todo`) **and** published content uses it (member avatar or cover, album cover, published photo, post cover, event poster, hero slide image, city spot model, and the fan club references added in `0002_fan.sql`). Unlicensed media is hidden everywhere. _Alternative:_ serve every media row publicly (simpler, but unlicensed and unused rows, such as fan notice images, would become readable to guests). _Decide:_ keep the strict policy (recommended while no licensed photos exist) or relax it.
4. **Wrapped stream source.** There is no stream-logging UI, so there is no stream data: the Wrapped has no stream-minutes or top-track cards. _Decide:_ add a stream-logging feature (fans enter minutes, or link a listening-history source), or keep Wrapped to activity, binder, trades and capsules only.

## Known gaps (not bugs in the code, but not done or not verified)

- **No notification channel.** Trade matches, capsule openings and event reminders are recorded in the database; nothing is emailed or pushed. The crons report `notified: 0`. _Decide:_ email, web push, or in-app only.
- **Upload size.** Vercel rejects request bodies over about 4.5 MB before our code runs, but the media image cap is 10 MB, the model (.glb) cap is 4 MB and the fan notice cap is 8 MB. Images between 4.5 and 10 MB fail on Vercel (browser sees 413). _Decide:_ lower the caps to 4 MB, or move to client-side Blob uploads.
- **Vercel plan for the cron cadences.** `match-trades` every 15 minutes and `unlock-capsules` hourly need Vercel Pro; Hobby allows daily crons only. _Decide:_ Pro, or daily schedules.
- **Neon, Blob and Auth not verified live.** All tests run on PGlite and mocks. Not checked against a real Neon project: the `site_app` role not bypassing RLS (`rolbypassrls`, see runbook), the point-in-time restore window, Blob uploads, Neon Auth sign-in and sessions.
- **Google OAuth not verified.** The sign-in page offers it, but no OAuth client was configured or tried.
- **Signed-in Playwright flows are skipped.** There is no test account, so end-to-end checks cover guest pages only.
- **Seeded content is draft.** Members, albums, countdown, photocards and room items are inserted as `draft`; editors must publish them, and every published member fact needs a source URL.
- **No official photos.** Every image slot shows a gradient until editors upload licensed media with a credit.
- **CSP keeps `'unsafe-inline'` for scripts** (no nonce, to keep ISR). See `docs/runbook.md`, section 6.
- **Rate limits fail open** when the database is unreachable, and trust the first `x-forwarded-for` hop (safe on Vercel only).
- **`@supabase/auth-js` is in `package-lock.json`** as a dependency of `@neon/auth`. No source file uses Supabase.
- **`NEXT_PUBLIC_SITE_URL` and `SEED_ADMIN_EMAIL`** are listed in `.env.example` but not read by any code yet.
