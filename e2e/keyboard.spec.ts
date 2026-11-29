import { expect, test, type Page } from "@playwright/test";
import { open } from "./helpers";

// Keyboard pass: skip link, the menu sheet, the carousel, the photo lightbox and the sign-in form,
// each driven with Tab, Enter, arrows and Escape only. Pages with sample data are the dev-only /kit-* previews.

/** True when the focused element is inside `selector`. */
const focusIsIn = (page: Page, selector: string) =>
  page.evaluate((sel) => !!document.activeElement?.closest(sel), selector);

/**
 * True when focus is in the modal or has left the page for the browser's own UI (document.body). A native modal
 * <dialog> makes everything behind it inert, so Tab wraps through the browser chrome and never reaches the page.
 * What must never happen is focus landing on an element of the page behind the modal.
 */
const focusStaysModal = (page: Page, selector: string) =>
  page.evaluate(
    (sel) =>
      document.activeElement === document.body ||
      !!document.activeElement?.closest(sel),
    selector,
  );

test("skip link is the first stop, shows on focus and moves focus into the page", async ({
  page,
}) => {
  await open(page, "/about");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  const box = await skip.boundingBox();
  expect(box && box.y >= 0 && box.x >= 0, "skip link is on screen").toBe(true);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
  await page.keyboard.press("Tab");
  expect(await focusIsIn(page, "#main"), "next Tab lands in <main>").toBe(true);
});

test("the theme toggle works from the keyboard", async ({ page }) => {
  await open(page, "/about");
  const toggle = page.getByRole("button", { name: "Dark mode" });
  await toggle.focus();
  const before = await page
    .locator("html")
    .evaluate((h) => h.classList.contains("dark"));
  await page.keyboard.press("Enter");
  await expect(page.locator("html")).toHaveClass(
    before ? /^(?!.*\bdark\b)/ : /\bdark\b/,
  );
  await expect(toggle).toHaveAttribute(
    "aria-pressed",
    before ? "false" : "true",
  );
});

test("menu sheet traps focus, closes with Escape and gives focus back", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "the menu button only shows below 1200px");
  await open(page, "/about");
  const opener = page.getByRole("button", { name: "Open menu" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const sheet = page.locator("dialog[aria-label='Menu']");
  await expect(sheet).toBeVisible();
  expect(
    await focusIsIn(page, "dialog[aria-label='Menu']"),
    "focus moved into the sheet",
  ).toBe(true);
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press("Tab");
    expect(
      await focusStaysModal(page, "dialog[aria-label='Menu']"),
      `Tab ${i + 1} stays out of the page behind`,
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
});

test("carousel buttons work from the keyboard and show focus", async ({
  page,
}) => {
  const res = await open(page, "/kit-home");
  test.skip(res?.status() === 404, "kit previews are dev-only");
  const carousel = page.locator("[aria-roledescription='carousel']").first();
  await expect(carousel).toBeVisible();
  const counter = carousel.locator("span", { hasText: /\d+ \/ \d+/ });
  const next = carousel.getByRole("button", { name: "Next", exact: true });
  await next.focus();
  const outline = await next.evaluate(
    (el) => getComputedStyle(el).outlineStyle,
  );
  expect(outline, "focus ring on the Next button").not.toBe("none");
  const start = await counter.textContent();
  await page.keyboard.press("Enter");
  await expect(counter).not.toHaveText(start ?? "");
});

test("photo lightbox opens from the keyboard, traps focus, closes with Escape and restores focus", async ({
  page,
}) => {
  const res = await open(page, "/kit-photo");
  test.skip(res?.status() === 404, "kit previews are dev-only");
  const first = page.locator("button.ph").first();
  await expect(first).toBeVisible();
  await first.focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator("dialog.photo-lb");
  await expect(dialog).toBeVisible();
  expect(
    await focusIsIn(page, "dialog.photo-lb"),
    "focus moved into the lightbox",
  ).toBe(true);
  const counter = dialog.getByText(/^\d+ \/ \d+$/);
  const before = await counter.textContent();
  await page.keyboard.press("ArrowRight");
  await expect(counter).not.toHaveText(before ?? "");
  await page.keyboard.press("ArrowLeft");
  await expect(counter).toHaveText(before ?? "");
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    expect(
      await focusStaysModal(page, "dialog.photo-lb"),
      `Tab ${i + 1} stays out of the page behind`,
    ).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(first).toBeFocused();
});

test("sign-in form: labelled fields in a sensible Tab order, native validation blocks an empty submit", async ({
  page,
}) => {
  await open(page, "/auth/sign-in");
  const email = page.getByLabel("Email");
  const password = page.getByLabel("Password");
  await expect(email).toBeVisible();
  await expect(password).toBeVisible();
  await email.focus();
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: /^sign in$/i }).last(),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  // The required email is empty: the browser stops the submit and keeps focus on it.
  await expect(email).toBeFocused();
  await expect(page).toHaveURL(/\/auth\/sign-in/);
});
