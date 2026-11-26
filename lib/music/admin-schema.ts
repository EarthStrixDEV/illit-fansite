// Input rules for the admin Releases API. Used by the route handlers (the trust boundary).
import { z } from "zod";
import { COLOR_RE, MEMBER_STATUSES, SLUG_RE } from "@/lib/members/admin-view";
import { parseDuration } from "./duration";
import { parseSpotifyUrl, parseYouTubeUrl } from "./embed";
import { ALBUM_TYPES } from "./types";

const required = (what: string, max: number) =>
  z
    .string({ error: `${what} is required` })
    .trim()
    .min(1, `${what} is required`)
    .max(max, `${what} is too long`);

/** Optional text: blank becomes null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Too long")
    .transform((v) => (v === "" ? null : v))
    .nullable();

/** A link that must be embeddable (checked by `valid`), or blank (saved as null). */
const embedUrl = (valid: (v: string) => boolean, message: string) =>
  z
    .string()
    .trim()
    .max(2000, "Too long")
    .refine((v) => v === "" || valid(v), message)
    .transform((v) => (v === "" ? null : v))
    .nullable();

const spotifyUrl = embedUrl(
  (v) => parseSpotifyUrl(v) !== null,
  "Use an open.spotify.com album or track link",
);
const youtubeUrl = embedUrl(
  (v) => parseYouTubeUrl(v) !== null,
  "Use a youtube.com or youtu.be video link",
);

/** "m:ss" text (blank = unknown) in, seconds or null out. */
const duration = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const seconds = parseDuration(v);
    if (seconds === undefined) {
      ctx.addIssue({ code: "custom", message: "Use m:ss, like 3:05" });
      return z.NEVER;
    }
    return seconds;
  });

/** A track: `duration` ("m:ss" text) comes in, `durationSec` (seconds or null) comes out. */
export const trackInputSchema = z
  .object({
    /** Present for a track that already exists; absent for a new one. */
    id: z.uuid().optional(),
    title: required("Track title", 200),
    duration: duration.prefault(""),
    isTitleTrack: z.boolean().default(false),
    spotifyUrl: spotifyUrl.default(null),
    youtubeUrl: youtubeUrl.default(null),
    memberIds: z
      .array(z.uuid())
      .max(20, "Too many members")
      .refine((a) => new Set(a).size === a.length, "Members must be unique")
      .default([]),
  })
  .transform(({ duration: seconds, ...track }) => ({
    ...track,
    durationSec: seconds,
  }));
export type TrackInput = z.infer<typeof trackInputSchema>;

const tracksSchema = z
  .array(trackInputSchema)
  .max(60, "Too many tracks")
  .refine(
    (a) => a.filter((t) => t.isTitleTrack).length <= 1,
    "Only one track can be the lead single",
  )
  .refine((a) => {
    const ids = a.flatMap((t) => t.id ?? []);
    return new Set(ids).size === ids.length;
  }, "A track appears twice");

const albumFields = {
  slug: z
    .string({ error: "Slug is required" })
    .trim()
    .min(1, "Slug is required")
    .max(80, "Slug is too long")
    .regex(SLUG_RE, "Use lowercase letters, numbers and single hyphens"),
  title: required("Title", 200),
  albumType: z.enum(ALBUM_TYPES),
  releaseDate: z.iso.date("Use a valid date (YYYY-MM-DD)").nullable(),
  coverId: z.uuid().nullable(),
  description: optionalText(4000),
  spotifyUrl,
  themeFrom: z.string().regex(COLOR_RE, "Use a color like #FFB3D1").nullable(),
  themeTo: z.string().regex(COLOR_RE, "Use a color like #FFB3D1").nullable(),
  tracklistComplete: z.boolean(),
  status: z.enum(MEMBER_STATUSES),
};

/** POST body. Only slug, title and albumType are required; the rest default to empty / draft. */
export const createAlbumSchema = z.object({
  ...albumFields,
  releaseDate: albumFields.releaseDate.default(null),
  coverId: albumFields.coverId.default(null),
  description: albumFields.description.default(null),
  spotifyUrl: albumFields.spotifyUrl.default(null),
  themeFrom: albumFields.themeFrom.default(null),
  themeTo: albumFields.themeTo.default(null),
  tracklistComplete: albumFields.tracklistComplete.default(false),
  status: albumFields.status.default("draft"),
  tracks: tracksSchema.default([]),
});
export type CreateAlbum = z.infer<typeof createAlbumSchema>;

/** PATCH body: any subset of the fields; `tracks`, when present, replaces the whole tracklist in order. */
export const patchAlbumSchema = z
  .object({ ...albumFields, tracks: tracksSchema })
  .partial()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    error: "Nothing to update",
  });
export type PatchAlbum = z.infer<typeof patchAlbumSchema>;

/** What the editor sends for a track (before the server turns "m:ss" into seconds). */
export type TrackBody = z.input<typeof trackInputSchema>;
export type AlbumBody = z.input<typeof createAlbumSchema>;

export const idSchema = z.uuid();
