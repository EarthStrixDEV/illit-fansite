import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SKIP = new Set([
  "node_modules",
  ".next",
  ".git",
  "tests",
  "test-results",
  "playwright-report",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(name))
      out.push(path.relative(ROOT, full).split(path.sep).join("/"));
  }
  return out;
}

const sources = walk(ROOT).map((file) => ({
  file,
  text: readFileSync(path.join(ROOT, file), "utf8"),
}));

// Files that may mention adminDb (the owner connection, which bypasses RLS). Request code goes through withUser().
const OWNER_CLIENT_ALLOWED: Record<string, string> = {
  "lib/db/client.ts": "defines it",
  "scripts/seed.ts": "seed runs as the owner",
  "scripts/import-content.ts":
    "the content import runs as the owner (npm run db:import)",
  "scripts/publish-content.ts":
    "publishing the reviewed content runs as the owner (npm run db:publish)",
  "app/api/cron/ai-blog/route.ts": "cron, guarded by CRON_SECRET",
  "app/api/cron/build-wrapped/route.ts": "cron, guarded by CRON_SECRET",
  "app/api/cron/match-trades/route.ts": "cron, guarded by CRON_SECRET",
  "app/api/cron/unlock-capsules/route.ts": "cron, guarded by CRON_SECRET",
  "lib/fan/binder-cron.ts":
    "comment only: the match-trades cron passes the owner client in",
  "lib/game/public-queries.ts":
    "documented: game_season read (not a public setting key) and the score insert (site_app cannot insert scores)",
  "lib/fan/notice-read.ts":
    "documented: notice job state updates (site_app has no UPDATE grant); every update repeats the user id",
};

describe("owner database client", () => {
  it("adminDb is only used in the allowlisted files", () => {
    const users = sources
      .filter((s) => /\badminDb\b/.test(s.text))
      .map((s) => s.file);
    const unexpected = users.filter((f) => !(f in OWNER_CLIENT_ALLOWED));
    expect(
      unexpected,
      "New use of adminDb() bypasses RLS. Use withUser(), or justify it and add the file to OWNER_CLIENT_ALLOWED.",
    ).toEqual([]);
    const stale = Object.keys(OWNER_CLIENT_ALLOWED).filter(
      (f) => !users.includes(f),
    );
    expect(
      stale,
      "Remove files from the allowlist that no longer use adminDb",
    ).toEqual([]);
  });

  it("the owner connection strings are read only by the db client and the scripts", () => {
    const readers = sources
      .filter((s) => /DATABASE_URL(?:_UNPOOLED)?(?![A-Z_])/.test(s.text))
      .map((s) => s.file)
      .filter((f) => !f.startsWith("scripts/"));
    expect(readers).toEqual(["lib/db/client.ts"]);
  });

  it("client components never import the database modules", () => {
    const bad = sources
      .filter((s) => /^["']use client["']/m.test(s.text))
      .filter((s) =>
        /from ["'](@\/lib\/db\/|(\.\.?\/)+(.*\/)?db\/)/.test(s.text),
      )
      .map((s) => s.file);
    expect(bad).toEqual([]);
  });
});

describe("no Supabase", () => {
  it("no source file imports or mentions @supabase / supabase-js", () => {
    const hits = sources
      .filter((s) => /@supabase|supabase-js/i.test(s.text))
      .map((s) => s.file);
    expect(hits).toEqual([]);
  });

  it("package.json does not depend on Supabase directly", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(ROOT, "package.json"), "utf8"),
    );
    const names = Object.keys({
      ...pkg.dependencies,
      ...pkg.devDependencies,
    });
    expect(names.filter((n) => /supabase/i.test(n))).toEqual([]);
  });
});

describe("vercel.json crons", () => {
  const cfg = JSON.parse(
    readFileSync(path.join(ROOT, "vercel.json"), "utf8"),
  ) as { crons: { path: string; schedule: string }[] };

  it("lists exactly the 4 cron routes", () => {
    expect(cfg.crons.map((c) => c.path).sort()).toEqual([
      "/api/cron/ai-blog",
      "/api/cron/build-wrapped",
      "/api/cron/match-trades",
      "/api/cron/unlock-capsules",
    ]);
  });

  it("every cron route checks CRON_SECRET, and every /api/cron route is scheduled", () => {
    for (const c of cfg.crons) {
      const text = readFileSync(
        path.join(ROOT, "app", c.path.slice(1), "route.ts"),
        "utf8",
      );
      expect(text, c.path).toContain("requireCronSecret(");
    }
    const onDisk = readdirSync(path.join(ROOT, "app", "api", "cron"));
    expect(onDisk.map((d) => `/api/cron/${d}`).sort()).toEqual(
      cfg.crons.map((c) => c.path).sort(),
    );
  });
});
