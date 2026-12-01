/** What can sit in draft, and where an editor goes to publish it. Photos are added from the media library. */
export const DRAFT_ENTITIES = [
  { key: "members", label: "Members", href: "/admin/members" },
  { key: "albums", label: "Releases", href: "/admin/releases" },
  { key: "posts", label: "Blog posts", href: "/admin/blog" },
  { key: "events", label: "Events", href: "/admin/schedule" },
  { key: "photos", label: "Photos", href: "/admin/media" },
  { key: "heroSlides", label: "Hero slides", href: "/admin/settings" },
  { key: "pages", label: "Pages", href: "/admin/settings" },
] as const;

export type DraftKey = (typeof DRAFT_ENTITIES)[number]["key"];
export type DraftCounts = Record<DraftKey, number>;

export type AiWaiting = {
  /** AI jobs whose draft waits for a human decision. */
  waiting: number;
  /** The newest job of any state, so a failed run is visible without opening the queue. */
  last: { runDate: string; state: string; error: string | null } | null;
};

export type UpcomingEvent = {
  id: string;
  title: string;
  eventType: string;
  startsAt: string;
  timezone: string;
  /** Only the day is known: `startsAt` is a placeholder, so show the date in `timezone` and no time. */
  timeUnknown: boolean;
  city: string | null;
  status: string;
  isCancelled: boolean;
};

export type ActivityItem = {
  id: number;
  action: string;
  entity: string;
  /** Title, name or key of the row the change touched, when the log has one. */
  label: string | null;
  actor: string | null;
  at: string;
};

export type Dashboard = {
  drafts: DraftCounts;
  ai: AiWaiting;
  events: UpcomingEvent[];
  activity: ActivityItem[];
};

export const EMPTY_DASHBOARD: Dashboard = {
  drafts: {
    members: 0,
    albums: 0,
    posts: 0,
    events: 0,
    photos: 0,
    heroSlides: 0,
    pages: 0,
  },
  ai: { waiting: 0, last: null },
  events: [],
  activity: [],
};

/** How far ahead "upcoming events" looks, in days. */
export const EVENT_WINDOW_DAYS = 7;
export const ACTIVITY_LIMIT = 10;
