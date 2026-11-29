// What each `site_settings` row may hold. The admin settings screen validates writes with these schemas,
// and public pages read through `parseSetting`, which falls back to the default instead of failing the page.
import { z } from "zod";
import { DEFAULT_FOOTER_TEXT, DEFAULT_NAV } from "@/lib/site";
import { PHOTO_LAYOUTS } from "@/lib/photos/types";

const httpUrl = z
  .string()
  .trim()
  .pipe(z.url({ protocol: /^https?$/, error: "Must be an http(s) URL" }));

/** A link target is a path on this site or an http(s) URL. Never `javascript:` or protocol-relative `//host`. */
const linkTarget = z
  .string()
  .trim()
  .regex(
    /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/,
    "Use a path like /music or an http(s) URL",
  );

export const AI_TOPICS = [
  "anniversaries",
  "schedule",
  "discography",
  "fan_events",
] as const;
export type AiTopic = (typeof AI_TOPICS)[number];
export const AI_TOPIC_LABEL: Record<AiTopic, string> = {
  anniversaries: "Release anniversaries",
  schedule: "Upcoming schedule reminders",
  discography: "Discography deep-dives (from CMS data)",
  fan_events: "Fan event roundups",
};

export const SETTING_SCHEMAS = {
  site_name: z.string().trim().min(1, "Site name is required").max(80),
  nav: z
    .array(
      z.object({
        label: z.string().trim().min(1, "Label is required").max(24),
        href: linkTarget,
      }),
    )
    .min(1, "Keep at least one link")
    .max(12),
  // The unofficial notice is a content rule, not a style choice: every footer must carry it.
  footer: z.object({
    text: z
      .string()
      .trim()
      .min(1)
      .max(400)
      .refine(
        (t) => /unofficial/i.test(t) && /BELIFT LAB/i.test(t),
        "Must say the site is unofficial and name BELIFT LAB",
      ),
  }),
  social_links: z
    .array(z.object({ label: z.string().trim().min(1).max(40), url: httpUrl }))
    .max(12),
  fandom: z.object({
    name: z.string().trim().min(1).max(40),
    name_native: z.string().trim().max(40).optional(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB color"),
    debut_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  }),
  photo_layout: z.enum(PHOTO_LAYOUTS),
  ai_prompt: z.string().trim().min(20, "Write at least a sentence").max(4000),
  ai_enabled: z.boolean(),
  ai_topics: z.array(z.enum(AI_TOPICS)).max(AI_TOPICS.length),
  // The game's current season. A new value starts an empty leaderboard; old seasons stay in game_scores.
  game_season: z
    .string()
    .trim()
    .min(1, "Season is required")
    .max(16)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9 _-]*$/,
      "Use letters, numbers, spaces, - or _",
    ),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;
export type SettingValue<K extends SettingKey> = z.infer<
  (typeof SETTING_SCHEMAS)[K]
>;
export const SETTING_KEYS = Object.keys(SETTING_SCHEMAS) as SettingKey[];

/** Keys any visitor may read. Must match the `read_public` policy on site_settings (tests/settings checks it). */
export const PUBLIC_SETTING_KEYS = [
  "site_name",
  "social_links",
  "nav",
  "footer",
  "fandom",
  "photo_layout",
] as const satisfies readonly SettingKey[];

export const SETTING_DEFAULTS: { [K in SettingKey]: SettingValue<K> } = {
  site_name: "ILLIT Fan Site",
  nav: DEFAULT_NAV,
  footer: { text: DEFAULT_FOOTER_TEXT },
  social_links: [
    {
      label: "BELIFT LAB (official)",
      url: "https://beliftlab.com/artist/profile/Illit",
    },
  ],
  fandom: {
    name: "GLLIT",
    name_native: "글릿",
    color: "#FF8CC0",
    debut_date: "2024-03-25",
  },
  photo_layout: "mosaic",
  ai_prompt:
    "You write a short daily draft for the unofficial ILLIT fan blog. Use only the facts in the context you are given. Never invent member quotes or facts.",
  ai_enabled: false,
  ai_topics: [...AI_TOPICS],
  game_season: "S1",
};

/** The stored value when it is valid, else the default. A bad row never breaks a public page. */
export function parseSetting<K extends SettingKey>(
  key: K,
  raw: unknown,
): SettingValue<K> {
  const parsed = SETTING_SCHEMAS[key].safeParse(raw);
  return (
    parsed.success ? parsed.data : SETTING_DEFAULTS[key]
  ) as SettingValue<K>;
}
