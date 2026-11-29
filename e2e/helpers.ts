import type { Page, Response } from "@playwright/test";
import type { Theme } from "./routes";

/** Sets the saved theme before any page script runs (the site reads `localStorage.theme` on first paint). */
export async function setTheme(page: Page, theme: Theme): Promise<void> {
  await page.addInitScript((t) => {
    try {
      localStorage.setItem("theme", t);
    } catch {
      /* storage blocked: the system theme applies */
    }
  }, theme);
}

/** Console errors and uncaught page errors seen while a test runs. */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
  });
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  return errors;
}

/** Errors worth failing on. Third-party font and WebGL-driver noise from a headless run is dropped. */
export function realErrors(errors: string[]): string[] {
  return errors.filter(
    (e) =>
      !/fonts\.(googleapis|gstatic)\.com/.test(e) &&
      !/GPU stall|WebGL|GL Driver|swiftshader/i.test(e),
  );
}

/** Opens a path and waits for the page to be ready; returns the response (null on a client-side only change). */
export async function open(page: Page, path: string): Promise<Response | null> {
  const res = await page.goto(path, { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("load");
  // Let hydration and the first effects settle.
  await page.waitForTimeout(400);
  return res;
}

/** True when the page scrolls sideways: its content is wider than the viewport. */
export async function overflowsHorizontally(page: Page): Promise<boolean> {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth > window.innerWidth + 1 ||
      document.body.scrollWidth > window.innerWidth + 1,
  );
}
