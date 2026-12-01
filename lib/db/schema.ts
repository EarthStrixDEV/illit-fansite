// Mirrors drizzle/*.sql, which is the source of truth for the DB (RLS, grants and triggers live there).
// tests/db/schema-drift.test.ts fails when a table or column here differs from the migrated DB.
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

export const contentStatus = pgEnum("content_status", [
  "draft",
  "published",
  "archived",
]);
export const userRole = pgEnum("user_role", ["admin", "editor", "fan"]);

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const status = () => contentStatus("status").notNull().default("draft");

export const profiles = pgTable("profiles", {
  id: text("id").primaryKey(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  role: userRole("role").notNull().default("fan"),
  isBanned: boolean("is_banned").notNull().default(false),
  createdAt: createdAt(),
});

export const media = pgTable("media", {
  id: uuid("id").primaryKey().defaultRandom(),
  path: text("path").notNull().unique(),
  url: text("url").notNull(),
  mimeType: text("mime_type").notNull(),
  width: integer("width"),
  height: integer("height"),
  alt: text("alt"),
  credit: text("credit").notNull(),
  kind: text("kind").notNull().default("photos"),
  license: text("license").notNull().default("todo"),
  sourceUrl: text("source_url"),
  uploadedBy: text("uploaded_by").references(() => profiles.id),
  createdAt: createdAt(),
});

export const members = pgTable("members", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  stageName: text("stage_name").notNull(),
  nameNative: text("name_native"),
  realName: text("real_name"),
  birthDate: date("birth_date"),
  nationality: text("nationality"),
  position: text("position").array(),
  colorHex: text("color_hex").notNull(),
  bio: text("bio"),
  avatarId: uuid("avatar_id").references(() => media.id),
  coverId: uuid("cover_id").references(() => media.id),
  sortOrder: integer("sort_order").notNull().default(0),
  status: status(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by").references(() => profiles.id),
});

export const memberFacts = pgTable("member_facts", {
  id: uuid("id").primaryKey().defaultRandom(),
  memberId: uuid("member_id")
    .notNull()
    .references(() => members.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  value: text("value").notNull(),
  sourceUrl: text("source_url"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const albums = pgTable("albums", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  albumType: text("album_type").notNull(),
  releaseDate: date("release_date"),
  coverId: uuid("cover_id").references(() => media.id),
  description: text("description"),
  spotifyUrl: text("spotify_url"),
  themeFrom: text("theme_from"),
  themeTo: text("theme_to"),
  tracklistComplete: boolean("tracklist_complete").notNull().default(false),
  status: status(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by").references(() => profiles.id),
});

export const tracks = pgTable(
  "tracks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    trackNo: integer("track_no").notNull(),
    title: text("title").notNull(),
    durationSec: integer("duration_sec"),
    isTitleTrack: boolean("is_title_track").notNull().default(false),
    spotifyUrl: text("spotify_url"),
    youtubeUrl: text("youtube_url"),
  },
  (t) => [unique().on(t.albumId, t.trackNo)],
);

export const trackMembers = pgTable(
  "track_members",
  {
    trackId: uuid("track_id").references(() => tracks.id, {
      onDelete: "cascade",
    }),
    memberId: uuid("member_id").references(() => members.id, {
      onDelete: "cascade",
    }),
  },
  (t) => [primaryKey({ columns: [t.trackId, t.memberId] })],
);

export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  mediaId: uuid("media_id")
    .notNull()
    .references(() => media.id, { onDelete: "cascade" }),
  memberIds: uuid("member_ids")
    .array()
    .notNull()
    .default(sql`'{}'`),
  albumId: uuid("album_id").references(() => albums.id, {
    onDelete: "set null",
  }),
  caption: text("caption"),
  kind: text("kind"),
  takenOn: date("taken_on"),
  sortOrder: integer("sort_order").notNull().default(0),
  status: status(),
  createdAt: createdAt(),
});

export const posts = pgTable("posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  excerpt: text("excerpt"),
  bodyMd: text("body_md").notNull().default(""),
  coverId: uuid("cover_id").references(() => media.id),
  memberId: uuid("member_id").references(() => members.id),
  source: text("source").notNull().default("human"),
  status: status(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  readMinutes: integer("read_minutes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by").references(() => profiles.id),
});

export const tags = pgTable("tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
});

export const postTags = pgTable(
  "post_tags",
  {
    postId: uuid("post_id").references(() => posts.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id").references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.tagId] })],
);

export const aiJobs = pgTable("ai_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  runDate: date("run_date").notNull().unique(),
  topic: text("topic"),
  prompt: text("prompt").notNull(),
  model: text("model").notNull(),
  postId: uuid("post_id").references(() => posts.id, { onDelete: "set null" }),
  state: text("state").notNull().default("pending"),
  error: text("error"),
  context: jsonb("context"),
  output: jsonb("output"),
  createdAt: createdAt(),
});

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  eventType: text("event_type").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  timezone: text("timezone").notNull().default("Asia/Seoul"),
  // True when only the day is known: starts_at then holds a placeholder (18:00 local) that pages must not show.
  timeUnknown: boolean("time_unknown").notNull().default(false),
  venue: text("venue"),
  city: text("city"),
  country: text("country"),
  ticketUrl: text("ticket_url"),
  sourceUrl: text("source_url"),
  posterId: uuid("poster_id").references(() => media.id),
  isCancelled: boolean("is_cancelled").notNull().default(false),
  status: status(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by").references(() => profiles.id),
});

export const eventShows = pgTable(
  "event_shows",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  },
  (t) => [unique().on(t.eventId, t.startsAt)],
);

