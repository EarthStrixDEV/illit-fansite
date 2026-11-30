# Content research brief (real data and images for the site)

The site shows mock data (placeholder facts, one lead track per album, sample events, gradients). This pass replaces it with real, sourced content found on the internet. Several research agents work in parallel, each owning one topic and its own files.

## Hard rules (from the plan and the owner)

- **Every fact carries a source URL.** Members' facts, album dates and tracklists, events: each row has the page it came from. No source, no row. Prefer, in order: the official BELIFT LAB / ILLIT pages and official social accounts, the official streaming and YouTube pages, then reputable references (Wikipedia, Melon, Genie, Naver, Korean and Japanese music press). Two sources for anything surprising. When sources disagree, take the official one and say so in `notes`.
- **Never invent.** If you cannot verify a value, leave it `null` or leave the row out and list it in your report under "not found". No guessed dates, no guessed tracklists, no made-up venues. Today is the date your clock says; do not list an event as upcoming if its date has passed.
- **No member quotes, no private life, no health, no relationships, no rumours.** Facts are public career and profile facts only (debut, roles, release data, official activities, birthdate and nationality as published by the agency). Write summaries in your own words; do not paste long text from any page (a fact is one short statement).
- **Images: only openly licensed files.** Allowed: Public Domain / CC0, CC BY, CC BY-SA (any version), found on Wikimedia Commons (or another page that states the licence explicitly). NOT allowed: anything NC or ND, "all rights reserved", press and promo photos, album covers, logos, screenshots of videos, fan photos from social media. Credit alone does not give a right to use a picture. If the licence on the file page is unclear, skip the file. Keep, for each image: author, licence name, licence URL, the file page URL.
- **Neutral and kind.** Unofficial fan site: do not claim to speak for the group or BELIFT LAB; no ranking, no fan-war content.
- Everything is imported as **draft**. Editors review and publish in `/admin`.

## Shape of the work

Each agent owns ONE research area and these files only:

- `data/content/<topic>.json` (the research result; format in each section),
- `scripts/content/<topic>.ts` exporting `async function import<Topic>(db: ContentDb): Promise<ImportResult>` (idempotent upsert by natural key, validates the JSON with zod through `readContent` in `scripts/content/shared.ts`),
- `tests/content-<topic>/**` (PGlite: `tests/db/helpers.ts` `createMigratedDb`; the importer on a seeded database: creates, reruns without duplicates, rejects a row with no source, keeps `status = 'draft'` for new rows, does not touch editor-set `published` status),
- `docs/content-sources-<topic>.md` (every source consulted: URL, what it was used for, and the rows or values that could not be verified).

Read first: `lib/db/schema.ts` (tables), `drizzle/0001_base.sql` (checks and triggers: `require_fact_sources`, `published_event_has_source`, album types, `tracklist_complete`, media licence rules), `scripts/seed-core.ts` (the mock rows you replace, by the same slugs), `scripts/content/shared.ts`. Do not edit shared files, `drizzle/*`, `lib/db/schema.ts`, `package.json`, or another agent's files. The orchestrator `scripts/import-content.ts` and `npm run db:import` are written afterwards by the parent.

How to work: use WebSearch (several queries in your own language mix: English, Korean, Japanese, Thai where useful) and read the pages through PowerShell `Invoke-WebRequest` or the available fetch tools when a page needs reading; record the URL of every page you use. Be quick and focused: stop searching once a value is confirmed by its source. Keep your final report short (what you found, what you could not verify, files, test result).

## Areas and JSON formats

### members -> `data/content/members.json`

The 5 members, slugs `yunah`, `minju`, `moka`, `wonhee`, `iroha` (existing rows; `color_hex` stays as it is). Array of `{ slug, stageName, nameNative, realName | null, birthDate "YYYY-MM-DD" | null, nationality | null, position: string[] (e.g. "Vocalist", "Dancer": only as stated by official or reference pages), bio (<= 400 chars, own words, built only from the sourced facts), facts: [{ label, value, sourceUrl, sortOrder }] }` with 4 to 8 facts per member (pre-debut background, R U Next? participation, training, debut, notable public activities), each one short, factual, and sourced. The importer replaces the member's facts with these (the seeded ones have no source) and fills the member columns.

