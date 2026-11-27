// Admin Settings queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies: only admins can write site_settings) and on PGlite in tests.
import { sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { siteSettings } from "../db/schema";
import type * as schema from "../db/schema";
import type { AdminSettings } from "./admin-view";
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  SETTING_SCHEMAS,
  type SettingKey,
  type SettingValue,
} from "./schema";

export type SettingsDb = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Every setting, parsed. A key with no row, or a row that no longer passes its schema, shows its
 * default with `stored: false`, so the form always has something valid to edit.
 */
export async function readAllSettings(db: SettingsDb): Promise<AdminSettings> {
  const rows = await db
    .select({ key: siteSettings.key, value: siteSettings.value })
    .from(siteSettings);
  const raw = new Map(rows.map((r) => [r.key, r.value]));

  const out: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) {
    const parsed = SETTING_SCHEMAS[key].safeParse(raw.get(key));
    out[key] = parsed.success
      ? { value: parsed.data, stored: true }
      : { value: SETTING_DEFAULTS[key], stored: false };
  }
  return out as AdminSettings;
}

/**
 * Validates `value` with the key's schema and upserts that one row. Returns the parsed value (what was
 * stored). Throws a ZodError when the value is invalid, before anything is written.
 */
export async function saveSetting<K extends SettingKey>(
  db: SettingsDb,
  key: K,
  value: unknown,
): Promise<SettingValue<K>> {
  const parsed = SETTING_SCHEMAS[key].parse(value) as SettingValue<K>;
  await db
    .insert(siteSettings)
    .values({ key, value: parsed })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { value: parsed, updatedAt: sql`now()` },
    });
  return parsed;
}
