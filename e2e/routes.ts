// The routes the guest sweeps visit. Each one renders with no database (its empty state).

/** Public pages a guest can open. `/game` and `/city` are restyled by another session; they are swept too. */
export const PUBLIC_ROUTES = [
  "/",
  "/members",
  "/music",
  "/photo",
  "/blog",
  "/schedule",
  "/about",
  "/game",
  "/city",
  "/fan",
  "/auth/sign-in",
  "/auth/sign-up",
] as const;

/** The /kit-* previews: sample data, dev server only (a production build answers 404). */
export const KIT_ROUTES = [
  "/kit",
  "/kit-home",
  "/kit-members",
  "/kit-members/yunah",
  "/kit-music",
  "/kit-photo",
  "/kit-blog",
  "/kit-schedule",
  "/kit-about",
  "/kit-game",
  "/kit-city",
  "/kit-fan",
  "/kit-fan-binder",
  "/kit-fan-capsule",
  "/kit-fan-live",
  "/kit-fan-notice",
  "/kit-fan-room",
  "/kit-fan-wrapped",
  "/kit-admin",
  "/kit-admin/blog",
  "/kit-admin/city",
  "/kit-admin/dashboard",
  "/kit-admin/fan",
  "/kit-admin/game",
  "/kit-admin/hero",
  "/kit-admin/media",
  "/kit-admin/members",
  "/kit-admin/photos",
  "/kit-admin/releases",
  "/kit-admin/schedule",
  "/kit-admin/settings-pages",
  "/kit-admin/settings",
] as const;

export const THEMES = ["light", "dark"] as const;
export type Theme = (typeof THEMES)[number];