### discography -> `data/content/discography.json`

All releases to date (Korean and Japanese, EPs, single albums, singles, collaborations the group is credited on, OST if official). Array of `{ slug (kebab-case; keep existing slugs super-real-me, ill-like-you, bomb, not-cute-anymore, mamihlapinatapai), title, albumType (one of the types in lib/music/types.ts ALBUM_TYPES), releaseDate "YYYY-MM-DD", description (<= 300 chars, own words), spotifyUrl | null (the official album page, only if verified), sources: [url], tracklistComplete: boolean, tracks: [{ trackNo, title, durationSec | null, isTitleTrack, spotifyUrl | null, youtubeUrl | null (official channel MV or audio only), memberSlugs?: [slug] only if an official credit says who sang/performed }] }`. `tracklistComplete` is true only when you have the full official tracklist. Replace the one-track seed rows with the real ones (the importer upserts tracks by `(album, track_no)`; keep the trigger rules in mind: track numbers are unique per album).

### events -> `data/content/events.json`

Official activities from debut to today and announced upcoming ones: concerts and tours, showcases, fan meetings, fansigns, festivals, music-show and broadcast appearances worth listing, anniversary events (types: see lib/schedule/types.ts EVENT_TYPES). Array of `{ title, eventType, timezone (IANA zone of the venue), shows: ["YYYY-MM-DDTHH:mm", ...] local time in that zone (date only is fine when the time is unknown: use "YYYY-MM-DD" and the importer assumes 18:00 local), venue | null, city | null, country | null, ticketUrl | null, sourceUrl (required: the official announcement or the best reliable report), isCancelled: boolean, notes }`. Only events you can source. For multi-day or multi-city tours create one event per city with its `shows`. Mark an event cancelled or postponed only when the source says so.

### about -> `data/content/about.json`

Replaces the mock copy of the About page and the site chrome: group basics (debut date, label, number of members, name meaning only if officially stated, fandom name GLLIT and its stated meaning/colour only if an official source says so), a timeline of 8 to 15 milestones (debut, releases, awards only if verified, tours), the official links (official website/profile, YouTube, Spotify artist page, official social accounts: verify each URL exists and is the official account), and short disclaimer-style copy. First read `app/(public)/about/page.tsx`, `lib/about/**`, `components/about/**` and `lib/settings/schema.ts` to see exactly which fields the page reads (`pages` rows, `site_settings` keys such as `social_links` and `fandom`), then make the JSON match that structure and write the importer for exactly those rows. Do not change code outside your files; if the page needs a field that does not exist, report it.

### images -> `data/content/images.json` and `public/images/commons/*`

Openly licensed images only (see the rules). Search Wikimedia Commons for ILLIT, each member, and the group at events (categories "ILLIT", member names, event names). For each accepted file download the original or a reasonably sized rendition (max about 1600 px on the long side, jpg or webp, keep file size under 1.5 MB; if the file is much larger use the Commons thumbnail URL for that size) into `public/images/commons/<kebab-file-name>`, and record `{ file: "/images/commons/<name>", path: "commons/<name>" (unique), mimeType, width, height, alt (one plain sentence describing the picture), credit ("<Author> / Wikimedia Commons / <Licence name>"), licenceName, licenceUrl, sourceUrl (the Commons file page), kind "photos", subjects: [member slugs or "group"], takenOn "YYYY-MM-DD" | null, caption | null, use: "avatar" | "cover" | "gallery" }`. If a recognisable member appears alone and the image is good for it, mark one `avatar` and one `cover` candidate per member; otherwise `gallery`. Also record every image you REJECTED with the reason in the sources document (licence NC/ND, unclear, press photo). The importer inserts `media` rows with `url = file`, `license = 'licensed'`, `kind = 'photos'`, the credit and `source_url`, links member avatar/cover where `use` says so (only for members whose `subjects` is exactly that member), and adds `photos` rows (draft) for gallery images. If almost nothing qualifies, that is a valid result: say so plainly.

## Done

Each agent: its JSON validates through its importer, its tests pass (`npx vitest run tests/content-<topic>`), `npx tsc --noEmit` and `npx eslint` on its files pass, prettier on its files. Do not run the whole test suite or a build. Do not commit; the parent reviews and commits.
