import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SKIP = new Set([
  "node_modules",
  ".next",
  ".git",
  "tests",
  // Playwright tooling: E2E_PORT, E2E_SERVER, E2E_BASE_URL and AXE_LOG only steer the test run, never the app.
  "e2e",
  "playwright.config.ts",
  "test-results",
  "playwright-report",
  "docs",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(name)) out.push(full);
  }
  return out;
}

// Set by the platform or the tooling, not by us.
const PLATFORM = /^(NODE_ENV|NEXT_PHASE|CI|VERCEL.*|NEXT_RUNTIME|TZ)$/;

/** Every env var name the source reads: process.env.X, process.env["X"], requireEnv("X"), need("X"). */
function readVars(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const add = (name: string, file: string) =>
    found.set(name, [...(found.get(name) ?? []), path.relative(ROOT, file)]);
  for (const file of walk(ROOT)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g))
      add(m[1], file);
    for (const m of text.matchAll(
      /process\.env\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g,
    ))
      add(m[1], file);
    for (const m of text.matchAll(
      /\b(?:requireEnv|need)\(\s*["']([A-Z][A-Z0-9_]*)["']\s*\)/g,
    ))
      add(m[1], file);
  }
  return found;
}

function documented(): Set<string> {
  const text = readFileSync(path.join(ROOT, ".env.example"), "utf8");
  return new Set([...text.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]));
}

describe(".env.example", () => {
  it("lists every environment variable the code reads", () => {
    const docs = documented();
    const missing = [...readVars()]
      .filter(([name]) => !PLATFORM.test(name) && !docs.has(name))
      .map(([name, where]) => `${name} (${[...new Set(where)].join(", ")})`);
    expect(
      missing,
      "Add these to .env.example with a comment (and to the runbook's Vercel env list)",
    ).toEqual([]);
  });

  it("has the variables the runbook promises", () => {
    const docs = documented();
    for (const name of [
      "DATABASE_URL",
      "DATABASE_URL_UNPOOLED",
      "DATABASE_URL_APP",
      "NEON_AUTH_BASE_URL",
      "NEON_AUTH_COOKIE_SECRET",
      "BLOB_READ_WRITE_TOKEN",
      "AI_API_KEY",
      "AI_MODEL",
      "CRON_SECRET",
      "GAME_TOKEN_SECRET",
      "NEXT_PUBLIC_SITE_URL",
      "SEED_ADMIN_EMAIL",
    ])
      expect(docs.has(name), name).toBe(true);
  });

  it("has no real secrets: every value is empty or a local default", () => {
    const text = readFileSync(path.join(ROOT, ".env.example"), "utf8");
    for (const m of text.matchAll(/^([A-Z][A-Z0-9_]*)=(.*)$/gm))
      expect(m[2] === "" || /^https?:\/\/localhost/.test(m[2]), m[1]).toBe(
        true,
      );
  });
});
