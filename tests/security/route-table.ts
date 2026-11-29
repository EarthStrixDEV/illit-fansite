// The access table for every app/api/**/route.ts. tests/security/routes.test.ts walks the route files and fails when
// a route is missing here, when a listed route no longer exists, or when a handler lacks the guard its level needs.
// A new route must be added here with a level someone chose on purpose; "guest" lists the methods so a new method
// on a public route cannot slip in unseen.
//
//   editor  checkRole("editor") in every handler: 401 signed out, 403 for a fan or banned account
//   admin   checkRole("admin") in every handler: 401 signed out, 403 for an editor, fan or banned account
//   cron    requireCronSecret(request): 401 without `Authorization: Bearer ${CRON_SECRET}`, 500 when CRON_SECRET is unset
//   fan     signed-in (and for most, non-banned) fan: 401 signed out. Writes go through withUser(), so RLS applies too
//   guest   anyone may call it: it reads published content, or checks something stateless (documented per entry)

export type Access = "editor" | "admin" | "cron" | "fan" | "guest";

export type RouteRule = {
  access: Access;
  /** Only for guest routes: the exact methods that are allowed to be open. */
  methods?: string[];
  /** Why this level, in one line. */
  note?: string;
};

const editor = (note?: string): RouteRule => ({ access: "editor", note });
const admin = (note?: string): RouteRule => ({ access: "admin", note });
const fan = (note?: string): RouteRule => ({ access: "fan", note });
const cron = (): RouteRule => ({ access: "cron" });
const guest = (methods: string[], note: string): RouteRule => ({
  access: "guest",
  methods,
  note,
});

/** Keys are the path under app/api, without /route.ts. */
export const ROUTES: Record<string, RouteRule> = {
  // ---- admin CMS: editors and admins
  "admin/blog/jobs": editor(),
  "admin/blog/jobs/[id]/remove-paragraph": editor(),
  "admin/blog/jobs/[id]/review": editor(),
  "admin/blog/posts": editor(),
  "admin/blog/posts/[id]": editor(),
  "admin/city/spots": editor(),
  "admin/city/spots/[id]": editor(),
  "admin/events": editor(),
  "admin/events/[id]": editor(),
  "admin/fan/countdowns": editor(),
  "admin/fan/countdowns/[id]": editor(),
  "admin/fan/countdowns/[id]/room": editor(),
  "admin/fan/messages": editor(),
  "admin/fan/messages/[id]": editor(),
  "admin/fan/photocards": editor(),
  "admin/fan/photocards/[id]": editor(),
  "admin/fan/photocards/set": editor(),
  "admin/fan/room-items": editor(),
  "admin/fan/room-items/[id]": editor(),
  "admin/fan/rooms": editor(),
  "admin/game/items": editor(),
  "admin/game/items/[id]": editor(),
  "admin/game/items/reorder": editor(),
  "admin/hero-slides": editor(),
  "admin/hero-slides/[id]": editor(),
  "admin/hero-slides/reorder": editor(),
  "admin/media": editor(),
  "admin/media/[id]": editor(),
  "admin/media/[id]/file": editor(),
  "admin/members": editor(),
  "admin/members/[id]": editor(),
  "admin/members/reorder": editor(),
  "admin/pages": editor(),
  "admin/pages/[id]": editor(),
  "admin/photos": editor(),
  "admin/photos/[id]": editor(),
  "admin/releases": editor(),
  "admin/releases/[id]": editor(),
  revalidate: editor("POST: purge cached pages"),
  // ---- admin only
  "admin/settings": admin(
    "site settings, incl. the fandom colour and the game season",
  ),
  "admin/users": admin("role changes"),
  "admin/users/[id]": admin("role changes, bans"),

  // ---- crons: Vercel sends the bearer secret
  "cron/ai-blog": cron(),
  "cron/build-wrapped": cron(),
  "cron/match-trades": cron(),
  "cron/unlock-capsules": cron(),

  // ---- fan club and game: signed in
  "fan/binder/cards": fan(),
  "fan/capsule": fan(),
  "fan/ics": fan("a fan's own notice reading"),
  "fan/live/[id]/attend": fan(),
  "fan/live/[id]/cheer": fan(),
  "fan/live/[id]/messages": fan(),
  "fan/notice": fan("upload; per-day SQL cap plus burst limit"),
  "fan/notice/[id]/read": fan(),
  "fan/notice/[id]/reminders": fan(),
  "fan/notice/[id]/schedule": fan(),
  "fan/profile": fan(),
  "fan/room": fan(),
  "fan/trades": fan(),
  "fan/trades/[id]": fan(),
  "fan/wrapped/[year]/image/[n]": fan("the caller's own snapshot only"),
  "game/score": fan(
    "score insert uses the owner client after the user and the signed round are verified",
  ),

  // ---- open to guests
  "auth/[...path]": guest(
    ["GET", "POST", "PUT", "DELETE", "PATCH"],
    "Neon Auth handler; credential POSTs are rate limited per IP",
  ),
  blog: guest(["GET"], "published posts, cursor paging"),
  photos: guest(["GET"], "published photos"),
  "game/answer": guest(
    ["POST"],
    "checks one answer against a signed round; stores nothing",
  ),
  "game/leaderboard": guest(
    ["GET"],
    "public season board; adds the caller's rank when signed in",
  ),
  "game/round": guest(
    ["GET"],
    "starts a round; guests may play, only signed-in players can save a score; rate limited",
  ),
  "fan/live/[id]/feed": guest(["GET"], "public chat feed of an open room"),
  "fan/live/[id]/heartbeat": guest(
    ["POST"],
    "presence for guests (anon id) and fans; in-memory limiter",
  ),
};
