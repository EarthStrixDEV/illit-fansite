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
