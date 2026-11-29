import { defineConfig, devices } from "@playwright/test";

// E2E_SERVER=dev (default): `next dev --webpack`. It works with no database (every public read falls back to its
//   empty state) and serves the dev-only /kit-* previews, so the guest smoke and axe sweeps run anywhere.
// E2E_SERVER=start: `next start` on an existing build (`npm run build` first). Needs the real env and database;
//   without DATABASE_URL_APP a production server fails loudly on dynamic pages, and the /kit-* previews are 404.
// E2E_BASE_URL: test an already running server; no server is started.
const PORT = Number(process.env.E2E_PORT ?? 3217);
const mode = process.env.E2E_SERVER === "start" ? "start" : "dev";
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "mobile",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command:
          mode === "start"
            ? `npx next start -p ${PORT}`
            : `npx next dev --webpack -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 300_000,
        env: {
          NEXT_PUBLIC_SITE_URL: baseURL,
          // Stub values so the /admin guard can redirect a guest with no real auth project. Test-only; a real
          // value in the environment wins.
          NEON_AUTH_BASE_URL:
            process.env.NEON_AUTH_BASE_URL ?? "http://127.0.0.1:9/e2e-stub",
          NEON_AUTH_COOKIE_SECRET:
            process.env.NEON_AUTH_COOKIE_SECRET ??
            "e2e-only-cookie-secret-not-for-production-use",
        },
      },
});
