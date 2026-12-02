<div align="center">

# 🍓 ILLIT Fan Site

**An unofficial fan site for ILLIT (아일릿) — and GLLIT, the fan club that lives inside it.**

Discography, members, schedule and photos on the public side. A fan club hub, photocard binder, live waiting room and a yearly "Wrapped" on the member side. A daily AI-drafted blog and a full admin panel behind it.

[![CI](https://github.com/EarthStrixDEV/illit-fansite/actions/workflows/ci.yml/badge.svg)](https://github.com/EarthStrixDEV/illit-fansite/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Postgres](https://img.shields.io/badge/Neon-Postgres-00E599?logo=postgresql&logoColor=white)

</div>

> **Unofficial.** This is a fan project. It is not affiliated with, endorsed by, or connected to ILLIT, BELIFT LAB or HYBE. Photos and logos are used only when they carry an open licence, and every image keeps its credit, licence and source page.

---

## ✨ What's inside

### Public site

| Area              | What it does                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------- |
| **Home**          | Hero slides, latest releases, upcoming events                                               |
| **Members**       | Profiles for all five members, each with her own colour                                     |
| **Music**         | Discography with release details                                                            |
| **Schedule**      | Events shown in Korea time and Thai time; unknown start times show the date only            |
| **Photos**        | Licensed gallery with a visible credit on every image                                       |
| **About**         | Group history, sourced and reviewed                                                         |
| **Blog**          | One AI-drafted post a day, reviewed by an editor before it goes live                        |
| **Quiz game**     | Signed rounds with a leaderboard                                                            |
| **City**          | A 3D map built with React Three Fiber, with a non-3D fallback                               |

### 💗 GLLIT fan club (sign-in required)

| Feature              | What it does                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------ |
| **Hub**              | Nickname, day-count since joining, bias colour and album-era theming, countdown to the debut anniversary |
| **Notice reader**    | Upload a schedule notice image, an AI vision model reads it into events, export to `.ics` / Google Calendar |
| **Binder + trades**  | Photocard collection tracker with have / want, trade matching and a trade lifecycle. No payments, ever |
| **Live waiting room** | Real-time presence, cheers and a live feed ahead of a countdown                                        |
| **Time capsule**     | Letters that open on the anniversary                                                                   |
| **Wrapped**          | A yearly recap with shareable slide images, built on 1 December                                        |
| **My Room**          | A room decorated with items that are earned, never sold                                                |

### 🛠 Admin

Members, releases, schedule, photos, media, blog jobs, hero slides, game items, city spots, fan club content, site settings, pages and user roles.

---

## 🧱 Tech stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & motion:** Tailwind CSS 4, Framer Motion, dnd-kit (drag to reorder)
- **3D:** three.js, React Three Fiber, drei
- **Database:** Neon Postgres with Drizzle ORM and **row-level security**. Request code runs as a non-bypass role (`site_app`); the owner client is limited to cron routes and seeding
- **Auth:** Neon Auth (managed Better Auth)
- **Storage:** Vercel Blob
- **AI:** Anthropic Claude through the official SDK, for blog drafts and notice reading
- **Validation:** Zod on every input
- **Quality:** Vitest on PGlite (in-process Postgres), Playwright with axe-core accessibility checks, ESLint, Prettier, GitHub Actions CI

---

## 🚀 Getting started

**Requirements:** Node.js 22+, a Neon project, a Vercel Blob store.

```bash
git clone https://github.com/EarthStrixDEV/illit-fansite.git
cd illit-fansite
npm ci
cp .env.example .env.local   # then fill in the values
```

Set up the database, then start the dev server:

```bash
npm run db:migrate   # applies drizzle/*.sql in order, each file once
npm run db:seed      # empty database only; seeded rows start as drafts
npm run dev          # http://localhost:3000
```

> Pages render without a database (empty states), and every public page has a `kit-*` preview route with sample data.

### Environment variables

`.env.example` is the checked list; a test fails if code reads a variable that is not in it.

| Variable                                         | Purpose                                                   |
| ------------------------------------------------ | --------------------------------------------------------- |
| `DATABASE_URL`                                   | Owner role, pooled. Crons and seed only                   |
| `DATABASE_URL_UNPOOLED`                          | Owner role, direct. `db:migrate` only                     |
| `DATABASE_URL_APP`                               | Role `site_app` (RLS applies). Every request              |
| `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`  | Neon Auth                                                 |
| `BLOB_READ_WRITE_TOKEN`                          | Media uploads, notice images, Wrapped slides              |
| `AI_API_KEY`, `AI_MODEL`                         | Blog drafts and notice reader                             |
| `GAME_TOKEN_SECRET`                              | Signs quiz round tokens                                   |
| `CRON_SECRET`                                    | Bearer secret checked by every `/api/cron/*` route        |
| `NEXT_PUBLIC_SITE_URL`                           | Public origin for canonical URLs, Open Graph, sitemap     |

---

## 📜 Scripts

| Command                | Does                                                  |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | Start the dev server                                  |
| `npm run build`        | Production build                                      |
| `npm run lint`         | ESLint                                                |
| `npm run typecheck`    | `tsc --noEmit`                                        |
| `npm test`             | Vitest                                                |
| `npm run e2e`          | Playwright (with axe accessibility checks)            |
| `npm run format`       | Prettier                                              |
| `npm run db:migrate`   | Apply SQL migrations                                  |
| `npm run db:seed`      | Seed an empty database                                |
| `npm run db:import`    | Load researched content from `data/content/*.json` as drafts |
| `npm run db:publish`   | Publish the reviewed imported content                 |

CI runs lint, typecheck, tests and build on every pull request.

---

## ⏱ Cron jobs

Defined in `vercel.json`; each answers `401` without `Authorization: Bearer $CRON_SECRET`.

| Route                       | Schedule (UTC)  | Does                                       |
| --------------------------- | --------------- | ------------------------------------------ |
| `/api/cron/ai-blog`         | daily 02:00     | Drafts the day's blog post                 |
| `/api/cron/match-trades`    | daily 01:00     | Records new photocard trade matches        |
| `/api/cron/unlock-capsules` | daily 00:00     | Counts opened capsules, purges old presence |
| `/api/cron/build-wrapped`   | 1 Dec 00:00     | Builds every fan's Wrapped                 |

> All crons are daily so the project deploys on Vercel Hobby. On Pro they can run more often; see the runbook.

---

## 📚 Docs

| File                                                                 | About                                                    |
| -------------------------------------------------------------------- | -------------------------------------------------------- |
| [`docs/runbook.md`](docs/runbook.md)                                 | Deploy order, rollback, secret rotation, security notes  |
| [`docs/testing.md`](docs/testing.md)                                 | How the test suites are set up                           |
| [`docs/open-decisions.md`](docs/open-decisions.md)                   | Decisions still waiting on the owner                     |
| [`docs/fan-club-brief.md`](docs/fan-club-brief.md)                   | Rules and scope for each fan club feature                |
| [`docs/content-research-brief.md`](docs/content-research-brief.md)   | How content is researched, sourced and reviewed          |

---

## 🧭 Content rules

- No official photos or logos without a licence. Images carry credit, licence and source.
- No AI that imitates a real member's voice or chat.
- Nothing is sold; fan room items are earned only; trades never involve payment.
- No invented facts or quotes. Researched content ships as draft and an editor publishes it.

---

<div align="center">

Made with 💗 for GLLIT.

</div>
