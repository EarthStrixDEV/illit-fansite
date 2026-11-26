// The editor's form state and the rules around it. Pure, so it is easy to test and has no React in it.
import { COLOR_RE, SLUG_RE, type MemberStatus } from "@/lib/members/admin-view";
import type { PickedImage } from "@/components/admin/members/draft";
import type { AdminAlbum } from "@/lib/music/admin-view";
import { formatDuration, parseDuration } from "@/lib/music/duration";
import { parseSpotifyUrl, parseYouTubeUrl } from "@/lib/music/embed";
import type { AlbumType } from "@/lib/music/types";

export type { PickedImage };

export type TrackDraft = {
  /** The saved track id, or a `new-n` key while it is not saved yet. Also the React key. */
  key: string;
  /** Only for a track that exists on the server. */
  id?: string;
  title: string;
  /** "m:ss", blank when unknown. */
  duration: string;
  isTitleTrack: boolean;
  spotifyUrl: string;
  youtubeUrl: string;
  memberIds: string[];
};

export type ReleaseDraft = {
  slug: string;
  /** Once the slug was typed (or the release exists) the title no longer rewrites it. */
  slugTouched: boolean;
  title: string;
  albumType: AlbumType;
  releaseDate: string;
  cover: PickedImage | null;
  description: string;
  spotifyUrl: string;
  themeFrom: string;
  themeTo: string;
  tracklistComplete: boolean;
  status: MemberStatus;
  tracks: TrackDraft[];
};

/** What POST and PATCH take. */
export type ReleaseBody = {
  slug: string;
  title: string;
  albumType: AlbumType;
  releaseDate: string | null;
  coverId: string | null;
  description: string;
  spotifyUrl: string;
  themeFrom: string | null;
  themeTo: string | null;
  tracklistComplete: boolean;
  status: MemberStatus;
  tracks: {
    id?: string;
    title: string;
    duration: string;
    isTitleTrack: boolean;
    spotifyUrl: string;
    youtubeUrl: string;
    memberIds: string[];
  }[];
};

let trackSeq = 0;
export const newTrackKey = () => `new-${(trackSeq += 1)}`;

export const emptyTrack = (): TrackDraft => ({
  key: newTrackKey(),
  title: "",
  duration: "",
  isTitleTrack: false,
  spotifyUrl: "",
  youtubeUrl: "",
  memberIds: [],
});

export function emptyDraft(): ReleaseDraft {
  return {
    slug: "",
    slugTouched: false,
    title: "",
    albumType: "digital_single",
    releaseDate: "",
    cover: null,
    description: "",
    spotifyUrl: "",
    themeFrom: "",
    themeTo: "",
    tracklistComplete: false,
    status: "draft",
    tracks: [],
  };
}

export function toDraft(a: AdminAlbum): ReleaseDraft {
  return {
    slug: a.slug,
    slugTouched: true,
    title: a.title,
    albumType: a.albumType,
    releaseDate: a.releaseDate ?? "",
    cover: a.coverId && a.coverUrl ? { id: a.coverId, url: a.coverUrl } : null,
    description: a.description ?? "",
    spotifyUrl: a.spotifyUrl ?? "",
    themeFrom: a.themeFrom ?? "",
    themeTo: a.themeTo ?? "",
    tracklistComplete: a.tracklistComplete,
    status: a.status,
    tracks: a.tracks.map((t) => ({
      key: t.id,
      id: t.id,
      title: t.title,
      duration: t.durationSec === null ? "" : formatDuration(t.durationSec),
      isTitleTrack: t.isTitleTrack,
      spotifyUrl: t.spotifyUrl ?? "",
      youtubeUrl: t.youtubeUrl ?? "",
      memberIds: t.memberIds,
    })),
  };
}

const isBlankTrack = (t: TrackDraft) =>
  !t.title.trim() &&
  !t.duration.trim() &&
  !t.spotifyUrl.trim() &&
  !t.youtubeUrl.trim() &&
  !t.isTitleTrack &&
  t.memberIds.length === 0;