export const gameItems = pgTable("game_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  payload: jsonb("payload").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const gameScores = pgTable(
  "game_scores",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    season: text("season").notNull().default("S1"),
    score: integer("score").notNull(),
    roundId: uuid("round_id").unique(),
    playedAt: timestamp("played_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index().on(t.season, t.score.desc())],
);

export const citySpots = pgTable("city_spots", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  posX: real("pos_x").notNull(),
  posY: real("pos_y").notNull(),
  posZ: real("pos_z").notNull(),
  modelId: uuid("model_id").references(() => media.id),
  scale: real("scale").notNull().default(1),
  colorHex: text("color_hex"),
  linkType: text("link_type"),
  linkId: uuid("link_id"),
  linkUrl: text("link_url"),
  status: status(),
});

export const heroSlides = pgTable("hero_slides", {
  id: uuid("id").primaryKey().defaultRandom(),
  imageId: uuid("image_id")
    .notNull()
    .references(() => media.id),
  headline: text("headline"),
  subline: text("subline"),
  ctaLabel: text("cta_label"),
  ctaUrl: text("cta_url"),
  showFrom: timestamp("show_from", { withTimezone: true }),
  showUntil: timestamp("show_until", { withTimezone: true }),
  sortOrder: integer("sort_order").notNull().default(0),
  status: status(),
});

export const pages = pgTable("pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  bodyMd: text("body_md").notNull().default(""),
  status: status(),
  updatedAt: updatedAt(),
  updatedBy: text("updated_by").references(() => profiles.id),
});

export const siteSettings = pgTable("site_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: updatedAt(),
});

export const activityLog = pgTable("activity_log", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  actorId: text("actor_id").references(() => profiles.id),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id").notNull(),
  diff: jsonb("diff"),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- Fan Club (drizzle/0002_fan.sql)

export const fanProfiles = pgTable("fan_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => profiles.id, { onDelete: "cascade" }),
  nickname: text("nickname").notNull(),
  biasMemberId: uuid("bias_member_id").references(() => members.id, {
    onDelete: "set null",
  }),
  themeMode: text("theme_mode").notNull().default("era"),
  eraAlbumId: uuid("era_album_id").references(() => albums.id, {
    onDelete: "set null",
  }),
  joinedFandomAt: date("joined_fandom_at")
    .notNull()
    .default(sql`current_date`),
  createdAt: createdAt(),
});

export const countdowns = pgTable("countdowns", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  kind: text("kind").notNull(),
  targetAt: timestamp("target_at", { withTimezone: true }).notNull(),
  albumId: uuid("album_id").references(() => albums.id),
  teasers: jsonb("teasers")
    .notNull()
    .default(sql`'[]'::jsonb`),
  status: status(),
  updatedAt: updatedAt(),
});

export const liveRooms = pgTable("live_rooms", {
  id: uuid("id").primaryKey().defaultRandom(),
  countdownId: uuid("countdown_id")
    .notNull()
    .unique()
    .references(() => countdowns.id, { onDelete: "cascade" }),
  opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
  closesAt: timestamp("closes_at", { withTimezone: true }).notNull(),
  slowModeSec: integer("slow_mode_sec").notNull().default(5),
  cheers: bigint("cheers", { mode: "number" }).notNull().default(0),
});

