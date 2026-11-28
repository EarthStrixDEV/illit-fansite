// Plain, JSON-safe data for the home page. No Date objects: the cached read stores JSON.
import type { BlogCard } from "../blog/public-types";
import type { MemberImage } from "../members/public-types";
import type { MusicImage } from "../music/public-types";
import type { PlayItem } from "../music/public-view";
import type { MusicAlbum } from "../music/public-types";
import type { ScheduleEvent } from "../schedule/public-types";

/** One live hero slide: a licensed image with the credit that must be shown next to it. */
export type HeroSlide = {
  id: string;
  image: MemberImage;
  headline: string | null;
  subline: string | null;
  ctaLabel: string | null;
  /** A same-site path or an http(s) URL, never anything else. Null when there is no usable link. */
  ctaUrl: string | null;
};

/** One "Every era" slide, built from a published release (used when no hero slide is live). */
export type EraSlide = {
  slug: string;
  title: string;
  /** "Mini album". */
  kindLabel: string;
  /** `YYYY-MM-DD` or null. */
  releaseDate: string | null;
  /** The title track's name, or null when the release has none marked. */
  leadTrack: string | null;
  gradient: string;
  cover: MusicImage | null;
};

export type HomeCarousel =
  { kind: "hero"; slides: HeroSlide[] } | { kind: "eras"; eras: EraSlide[] };

/** A published member as the photocard row needs it. */
export type HomeMember = {
  slug: string;
  stageName: string;
  nameNative: string | null;
  /** Always a valid `#rrggbb`. */
  colorHex: string;
  /** `YYYY-MM-DD` or null. */
  birthDate: string | null;
  nationality: string | null;
  avatar: MemberImage | null;
  /** "Label: value" of ONE fact that has a source link, or null. */
  fact: string | null;
};

export type HomeData = {
  carousel: HomeCarousel | null;
  members: HomeMember[];
  /** The newest dated release. */
  latest: MusicAlbum | null;
  /** Title tracks of published releases, newest first. */
  titleTracks: PlayItem[];
  /** The next show to count down to, or null. */
  nextEvent: { event: ScheduleEvent; show: string } | null;
  /** The newest published posts. */
  posts: BlogCard[];
};

export const EMPTY_HOME: HomeData = {
  carousel: null,
  members: [],
  latest: null,
  titleTracks: [],
  nextEvent: null,
  posts: [],
};
