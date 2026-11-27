// What the admin Settings API returns. Types only, so client components can import it.
import type { SettingKey, SettingValue } from "./schema";

/**
 * One setting as the admin sees it. `stored` is true when a valid row is in effect;
 * false when the key has no row (or its row is invalid) and `value` is the built-in default.
 */
export type AdminSetting<K extends SettingKey = SettingKey> = {
  value: SettingValue<K>;
  stored: boolean;
};

export type AdminSettings = { [K in SettingKey]: AdminSetting<K> };

/** GET /api/admin/settings */
export type AdminSettingsResponse = { settings: AdminSettings };

/** PUT /api/admin/settings: the value as saved (trimmed by the schema). */
export type SaveSettingResponse<K extends SettingKey = SettingKey> = {
  key: K;
  value: SettingValue<K>;
  stored: true;
};

/** One validation problem, the shape of a zod issue. `path` is relative to the value (`[2, "href"]`). */
export type SettingIssue = {
  path: PropertyKey[];
  message: string;
  code?: string;
  origin?: string;
  minimum?: number | bigint;
  maximum?: number | bigint;
};