export const livePresence = pgTable("live_presence", {
  roomId: uuid("room_id")
    .notNull()
    .references(() => liveRooms.id, { onDelete: "cascade" }),
  userId: text("user_id").references(() => profiles.id, {
    onDelete: "cascade",
  }),
  anonId: text("anon_id"),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const liveMessages = pgTable("live_messages", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  roomId: uuid("room_id")
    .notNull()
    .references(() => liveRooms.id, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  isHidden: boolean("is_hidden").notNull().default(false),
  createdAt: createdAt(),
});

export const noticeJobs = pgTable("notice_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id")
    .notNull()
    .references(() => profiles.id, { onDelete: "cascade" }),
  imageId: uuid("image_id")
    .notNull()
    .references(() => media.id),
  state: text("state").notNull().default("queued"),
  model: text("model"),
  result: jsonb("result"),
  error: text("error"),
  createdAt: createdAt(),
});

export const eventReminders = pgTable(
  "event_reminders",
  {
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    jobId: uuid("job_id")
      .notNull()
      .references(() => noticeJobs.id, { onDelete: "cascade" }),
    itemIndex: integer("item_index").notNull(),
    remindAt: timestamp("remind_at", { withTimezone: true }).notNull(),
    kind: text("kind").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.jobId, t.itemIndex, t.kind] })],
);

export const photocards = pgTable(
  "photocards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    albumId: uuid("album_id")
      .notNull()
      .references(() => albums.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    version: text("version").notNull(),
    imageId: uuid("image_id").references(() => media.id),
    sortOrder: integer("sort_order").notNull().default(0),
    status: status(),
  },
  (t) => [unique().on(t.albumId, t.memberId, t.version)],
);

export const fanCards = pgTable(
  "fan_cards",
  {
    userId: text("user_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    photocardId: uuid("photocard_id").references(() => photocards.id, {
      onDelete: "cascade",
    }),
    state: text("state").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.photocardId] }),
    index().on(t.photocardId, t.state),
  ],
);

export const tradeRequests = pgTable(
  "trade_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fromUser: text("from_user")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    toUser: text("to_user")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    giveCardId: uuid("give_card_id")
      .notNull()
      .references(() => photocards.id),
    getCardId: uuid("get_card_id")
      .notNull()
      .references(() => photocards.id),
    state: text("state").notNull().default("pending"),
    trackingNo: text("tracking_no"),
    shippedBy: text("shipped_by").references(() => profiles.id),
    ratingFrom: smallint("rating_from"),
    ratingTo: smallint("rating_to"),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.fromUser), index().on(t.toUser)],
);

export const tradeMatchNotices = pgTable(
  "trade_match_notices",
  {
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    partnerId: text("partner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    giveCardId: uuid("give_card_id")
      .notNull()
      .references(() => photocards.id, { onDelete: "cascade" }),
    getCardId: uuid("get_card_id")
      .notNull()
      .references(() => photocards.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({
      columns: [t.userId, t.partnerId, t.giveCardId, t.getCardId],
    }),
  ],
);

export const capsuleLetters = pgTable(
  "capsule_letters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    toKind: text("to_kind").notNull(),
    paper: text("paper").notNull().default("sky"),
    body: text("body").notNull(),
    openAt: timestamp("open_at", { withTimezone: true }).notNull(),
    fanbookOptIn: boolean("fanbook_opt_in").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId), index().on(t.openAt)],
);

export const fanActivity = pgTable(
  "fan_activity",
  {
    id: bigint("id", { mode: "number" })
      .primaryKey()
      .generatedAlwaysAsIdentity(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    refId: uuid("ref_id"),
    amount: integer("amount").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index().on(t.userId, t.createdAt)],
);

export const wrappedSnapshots = pgTable(
  "wrapped_snapshots",
  {
    userId: text("user_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    year: integer("year").notNull(),
    data: jsonb("data").notNull(),
    imageId: uuid("image_id").references(() => media.id),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.year] })],
);

export const roomItems = pgTable("room_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  unlockRule: jsonb("unlock_rule").notNull(),
  modelId: uuid("model_id").references(() => media.id),
  status: status(),
});

export const fanRoomItems = pgTable(
  "fan_room_items",
  {
    userId: text("user_id").references(() => profiles.id, {
      onDelete: "cascade",
    }),
    itemId: uuid("item_id").references(() => roomItems.id, {
      onDelete: "cascade",
    }),
    unlockedAt: timestamp("unlocked_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    placed: boolean("placed").notNull().default(false),
    placement: jsonb("placement"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

// Written only by app.rate_limit_hit() (SECURITY DEFINER, see drizzle/0003_rate_limits.sql). site_app has no grant on it.
export const rateLimits = pgTable(
  "rate_limits",
  {
    bucket: text("bucket").notNull(),
    key: text("key").notNull(),
    windowStart: timestamp("window_start", { withTimezone: true }).notNull(),
    hits: integer("hits").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.bucket, t.key] }),
    index("rate_limits_bucket_window_idx").on(t.bucket, t.windowStart),
  ],
);
