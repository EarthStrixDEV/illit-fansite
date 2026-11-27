import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { readAllSettings, saveSetting } from "@/lib/settings/admin-queries";
import { SETTING_DEFAULTS, SETTING_KEYS } from "@/lib/settings/schema";
import { createMigratedDb } from "../db/helpers";
import { ADMIN, EDITOR, putRaw, seedProfiles, withUserOn } from "./helpers";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate site_settings");
});

const asAdmin = <T>(fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, ADMIN, fn);
const asEditor = <T>(fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, EDITOR, fn);

const rowCount = async () =>
  (await pg.query<{ n: number }>("select count(*)::int n from site_settings"))
    .rows[0].n;

describe("readAllSettings", () => {
  it("returns every key with its default when nothing is stored", async () => {
    const all = await asAdmin((db) => readAllSettings(db));
    expect(Object.keys(all).sort()).toEqual([...SETTING_KEYS].sort());
    for (const key of SETTING_KEYS) {
      expect(all[key]).toEqual({ value: SETTING_DEFAULTS[key], stored: false });
    }
  });

  it("a stored value wins over the default and is marked stored", async () => {
    await putRaw(pg, "site_name", "My Fan Hub");
    await putRaw(pg, "photo_layout", "grid");
    const all = await asAdmin((db) => readAllSettings(db));
    expect(all.site_name).toEqual({ value: "My Fan Hub", stored: true });
    expect(all.photo_layout).toEqual({ value: "grid", stored: true });
    expect(all.nav.stored).toBe(false);
  });

  it("an invalid stored value falls back to the default and is not marked stored", async () => {
    await putRaw(pg, "footer", { text: "Fan site, all rights reserved." });
    await putRaw(pg, "nav", [{ label: "x", href: "javascript:alert(1)" }]);
    await putRaw(pg, "photo_layout", "carousel");
    const all = await asAdmin((db) => readAllSettings(db));
    expect(all.footer).toEqual({
      value: SETTING_DEFAULTS.footer,
      stored: false,
    });
    expect(all.nav).toEqual({ value: SETTING_DEFAULTS.nav, stored: false });
    expect(all.photo_layout).toEqual({
      value: SETTING_DEFAULTS.photo_layout,
      stored: false,
    });
  });

  it("ignores rows for keys it does not know", async () => {
    await putRaw(pg, "legacy_key", { a: 1 });
    const all = await asAdmin((db) => readAllSettings(db));
    expect(Object.keys(all)).not.toContain("legacy_key");
  });
});

describe("saveSetting", () => {
  it("inserts the row and returns the parsed (trimmed) value", async () => {
    const saved = await asAdmin((db) =>
      saveSetting(db, "site_name", "  ILLIT Hub  "),
    );
    expect(saved).toBe("ILLIT Hub");
    const row = await pg.query<{ value: unknown }>(
      "select value from site_settings where key = 'site_name'",
    );
    expect(row.rows).toEqual([{ value: "ILLIT Hub" }]);
  });

  it("upserts one key and leaves the other keys alone", async () => {
    await putRaw(pg, "photo_layout", "grid");
    await asAdmin((db) => saveSetting(db, "site_name", "First"));
    await asAdmin((db) => saveSetting(db, "site_name", "Second"));
    expect(await rowCount()).toBe(2);
    const all = await asAdmin((db) => readAllSettings(db));
    expect(all.site_name).toEqual({ value: "Second", stored: true });
    expect(all.photo_layout).toEqual({ value: "grid", stored: true });
  });

  it("round-trips a structured value", async () => {
    const nav = [
      { label: "Home", href: "/" },
      { label: "Official", href: "https://beliftlab.com/artist/profile/Illit" },
    ];
    await asAdmin((db) => saveSetting(db, "nav", nav));
    const all = await asAdmin((db) => readAllSettings(db));
    expect(all.nav).toEqual({ value: nav, stored: true });
  });

  it("refuses an invalid value before writing anything", async () => {
    await expect(
      asAdmin((db) =>
        saveSetting(db, "footer", { text: "No disclaimer here" }),
      ),
    ).rejects.toThrow();
    await expect(
      asAdmin((db) =>
        saveSetting(db, "nav", [{ label: "x", href: "javascript:alert(1)" }]),
      ),
    ).rejects.toThrow();
    expect(await rowCount()).toBe(0);
  });
});

describe("site_settings row-level security", () => {
  it("an admin can write and read every key", async () => {
    await asAdmin((db) => saveSetting(db, "ai_enabled", true));
    const all = await asAdmin((db) => readAllSettings(db));
    expect(all.ai_enabled).toEqual({ value: true, stored: true });
  });

  it("an editor can read every key but cannot write one", async () => {
    await putRaw(pg, "ai_prompt", "x".repeat(40));
    await putRaw(pg, "site_name", "Before");

    const seen = await asEditor((db) => readAllSettings(db));
    expect(seen.ai_prompt).toEqual({ value: "x".repeat(40), stored: true });

    // Both a new key and an existing key are refused, and nothing changes.
    await expect(
      asEditor((db) => saveSetting(db, "photo_layout", "grid")),
    ).rejects.toThrow();
    await expect(
      asEditor((db) => saveSetting(db, "site_name", "After")),
    ).rejects.toThrow();
    const row = await pg.query<{ value: unknown }>(
      "select value from site_settings where key = 'site_name'",
    );
    expect(row.rows).toEqual([{ value: "Before" }]);
    expect(await rowCount()).toBe(2);
  });
});
