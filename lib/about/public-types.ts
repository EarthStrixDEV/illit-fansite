// Shapes for the public /about page. Everything is JSON-safe: the loader's result goes through the cache.
import type { AlbumType } from "../music/types";
import type { EventType } from "../schedule/types";

/** The published `about` row of `pages`. */
export type AboutPage = { title: string; bodyMd: string };

/** A published release with a release date. `leadTrack` is its title track, when it has one. */
export type AboutRelease = {
  slug: string;
  title: string;
  albumType: AlbumType;
  /** `YYYY-MM-DD`, a calendar date with no time zone. */
  releaseDate: string;
  leadTrack: string | null;
};

/** A published, not cancelled event. `shows` are UTC ISO strings, earliest first. */
export type AboutEvent = {
  id: string;
  title: string;
  eventType: EventType;
  city: string | null;
  /** An http(s) link, or null. */
  sourceUrl: string | null;
  shows: string[];
  /** Only the day is known: `shows` are placeholder instants, and the day is read in `timeZone`. */
  timeUnknown: boolean;
  timeZone: string;
};

/** What the loader reads from the database. The site settings come separately from `getPublicSettings()`. */
export type AboutData = {
  page: AboutPage | null;
  /** Published members only. */
  memberCount: number;
  releases: AboutRelease[];
  events: AboutEvent[];
};

export const EMPTY_ABOUT: AboutData = {
  page: null,
  memberCount: 0,
  releases: [],
  events: [],
};
