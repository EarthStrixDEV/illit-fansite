// Imports data/content/discography.json: the real releases and tracklists, sourced (see docs/content-sources-discography.md).
// Albums are upserted by slug and tracks by (album, track_no), so a rerun changes nothing. New albums are drafts with the
// site's neutral era colors; existing albums keep their status, era colors and cover, so editor work is never overwritten.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { albums, members, trackMembers, tracks } from "../../lib/db/schema";
import { parseSpotifyUrl, parseYouTubeUrl } from "../../lib/music/embed";
import { ALBUM_TYPES } from "../../lib/music/types";
import {
  readContent,
  sourceUrl,
  type ContentDb,
  type ImportResult,
} from "./shared";

/** Same neutral pair the public pages fall back to (lib/music/public-view.ts). */
const DEFAULT_THEME_FROM = "#FFB3D1";
const DEFAULT_THEME_TO = "#B8C8FF";

const optionalUrl = (
  valid: (v: string) => boolean,
  message: string,
): z.ZodType<string | null> =>
  z.string().trim().max(2000).refine(valid, message).nullable() as z.ZodType<
    string | null
  >;

const trackSchema = z.object({
  trackNo: z.number().int().min(1),
  title: z.string().trim().min(1).max(200),
  durationSec: z.number().int().min(1).max(3600).nullable(),
  isTitleTrack: z.boolean(),
  spotifyUrl: optionalUrl(
    (v) => parseSpotifyUrl(v)?.kind === "track",
    "Use an open.spotify.com track link",
  ),
  youtubeUrl: optionalUrl(
    (v) => parseYouTubeUrl(v) !== null,
    "Use a youtube.com video link",
  ),
  memberSlugs: z.array(z.string().trim().min(1)).optional(),
});

const releaseSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use a kebab-case slug"),
    title: z.string().trim().min(1).max(200),
    albumType: z.enum(ALBUM_TYPES),
    releaseDate: z.iso.date("Use a valid date (YYYY-MM-DD)"),
    description: z.string().trim().max(300),
    spotifyUrl: optionalUrl(
      (v) => parseSpotifyUrl(v)?.kind === "album",
      "Use an open.spotify.com album link",
    ),
    sources: z.array(sourceUrl).min(1, "Every release needs a source URL"),
    tracklistComplete: z.boolean(),
    tracks: z.array(trackSchema),
  })
  .superRefine((r, ctx) => {
    const nos = r.tracks.map((t) => t.trackNo);
    if (new Set(nos).size !== nos.length)
      ctx.addIssue({
        code: "custom",
        path: ["tracks"],
        message: "Track numbers must be unique within a release",
      });
    if (r.tracks.filter((t) => t.isTitleTrack).length > 1)
      ctx.addIssue({
        code: "custom",
        path: ["tracks"],
        message: "Only one track can be the title track",
      });
    if (r.tracklistComplete && r.tracks.length === 0)
      ctx.addIssue({
        code: "custom",
        path: ["tracklistComplete"],
        message: "A complete tracklist needs tracks",
      });
  });

export const discographySchema = z
  .array(releaseSchema)
  .superRefine((all, ctx) => {
    const slugs = all.map((r) => r.slug);
    if (new Set(slugs).size !== slugs.length)
      ctx.addIssue({ code: "custom", message: "Release slugs must be unique" });
  });
export type DiscographyContent = z.infer<typeof discographySchema>;

/** Validates the file, then upserts every release and its tracks in one transaction. A missing file imports nothing. */
export async function importDiscography(
  db: ContentDb,
  dir?: string,
): Promise<ImportResult> {
  const content = await readContent("discography", discographySchema, dir);
  if (!content) return { created: 0, updated: 0 };
  return importDiscographyRows(db, content);
}

export async function importDiscographyRows(
  db: ContentDb,
  content: DiscographyContent,
): Promise<ImportResult> {
  const result: ImportResult = { created: 0, updated: 0 };

  await db.transaction(async (tx) => {
    const memberRows = await tx
      .select({ id: members.id, slug: members.slug })
      .from(members);
    const memberId = new Map(memberRows.map((m) => [m.slug, m.id]));

    for (const r of content) {
      const fields = {
        title: r.title,
        albumType: r.albumType,
        releaseDate: r.releaseDate,
        description: r.description || null,
        spotifyUrl: r.spotifyUrl,
        tracklistComplete: r.tracklistComplete,
      };

      const [existing] = await tx
        .select()
        .from(albums)
        .where(eq(albums.slug, r.slug));
      let albumId: string;
      if (!existing) {
        const [created] = await tx
          .insert(albums)
          .values({
            slug: r.slug,
            ...fields,
            themeFrom: DEFAULT_THEME_FROM,
            themeTo: DEFAULT_THEME_TO,
            status: "draft",
          })
          .returning({ id: albums.id });
        albumId = created.id;
        result.created++;
      } else {
        albumId = existing.id;
        const changed = (Object.keys(fields) as (keyof typeof fields)[]).some(
          (k) => existing[k] !== fields[k],
        );
        if (changed) {
          await tx.update(albums).set(fields).where(eq(albums.id, albumId));
          result.updated++;
        }
      }

      const existingTracks = await tx
        .select()
        .from(tracks)
        .where(eq(tracks.albumId, albumId));
      const byNo = new Map(existingTracks.map((t) => [t.trackNo, t]));

      for (const t of r.tracks) {
        const tf = {
          title: t.title,
          durationSec: t.durationSec,
          isTitleTrack: t.isTitleTrack,
          spotifyUrl: t.spotifyUrl,
          youtubeUrl: t.youtubeUrl,
        };
        const row = byNo.get(t.trackNo);
        let trackId: string;
        if (!row) {
          const [created] = await tx
            .insert(tracks)
            .values({ albumId, trackNo: t.trackNo, ...tf })
            .returning({ id: tracks.id });
          trackId = created.id;
          result.created++;
        } else {
          trackId = row.id;
          const changed = (Object.keys(tf) as (keyof typeof tf)[]).some(
            (k) => row[k] !== tf[k],
          );
          if (changed) {
            await tx.update(tracks).set(tf).where(eq(tracks.id, trackId));
            result.updated++;
          }
        }

        if (t.memberSlugs) {
          const ids = t.memberSlugs.map((s) => {
            const id = memberId.get(s);
            if (!id)
              throw new Error(
                `Unknown member "${s}" on track "${t.title}" of ${r.slug}`,
              );
            return id;
          });
          const have = await tx
            .select({ memberId: trackMembers.memberId })
            .from(trackMembers)
            .where(eq(trackMembers.trackId, trackId));
          const haveIds = have.map((h) => h.memberId);
          const same =
            haveIds.length === ids.length &&
            ids.every((id) => haveIds.includes(id));
          if (!same) {
            await tx
              .delete(trackMembers)
              .where(eq(trackMembers.trackId, trackId));
            if (ids.length)
              await tx
                .insert(trackMembers)
                .values(ids.map((id) => ({ trackId, memberId: id })));
            result.updated++;
          }
        }
      }
    }
  });

  return result;
}
