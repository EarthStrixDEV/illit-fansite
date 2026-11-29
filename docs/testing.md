# Testing

Two suites, kept apart on purpose.

| Suite             | Command                    | What it covers                                | Needs    |
| ----------------- | -------------------------- | --------------------------------------------- | -------- |
| Unit and database | `npm test` (vitest)        | queries, routes, view logic, RLS on PGlite    | nothing  |
| End to end        | `npm run e2e` (Playwright) | pages in a real browser: smoke, axe, SEO tags | Chromium |

`npm test` never runs `e2e/`: its files end in `.spec.ts`, vitest only picks up `*.test.ts(x)`.

## Playwright

One-time setup (Chromium only):

```powershell
npm ci
npx playwright install chromium
```

Run:

```powershell
npm run e2e                     # everything, desktop (1440px) and mobile (390px)
npm run e2e -- a11y             # the axe sweep only
npm run e2e -- --project=mobile # one viewport
npx playwright show-report      # open the last HTML report
```

### Which server it tests

`playwright.config.ts` starts the server itself, on port `3217` (override with `E2E_PORT`).

| `E2E_SERVER`    | Server                             | Use it for                                                                                                                                                                            |
| --------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev` (default) | `next dev --webpack`               | the guest sweeps. Needs no database and no secrets: every public read falls back to its empty state. The only mode that serves the `/kit-*` previews (they answer 404 in production). |
| `start`         | `next start` after `npm run build` | a production check with the real environment. Without `DATABASE_URL_APP` a production server fails loudly on dynamic pages, by design.                                                |

`E2E_BASE_URL=https://preview.example.com npm run e2e -- smoke` tests a server that is already running (nothing is started).

### What is in `e2e/`

| File               | Checks                                                                                                                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`    | every public page and `/kit-*` preview renders for a guest, in light and dark, with no console errors and no horizontal scroll at 390px; `/admin` and `/fan/binder` send a guest to sign-in; `/fan` renders for a guest |
| `a11y.spec.ts`     | axe (WCAG 2.0/2.1/2.2 A and AA) on the same routes, light and dark, both viewports. Rules switched off are listed in `ALLOWED_RULES` with the reason                                                                    |
| `keyboard.spec.ts` | skip link, menu sheet (focus trap, Escape, focus restore), carousel buttons, photo lightbox, sign-in form                                                                                                               |
| `seo.spec.ts`      | `robots.txt`, `sitemap.xml`, title, description, canonical, Open Graph and Twitter tags, `noindex` on private pages, the generated share image                                                                          |
| `flows.spec.ts`    | the signed-in flows (editor publishes a member, fan plays the game, bias, binder, capsule). **Skipped**: they need a real sign-in and a seeded database. The steps are written in each test                             |

### Adding a route to the sweeps

Add it to `e2e/routes.ts`. A page that cannot render without data does not belong in the guest list.

### Notes

- Light and dark are set through `localStorage.theme` before the page loads, the same key the site reads.
- Console errors fail a test. Errors from Google Fonts and from headless WebGL drivers are ignored (`realErrors` in `e2e/helpers.ts`).
- `/admin` redirects with stubbed Neon Auth values (see `webServer.env`); a real value in your environment wins.