/** The request body for a draft. Untouched blank track rows are dropped, so adding an empty row is not a change. */
export function toBody(d: ReleaseDraft): ReleaseBody {
  return {
    slug: d.slug.trim(),
    title: d.title.trim(),
    albumType: d.albumType,
    releaseDate: d.releaseDate.trim() || null,
    coverId: d.cover?.id ?? null,
    description: d.description.trim(),
    spotifyUrl: d.spotifyUrl.trim(),
    themeFrom: d.themeFrom.trim() || null,
    themeTo: d.themeTo.trim() || null,
    tracklistComplete: d.tracklistComplete,
    status: d.status,
    tracks: d.tracks
      .filter((t) => !isBlankTrack(t))
      .map((t) => ({
        ...(t.id ? { id: t.id } : {}),
        title: t.title.trim(),
        duration: t.duration.trim(),
        isTitleTrack: t.isTitleTrack,
        spotifyUrl: t.spotifyUrl.trim(),
        youtubeUrl: t.youtubeUrl.trim(),
        memberIds: [...t.memberIds].sort(),
      })),
  };
}

export const isDirty = (draft: ReleaseDraft, baseline: ReleaseDraft) =>
  JSON.stringify(toBody(draft)) !== JSON.stringify(toBody(baseline));

function isRealDate(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return (
    d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3])
  );
}

export type TrackErrors = {
  title?: string;
  duration?: string;
  spotifyUrl?: string;
  youtubeUrl?: string;
};

export type DraftErrors = {
  title?: string;
  slug?: string;
  releaseDate?: string;
  spotifyUrl?: string;
  themeFrom?: string;
  themeTo?: string;
  /** By track key. */
  tracks: Record<string, TrackErrors>;
  /** Any error at all. */
  any: boolean;
};

export const SPOTIFY_MESSAGE = "Use an open.spotify.com album or track link";
export const YOUTUBE_MESSAGE = "Use a youtube.com or youtu.be video link";
const COLOR_MESSAGE = "Use a color like #FFB3D1";

/** The same rules the API enforces (lib/music/admin-schema.ts), so the editor says what is wrong before saving. */
export function validate(d: ReleaseDraft): DraftErrors {
  const errors: DraftErrors = { tracks: {}, any: false };
  if (!d.title.trim()) errors.title = "Title is required";
  if (!d.slug.trim()) errors.slug = "Slug is required";
  else if (!SLUG_RE.test(d.slug.trim()))
    errors.slug = "Use lowercase letters, numbers and single hyphens";
  if (d.releaseDate.trim() && !isRealDate(d.releaseDate.trim()))
    errors.releaseDate = "Use a valid date";
  if (d.spotifyUrl.trim() && !parseSpotifyUrl(d.spotifyUrl))
    errors.spotifyUrl = SPOTIFY_MESSAGE;
  if (d.themeFrom.trim() && !COLOR_RE.test(d.themeFrom.trim()))
    errors.themeFrom = COLOR_MESSAGE;
  if (d.themeTo.trim() && !COLOR_RE.test(d.themeTo.trim()))
    errors.themeTo = COLOR_MESSAGE;

  for (const t of d.tracks) {
    if (isBlankTrack(t)) continue;
    const te: TrackErrors = {};
    if (!t.title.trim()) te.title = "Title is required";
    if (parseDuration(t.duration) === undefined)
      te.duration = "Use m:ss, like 3:05";
    if (t.spotifyUrl.trim() && !parseSpotifyUrl(t.spotifyUrl))
      te.spotifyUrl = SPOTIFY_MESSAGE;
    if (t.youtubeUrl.trim() && !parseYouTubeUrl(t.youtubeUrl))
      te.youtubeUrl = YOUTUBE_MESSAGE;
    if (Object.keys(te).length) errors.tracks[t.key] = te;
  }

  errors.any =
    !!(
      errors.title ||
      errors.slug ||
      errors.releaseDate ||
      errors.spotifyUrl ||
      errors.themeFrom ||
      errors.themeTo
    ) || Object.keys(errors.tracks).length > 0;
  return errors;
}

/** Make `key` the only lead single, or (when it already is) no lead single. */
export function toggleLead(tracks: TrackDraft[], key: string): TrackDraft[] {
  const was = tracks.find((t) => t.key === key)?.isTitleTrack ?? false;
  return tracks.map((t) => ({ ...t, isTitleTrack: !was && t.key === key }));
}
