// Pure helpers for the home page (safe to import in client components).
import { formatDate, safeHttpUrl } from "../members/public-view";
import type { MusicAlbum } from "../music/public-types";
import {
  albumGradient,
  playItem,
  sortAlbums,
  type PlayItem,
} from "../music/public-view";
import { ALBUM_TYPE_LABEL } from "../music/types";
import type { EraSlide, HeroSlide, HomeCarousel, HomeMember } from "./types";

/** How many releases the "Every era" fallback shows, and how many title tracks the music widget lists. */
export const MAX_ERAS = 6;
export const MAX_TITLE_TRACKS = 5;

/**
 * A slide button may go to a path on this site or to an http(s) page. `//host`, `javascript:` and the like are null,
 * so a bad value in the database never becomes a link.
 */
export function safeCtaUrl(url: string | null | undefined): string | null {
  const value = url?.trim();
  if (!value) return null;
  if (value.startsWith("/")) {
    return /^\/(?![/\\])[^\s\\]*$/.test(value) ? value : null;
  }
  return safeHttpUrl(value);
}

/** The title track's name, or null when the release has none marked. */
export function leadTrack(album: MusicAlbum): string | null {
  const tracks = [...album.tracks].sort((a, b) => a.trackNo - b.trackNo);
  return tracks.find((t) => t.isTitleTrack)?.title ?? null;
}

/** "Every era" slides: published releases, newest first (undated last), at most `max`. */
export function eraSlides(albums: MusicAlbum[], max = MAX_ERAS): EraSlide[] {
  return sortAlbums(albums)
    .slice(0, max)
    .map((album) => ({
      slug: album.slug,
      title: album.title,
      kindLabel: ALBUM_TYPE_LABEL[album.albumType],
      releaseDate: album.releaseDate,
      leadTrack: leadTrack(album),
      gradient: albumGradient(album),
      cover: album.cover,
    }));
}

/** Caption under an era slide: "Mini album · Mar 25, 2024 · “Magnetic”". Parts that are unknown are left out. */
export function eraCaption(era: EraSlide): string {
  return [
    era.kindLabel,
    formatDate(era.releaseDate),
    era.leadTrack ? `“${era.leadTrack}”` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Live hero slides win; with none, the carousel falls back to the releases; with neither it is hidden. */
export function pickCarousel(
  slides: HeroSlide[],
  albums: MusicAlbum[],
): HomeCarousel | null {
  if (slides.length > 0) return { kind: "hero", slides };
  const eras = eraSlides(albums);
  return eras.length > 0 ? { kind: "eras", eras } : null;
}

/**
 * Title tracks of published releases, newest release first, at most `max`. This is an editorial list,
 * not a chart: the site has no ranking data.
 */
export function titleTrackItems(
  albums: MusicAlbum[],
  max = MAX_TITLE_TRACKS,
): PlayItem[] {
  return sortAlbums(albums)
    .flatMap((album) =>
      [...album.tracks]
        .filter((t) => t.isTitleTrack)
        .sort((a, b) => a.trackNo - b.trackNo)
        .map((track) => playItem(album, track)),
    )
    .slice(0, max);
}

/** Lines on the back of a photocard. Only what is known: no date, nationality or sourced fact means no line. */
export function memberDetails(member: HomeMember): string[] {
  const born = formatDate(member.birthDate);
  return [born ? `Born ${born}` : null, member.nationality, member.fact].filter(
    (line): line is string => Boolean(line),
  );
}

/** The page title: the site name from Settings, marked "(unofficial)" unless the name already says so. */
export const homeTitle = (siteName: string): string =>
  /unofficial/i.test(siteName) ? siteName : `${siteName} (unofficial)`;

/** "Meet the five" while there are five members, a neutral title otherwise. */
export const membersHeading = (count: number): string =>
  count === 5 ? "Meet the five" : "Meet the members";
