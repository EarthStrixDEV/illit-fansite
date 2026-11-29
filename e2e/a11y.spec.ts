import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { appendFileSync } from "node:fs";
import { open, setTheme } from "./helpers";
import { KIT_ROUTES, PUBLIC_ROUTES, THEMES } from "./routes";

// axe sweep over every public route and every /kit-* preview, as a guest, light and dark.
// The `desktop` project is 1440px wide and the `mobile` project 390px.
// Run with `npm run e2e -- a11y`. Each failure lists the rule, how many nodes and the first selectors.
// Set AXE_LOG=path/to/file.jsonl to also append every violation as one JSON line (handy for triage).

/**
 * Rules switched off, each because the finding comes from the design itself and not from the code.
 * Keep this list short. Add a rule only with the reason.
 */
const ALLOWED_RULES: { id: string; reason: string }[] = [
  {
    id: "label-content-name-mismatch",
    reason:
      "axe marks this rule experimental (WCAG 2.5.3 Label in Name). It flags buttons and cards whose aria-label is " +
      "a clean action name ('Open photo 2 of 6', 'Play Sunday Morning', 'Yunah profile') while the visible text also " +
      "holds badges, credits, durations and numbers. Checked by hand on every page it flagged: each name contains " +
      "the main visible label (the title, stage name or action), so a voice-control user can say it. " +
      "Left in as-is: putting every credit and badge into the name would make screen-reader names much worse.",
  },
];

const disabled = ALLOWED_RULES.map((r) => r.id);

/**
 * Known failures that belong to another session's files. `test.fail` keeps them visible: the test runs,
 * is expected to fail, and starts reporting once the owner fixes it (remove the entry then).
 */
const OTHER_SESSION: Record<
  string,
  { theme?: "light" | "dark"; reason: string }
> = {
  "/kit-game": {
    theme: "dark",
    reason:
      "Game restyle session: .game-board-* text is #f4f2ff on #6c6f8e (4.41:1, needs 4.5:1) in dark mode. Not edited here.",
  },
};

for (const theme of THEMES) {
  for (const [group, routes] of [
    ["public", PUBLIC_ROUTES],
    ["kit", KIT_ROUTES],
  ] as const) {
    test.describe(`axe: ${group} routes (${theme})`, () => {
      for (const route of routes) {
        test(route, async ({ page }, info) => {
          const known = OTHER_SESSION[route];
          test.fail(
            !!known && (!known.theme || known.theme === theme),
            known?.reason,
          );
          await setTheme(page, theme);
          const res = await open(page, route);
          test.skip(
            group === "kit" && res?.status() === 404,
            "kit previews are dev-only",
          );
          // The page must be the real one, not an error page.
          expect(res?.status()).toBeLessThan(400);
          const results = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
            .disableRules(disabled)
            // The Next.js dev overlay is not part of the site.
            .exclude("nextjs-portal")
            .analyze();
          const lines = results.violations.map((v) => {
            const first = v.nodes
              .slice(0, 3)
              .map(
                (n) =>
                  `${n.target.join(" ")} [${n.failureSummary?.split("\n")[1]?.trim().slice(0, 140) ?? ""}]`,
              )
              .join("\n      ");
            return `${v.id} x${v.nodes.length} (${v.impact}): ${v.help}\n      ${first}`;
          });
          if (process.env.AXE_LOG) {
            for (const v of results.violations)
              appendFileSync(
                process.env.AXE_LOG,
                JSON.stringify({
                  project: info.project.name,
                  theme,
                  route,
                  rule: v.id,
                  count: v.nodes.length,
                  nodes: v.nodes.map((n) => ({
                    target: n.target.join(" "),
                    why: n.failureSummary?.split("\n")[1]?.trim(),
                  })),
                }) + "\n",
              );
          }
          expect(lines.join("\n"), `axe violations on ${route}`).toBe("");
        });
      }
    });
  }
}
