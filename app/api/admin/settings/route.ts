import { z } from "zod";
import { checkRole } from "@/lib/auth";
import { revalidate, TAG } from "@/lib/cache";
import { withUser } from "@/lib/db/client";
import { invalidBody } from "@/lib/members/admin-errors";
import { readAllSettings, saveSetting } from "@/lib/settings/admin-queries";
import type {
  AdminSettingsResponse,
  SaveSettingResponse,
} from "@/lib/settings/admin-view";
import { SETTING_KEYS, type SettingKey } from "@/lib/settings/schema";

const putBody = z.object({
  key: z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]]),
  value: z.unknown(),
});

/**
 * GET /api/admin/settings -> { settings: { [key]: { value, stored } } } for every key.
 * `stored` is false when the key still shows its built-in default. Admins only (editors can read the
 * table through RLS, but not change it, so the screen is closed to them).
 */
export async function GET() {
  const check = await checkRole("admin");
  if (!check.ok) return check.response;

  const settings = await withUser(check.user.id, (db) => readAllSettings(db));
  return Response.json({ settings } satisfies AdminSettingsResponse);
}

/**
 * PUT /api/admin/settings (JSON: { key, value }) -> 200 { key, value, stored: true }, one key per request.
 * 400 with `error` and `issues` (zod issues, paths relative to `value`) when the key is unknown or the
 * value fails that key's schema.
 */
export async function PUT(request: Request) {
  const check = await checkRole("admin");
  if (!check.ok) return check.response;

  const body = putBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return invalidBody(body.error);
  const { key } = body.data;

  let value;
  try {
    value = await withUser(check.user.id, (db) =>
      saveSetting(db, key, body.data.value),
    );
  } catch (e) {
    // Thrown before any write: the value did not pass the key's schema.
    if (e instanceof z.ZodError) return invalidBody(e);
    throw e;
  }

  // Nav, footer, fandom and the photo layout feed every public page.
  revalidate([TAG.settings]);
  return Response.json({
    key,
    value,
    stored: true,
  } satisfies SaveSettingResponse);
}
