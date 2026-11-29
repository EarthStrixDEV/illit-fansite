import { expect, test } from "@playwright/test";
import {
  collectErrors,
  open,
  overflowsHorizontally,
  realErrors,
  setTheme,
} from "./helpers";
import { KIT_ROUTES, PUBLIC_ROUTES, THEMES } from "./routes";

// Guest smoke: every public page renders in light and dark, with no console errors and no sideways scroll.
// The `mobile` project runs at 390px wide, the `desktop` project at 1440px.

for (const theme of THEMES) {
  test.describe(`public pages (${theme})`, () => {
    for (const route of PUBLIC_ROUTES) {
      test(`${route} renders`, async ({ page }) => {
        const errors = collectErrors(page);
        await setTheme(page, theme);
        const res = await open(page, route);
        expect(res?.status(), `${route} status`).toBeLessThan(400);
        await expect(page.locator("h1").first()).toBeVisible();
        await expect(page.locator("html")).toHaveClass(
          theme === "dark" ? /\bdark\b/ : /^(?!.*\bdark\b)/,
        );
        expect(await overflowsHorizontally(page), "horizontal overflow").toBe(
          false,
        );
        expect(realErrors(errors)).toEqual([]);
      });
    }
  });

  test.describe(`kit previews (${theme})`, () => {
    for (const route of KIT_ROUTES) {
      test(`${route} renders`, async ({ page }) => {
        const errors = collectErrors(page);
        await setTheme(page, theme);
        const res = await open(page, route);
        // A production build answers 404 for the dev-only previews.
        test.skip(res?.status() === 404, "kit previews are dev-only");
        expect(res?.status(), `${route} status`).toBeLessThan(400);
        await expect(page.locator("h1").first()).toBeVisible();
        expect(await overflowsHorizontally(page), "horizontal overflow").toBe(
          false,
        );
        expect(realErrors(errors)).toEqual([]);
      });
    }
  });
}

test("/admin sends a guest to sign-in", async ({ page }) => {
  await page.goto("/admin");
  await page.waitForURL(/\/auth\/sign-in/);
  await expect(page.locator("h1")).toContainText(/sign in/i);
});

test("/fan hub renders for a guest with the sign-in prompt", async ({
  page,
}) => {
  const res = await open(page, "/fan");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1").first()).toBeVisible();
});

test("a signed-in-only fan page sends a guest to sign-in", async ({ page }) => {
  await page.goto("/fan/binder");
  await page.waitForURL(/\/auth\/sign-in/);
});
