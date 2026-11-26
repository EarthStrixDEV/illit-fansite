// Pure helpers for the public /music page (safe to import in client components): ordering, tabs, the play queue,
// which official embed a selection uses, and the era gradients.
import { safeHttpUrl } from "../members/public-view";
import { parseSpotifyUrl, parseYouTubeUrl, spotifyEmbedUrl } from "./embed";
import type { MusicAlbum, MusicTrack } from "./public-types";
import { ALBUM_TYPE_LABEL, type AlbumGroup } from "./types";

// ---------- Era colors ----------

const HEX = /^#[0-9a-f]{6}$/i;
const NEUTRAL_FROM = "#FFB3D1";
const NEUTRAL_TO = "#B8C8FF";

/** Era colors go into inline styles, so only `#rrggbb` passes. Anything else is null. */
export function validHex(value: string | null | undefined): string | null {
  return value && HEX.test(value.trim()) ? value.trim() : null;
}

/** Gradient behind a cover: the era colors, with a neutral kit color standing in for a missing or invalid one. */
export function eraGradient(
  from: string | null | undefined,
  to: string | null | undefined,
): string {
  return `linear-gradient(135deg, ${validHex(from) ?? NEUTRAL_FROM}, ${validHex(to) ?? NEUTRAL_TO})`;
}

export const albumGradient = (
  album: Pick<MusicAlbum, "themeFrom" | "themeTo">,
) => eraGradient(album.themeFrom, album.themeTo);

/** The dot on the era timeline: the album's first era color, or a neutral blue. */
export const eraDot = (album: Pick<MusicAlbum, "themeFrom" | "themeTo">) =>
  validHex(album.themeFrom) ?? validHex(album.themeTo) ?? NEUTRAL_TO;

// ---------- Albums ----------

/** Newest release first; albums without a date go last. Ties sort by title, so the order never flickers. */
export function sortAlbums(albums: MusicAlbum[]): MusicAlbum[] {
  return [...albums].sort((a, b) => {
    if (a.releaseDate !== b.releaseDate) {
      if (a.releaseDate === null) return 1;
      if (b.releaseDate === null) return -1;
      return a.releaseDate < b.releaseDate ? 1 : -1;
    }
    return a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug);
  });
}

export type MusicTab = "all" | AlbumGroup;
export const MUSIC_TABS: MusicTab[] = ["all", "album", "single", "other"];

export function filterByTab(albums: MusicAlbum[], tab: MusicTab): MusicAlbum[] {
  return tab === "all" ? albums : albums.filter((a) => a.group === tab);
}

/** The newest release that has a date. With no dated release there is no honest "latest", so null. */
export function latestRelease(albums: MusicAlbum[]): MusicAlbum | null {
  return sortAlbums(albums).find((a) => a.releaseDate !== null) ?? null;
}

/** "2025 · Mini album". */
export const releaseLine = (album: MusicAlbum) =>
  [album.year, ALBUM_TYPE_LABEL[album.albumType]].filter(Boolean).join(" · ");

/** Dated albums, oldest first (same-day releases by title), for the era timeline. */
export function eraEntries(albums: MusicAlbum[]): MusicAlbum[] {
  return albums
    .filter((a) => a.releaseDate !== null)
    .sort(
      (a, b) =>
        (a.releaseDate! < b.releaseDate!
          ? -1
          : a.releaseDate! > b.releaseDate!
            ? 1
            : 0) ||
        a.title.localeCompare(b.title) ||
        a.slug.localeCompare(b.slug),
    );
}

// ---------- Tracks and the play queue ----------

/** One selectable thing in the player: a track, or a whole release that has no tracklist yet. */
export type PlayItem = {
  key: string;
  albumSlug: string;
  albumTitle: string;
  title: string;
  /** Null for a release without tracks. */
  trackId: string | null;
  isTitleTrack: boolean;
  durationSec: number | null;
  gradient: string;
  /** The official embed to mount, or null when none is known. `kind` says whether it shows the track or the album. */
  embed: { url: string; kind: "track" | "album" } | null;
  /** Plain link to Spotify for when there is no embed. */
  listenUrl: string | null;
};

function embedFrom(url: string | null) {
  const ref = url ? parseSpotifyUrl(url) : null;
  return ref ? { url: spotifyEmbedUrl(ref), kind: ref.kind } : null;
}

