import { inArray } from "drizzle-orm";
import { TAG } from "@/lib/cache";
import { cachedRead } from "@/lib/db/public";
import { siteSettings } from "@/lib/db/schema";
import {
  PUBLIC_SETTING_KEYS,
  parseSetting,
  SETTING_DEFAULTS,
  type SettingValue,
} from "./schema";

export type PublicSettings = {
  [K in (typeof PUBLIC_SETTING_KEYS)[number]]: SettingValue<K>;
};

const defaults = (): PublicSettings => ({
  site_name: SETTING_DEFAULTS.site_name,
  social_links: SETTING_DEFAULTS.social_links,
  nav: SETTING_DEFAULTS.nav,
  footer: SETTING_DEFAULTS.footer,
  fandom: SETTING_DEFAULTS.fandom,
  photo_layout: SETTING_DEFAULTS.photo_layout,
});

/**
 * The settings every public page may use (nav, footer, social links, fandom, default photo layout).
 * Cached with tag `settings`; an invalid or missing row falls back to its default.
 */
export const getPublicSettings = cachedRead(
  "public-settings",
  [TAG.settings],
  async (db): Promise<PublicSettings> => {
    const rows = await db
      .select({ key: siteSettings.key, value: siteSettings.value })
      .from(siteSettings)
      .where(inArray(siteSettings.key, [...PUBLIC_SETTING_KEYS]));
    const stored = new Map(rows.map((r) => [r.key, r.value]));
    return {
      site_name: parseSetting("site_name", stored.get("site_name")),
      social_links: parseSetting("social_links", stored.get("social_links")),
      nav: parseSetting("nav", stored.get("nav")),
      footer: parseSetting("footer", stored.get("footer")),
      fandom: parseSetting("fandom", stored.get("fandom")),
      photo_layout: parseSetting("photo_layout", stored.get("photo_layout")),
    };
  },
  defaults(),
);
