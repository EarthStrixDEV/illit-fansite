// Plain, JSON-safe data for the public /music page. No Date objects: the cached read stores JSON.
import type { AlbumGroup, AlbumType } from "./types";

/** A licensed cover with the credit that must be shown next to it. */
export type MusicImage = {
  url: string;
  alt: string;
  credit: string;
  width: number | null;
  height: number | null;
};

export type MusicTrack = {
  id: string;
  trackNo: number;
  title: string;
  /** Null when unknown; `formatDuration` shows "–:––". */
  durationSec: number | null;
  isTitleTrack: boolean;
  /** http(s) link or null. Whether it can be embedded is decided by `parseSpotifyUrl`. */
  spotifyUrl: string | null;
  youtubeUrl: string | null;
};

export type MusicAlbum = {
  slug: string;
  title: string;
  albumType: AlbumType;
  group: AlbumGroup;
  /** `YYYY-MM-DD`, or null when no official date is known. */
  releaseDate: string | null;
  year: string | null;
  cover: MusicImage | null;
  /** Era colors, each a valid `#rrggbb` or null. */
  themeFrom: string | null;
  themeTo: string | null;
  spotifyUrl: string | null;
  tracklistComplete: boolean;
  tracks: MusicTrack[];
};