/** The track's own Spotify link if it can be embedded, else the album's. Never builds a URL from raw input. */
export function resolveSpotify(track: MusicTrack | null, album: MusicAlbum) {
  return {
    embed: embedFrom(track?.spotifyUrl ?? null) ?? embedFrom(album.spotifyUrl),
    listenUrl: safeHttpUrl(track?.spotifyUrl) ?? safeHttpUrl(album.spotifyUrl),
  };
}

export function playItem(
  album: MusicAlbum,
  track: MusicTrack | null,
): PlayItem {
  return {
    key: track ? `track:${track.id}` : `album:${album.slug}`,
    albumSlug: album.slug,
    albumTitle: album.title,
    title: track ? track.title : album.title,
    trackId: track?.id ?? null,
    isTitleTrack: track?.isTitleTrack ?? false,
    durationSec: track?.durationSec ?? null,
    gradient: albumGradient(album),
    ...resolveSpotify(track, album),
  };
}

const byTrackNo = (tracks: MusicTrack[]) =>
  [...tracks].sort((a, b) => a.trackNo - b.trackNo);

/**
 * Every track once: title tracks first, then the rest, each group newest release first (then track number).
 * This is an editorial order, not a popularity ranking.
 */
export function orderTracks(
  albums: MusicAlbum[],
): { album: MusicAlbum; track: MusicTrack }[] {
  const rows = sortAlbums(albums).flatMap((album) =>
    byTrackNo(album.tracks).map((track) => ({ album, track })),
  );
  return [
    ...rows.filter((r) => r.track.isTitleTrack),
    ...rows.filter((r) => !r.track.isTitleTrack),
  ];
}

/** The play queue: the ordered tracks, then releases that have no tracklist yet (newest first). */
export function buildQueue(albums: MusicAlbum[]): PlayItem[] {
  return [
    ...orderTracks(albums).map(({ album, track }) => playItem(album, track)),
    ...sortAlbums(albums)
      .filter((a) => a.tracks.length === 0)
      .map((a) => playItem(a, null)),
  ];
}

/** What a release card plays: the title track, else the first track, else the release itself. */
export function leadKey(album: MusicAlbum): string {
  const lead = byTrackNo(album.tracks);
  const track = lead.find((t) => t.isTitleTrack) ?? lead[0];
  return track ? `track:${track.id}` : `album:${album.slug}`;
}

/** Next (1) or previous (-1) index, wrapping around the ends. */
export function stepIndex(length: number, index: number, dir: 1 | -1): number {
  return length === 0 ? 0 : (index + dir + length) % length;
}

/** The `count` items after `index`, wrapping, never including the current one. */
export function upNext(queue: PlayItem[], index: number, count: number) {
  const out: PlayItem[] = [];
  for (let i = 1; i < queue.length && out.length < count; i++)
    out.push(queue[(index + i) % queue.length]);
  return out;
}

/** Puts `item` right after the current one (moving it if it was queued elsewhere). The current item stays current. */
export function insertNext(
  queue: PlayItem[],
  index: number,
  item: PlayItem,
): { queue: PlayItem[]; index: number } {
  const current = queue[index];
  if (current?.key === item.key) return { queue, index };
  const rest = queue.filter((q) => q.key !== item.key);
  const at = current ? rest.findIndex((q) => q.key === current.key) : -1;
  rest.splice(at + 1, 0, item);
  return { queue: rest, index: Math.max(at, 0) };
}

// ---------- Music videos ----------

export type MusicVideo = {
  key: string;
  title: string;
  albumTitle: string;
  youtubeId: string;
  gradient: string;
};

/** Tracks whose YouTube link is a real video id, in the same order as the track list. */
export function musicVideos(albums: MusicAlbum[]): MusicVideo[] {
  return orderTracks(albums).flatMap(({ album, track }) => {
    const youtubeId = track.youtubeUrl
      ? parseYouTubeUrl(track.youtubeUrl)
      : null;
    return youtubeId
      ? [
          {
            key: track.id,
            title: track.title,
            albumTitle: album.title,
            youtubeId,
            gradient: albumGradient(album),
          },
        ]
      : [];
  });
}
