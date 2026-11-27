import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import {
  PUBLIC_SETTING_KEYS,
  SETTING_DEFAULTS,
  SETTING_KEYS,
  SETTING_SCHEMAS,
  parseSetting,
} from "@/lib/settings/schema";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

describe("setting schemas", () => {
  it("every default is valid for its own schema", () => {
    for (const key of SETTING_KEYS) {
      expect(
        SETTING_SCHEMAS[key].safeParse(SETTING_DEFAULTS[key]).success,
        key,
      ).toBe(true);
    }
  });

  it("falls back to the default for anything invalid, instead of throwing", () => {
    expect(parseSetting("photo_layout", "wall")).toBe("mosaic");
    expect(parseSetting("nav", [])).toEqual(SETTING_DEFAULTS.nav);
    expect(parseSetting("nav", "nope")).toEqual(SETTING_DEFAULTS.nav);
    expect(parseSetting("site_name", undefined)).toBe(
      SETTING_DEFAULTS.site_name,
    );
    expect(
      parseSetting("fandom", {
        name: "X",
        color: "red",
        debut_date: "2024-03-25",
      }),
    ).toEqual(SETTING_DEFAULTS.fandom);
  });

  it("accepts a valid stored value", () => {
    expect(parseSetting("photo_layout", "masonry")).toBe("masonry");
    expect(parseSetting("site_name", "My Site")).toBe("My Site");
  });

  describe("footer", () => {
    const footer = SETTING_SCHEMAS.footer;
    it("must say the site is unofficial and name BELIFT LAB", () => {
      expect(
        footer.safeParse({
          text: "Unofficial fan site, not affiliated with BELIFT LAB.",
        }).success,
      ).toBe(true);
      expect(footer.safeParse({ text: "Made by fans" }).success).toBe(false);
      expect(footer.safeParse({ text: "Unofficial fan site" }).success).toBe(
        false,
      );
      expect(footer.safeParse({ text: "  " }).success).toBe(false);
    });
  });

  describe("nav links", () => {
    const nav = SETTING_SCHEMAS.nav;
    it("takes site paths and http(s) URLs only", () => {
      const ok = (href: string) =>
        nav.safeParse([{ label: "L", href }]).success;
      expect(ok("/music")).toBe(true);
      expect(ok("https://example.com/x")).toBe(true);
      for (const bad of [
        "javascript:alert(1)",
        "//evil.example.com",
        "music",
        "ftp://x.test",
        "/a b",
        "",
      ])
        expect(ok(bad), bad).toBe(false);
    });

    it("needs at least one link and caps the list", () => {
      expect(nav.safeParse([]).success).toBe(false);
      expect(
        nav.safeParse(
          Array.from({ length: 13 }, (_, i) => ({ label: `L${i}`, href: "/" })),
        ).success,
      ).toBe(false);
    });
  });

  it("social links must be http(s) URLs", () => {
    const s = SETTING_SCHEMAS.social_links;
    expect(
      s.safeParse([{ label: "X", url: "https://x.com/illit" }]).success,
    ).toBe(true);
    expect(
      s.safeParse([{ label: "X", url: "javascript:alert(1)" }]).success,
    ).toBe(false);
    expect(s.safeParse([{ label: "X", url: "x.com" }]).success).toBe(false);
  });
});

describe("settings and the database", () => {
  let pg: PGlite;
  beforeAll(async () => {
    pg = await createMigratedDb();
  });
  afterAll(async () => {
    await pg.close();
  });

  it("the public keys are exactly the keys the read_public policy allows", async () => {
    const { rows } = await pg.query<{ qual: string }>(
      `select qual from pg_policies where tablename = 'site_settings' and policyname = 'read_public'`,
    );
    const allowed = [...rows[0].qual.matchAll(/'([a-z_]+)'::text/g)]
      .map((m) => m[1])
      .sort();
    expect(allowed).toEqual([...PUBLIC_SETTING_KEYS].sort());
  });

  it("every value the seed writes passes its schema", async () => {
    await seed(drizzle(pg, { schema }));
    const { rows } = await pg.query<{ key: string; value: unknown }>(
      `select key, value from site_settings`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const result = SETTING_SCHEMAS[
        row.key as keyof typeof SETTING_SCHEMAS
      ].safeParse(row.value);
      expect(result.success, `${row.key}: ${JSON.stringify(row.value)}`).toBe(
        true,
      );
    }
  });
});
