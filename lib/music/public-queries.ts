// Public Music read. `readMusic` takes any Drizzle Postgres database, so tests run it on PGlite as `site_app`
// (RLS applies). On the site it runs through `cachedRead`, which is a tagged guest read.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
import { asc, eq, inArray } from "drizzle-orm";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { albums, media, tracks } from "../db/schema";
import { safeHttpUrl } from "../members/public-view";
import type { ReadDb } from "../members/public-queries";
import type { MusicAlbum, MusicImage, MusicTrack } from "./public-types";
import { sortAlbums, validHex } from "./public-view";
import { albumGroup, ALBUM_TYPES, type AlbumType } from "./types";

const isAlbumType = (value: string): value is AlbumType =>
  (ALBUM_TYPES as readonly string[]).includes(value);

/** Null when the media row is hidden by RLS (unlicensed or unused), which a left join returns as nulls. */
function toCover(
  cols: {
    url: string | null;
    alt: string | null;
    credit: string | null;
    width: number | null;
    height: number | null;
  },
  title: string,
): MusicImage | null {
  const url = safeHttpUrl(cols.url);
  if (!url || !cols.credit) return null;
  return {
    url,
    alt: cols.alt?.trim() || `Cover of ${title}`,
    credit: cols.credit,
    width: cols.width,
    height: cols.height,
  };
}

/** Published releases with their tracks, newest first (no date last). */
export async function readMusic(db: ReadDb): Promise<MusicAlbum[]> {
  const albumRows = await db
    .select({
      id: albums.id,
      slug: albums.slug,
      title: albums.title,
      albumType: albums.albumType,
      releaseDate: albums.releaseDate,
      spotifyUrl: albums.spotifyUrl,
      themeFrom: albums.themeFrom,
      themeTo: albums.themeTo,
      tracklistComplete: albums.tracklistComplete,
      coverUrl: media.url,
      coverAlt: media.alt,
      coverCredit: media.credit,
      coverWidth: media.width,
      coverHeight: media.height,
    })
    .from(albums)
    .leftJoin(media, eq(media.id, albums.coverId))
    .where(eq(albums.status, "published"))
    .orderBy(asc(albums.slug));

  const trackRows = albumRows.length
    ? await db
        .select({
          id: tracks.id,
          albumId: tracks.albumId,
          trackNo: tracks.trackNo,
          title: tracks.title,
          durationSec: tracks.durationSec,
          isTitleTrack: tracks.isTitleTrack,
          spotifyUrl: tracks.spotifyUrl,
          youtubeUrl: tracks.youtubeUrl,
        })
        .from(tracks)
        .where(
          inArray(
            tracks.albumId,
            albumRows.map((a) => a.id),
          ),
        )
        .orderBy(asc(tracks.trackNo))
    : [];

  const byAlbum = new Map<string, MusicTrack[]>();
  for (const { albumId, ...t } of trackRows) {
    const list = byAlbum.get(albumId) ?? [];
    list.push({
      ...t,
      spotifyUrl: safeHttpUrl(t.spotifyUrl),
      youtubeUrl: safeHttpUrl(t.youtubeUrl),
    });
    byAlbum.set(albumId, list);
  }

  return sortAlbums(
    albumRows.flatMap((row) => {
      if (!isAlbumType(row.albumType)) return [];
      const album: MusicAlbum = {
        slug: row.slug,
        title: row.title,
        albumType: row.albumType,
        group: albumGroup(row.albumType),
        releaseDate: row.releaseDate,
        year: row.releaseDate ? row.releaseDate.slice(0, 4) : null,
        cover: toCover(
          {
            url: row.coverUrl,
            alt: row.coverAlt,
            credit: row.coverCredit,
            width: row.coverWidth,
            height: row.coverHeight,
          },
          row.title,
        ),
        themeFrom: validHex(row.themeFrom),
        themeTo: validHex(row.themeTo),
        spotifyUrl: safeHttpUrl(row.spotifyUrl),
        tracklistComplete: row.tracklistComplete,
        tracks: byAlbum.get(row.id) ?? [],
      };
      return [album];
    }),
  );
}

/** The /music page. Refreshes when any release or track is saved. */
export const getMusic = cachedRead(
  "music:all",
  [TAG.music],
  readMusic,
  [] as MusicAlbum[],
);
