// Sample data for the dev-only /kit-home preview. Every name, date, fact and title is a neutral placeholder: nothing
// here is real group, member or catalog content. Images are inline SVGs and the Spotify ids are valid-shaped but fake.
import type { BlogCard } from "@/lib/blog/public-types";
import { pickCarousel, titleTrackItems } from "@/lib/home/view";
import {
  EMPTY_HOME,
  type HeroSlide,
  type HomeData,
  type HomeMember,
} from "@/lib/home/types";
import type { MusicAlbum, MusicImage } from "@/lib/music/public-types";
import type { ScheduleEvent } from "@/lib/schedule/public-types";
import { latestRelease } from "@/lib/music/public-view";

export type SampleOptions = {
  /** Everything empty, like a site with no content yet. */
  empty: boolean;
  /** Which carousel to show: live hero slides, the "Every era" fallback, or none. */
  carousel: "hero" | "eras" | "none";
};

function svgImage(from: string, to: string, label: string): MusicImage {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="800" cy="400" r="220" fill="#fff" fill-opacity=".3"/><text x="50%" y="780" font-family="sans-serif" font-size="56" font-weight="700" text-anchor="middle" fill="#1e1b3a" fill-opacity=".7">${label}</text></svg>`;
  return {
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    alt: `Sample placeholder image: ${label}`,
    credit: "Sample SVG (preview only)",
    width: 1600,
    height: 900,
  };
}

const COLORS = ["#FFB3D1", "#B8C8FF", "#FFD9A8", "#A8EBD9", "#E0C4FF"];

const MEMBERS: HomeMember[] = COLORS.map((colorHex, i) => ({
  slug: `sample-member-${i + 1}`,
  stageName: `Member ${i + 1}`,
  nameNative: i === 0 ? "샘플" : null,
  colorHex,
  // Some cards have a date, a nationality and a sourced fact, some only a date, one has nothing: the back of a
  // card leaves out whatever is unknown.
  birthDate: i < 4 ? "2000-01-01" : null,
  nationality: i < 2 ? "Placeholder" : null,
  fact: i === 0 ? "Sample fact: placeholder text, not a real fact." : null,
  avatar: i === 1 ? svgImage("#FFB3D1", "#B8C8FF", "Sample photo") : null,
}));

const spotify = (kind: "track" | "album", n: number) =>
  `https://open.spotify.com/${kind}/SAMPLE${String(n).padStart(16, "0")}`;

const ALBUMS: MusicAlbum[] = [
  {
    slug: "sample-release-three",
    title: "Sample Release Three",
    albumType: "mini_album",
    group: "album",
    releaseDate: "2026-06-01",
    year: "2026",
    cover: svgImage("#8BE8D4", "#4D7CFF", "Sample cover"),
    themeFrom: "#8BE8D4",
    themeTo: "#4D7CFF",
    spotifyUrl: spotify("album", 3),
    tracklistComplete: true,
    tracks: [
      {
        id: "t3",
        trackNo: 1,
        title: "Sample Title Track C",
        durationSec: 195,
        isTitleTrack: true,
        spotifyUrl: spotify("track", 3),
        youtubeUrl: null,
      },
    ],
  },
  {
    slug: "sample-release-two",
    title: "Sample Release Two",
    albumType: "single_album",
    group: "album",
    releaseDate: "2025-11-01",
    year: "2025",
    cover: null,
    themeFrom: "#FFE66D",
    themeTo: "#FF8CC0",
    spotifyUrl: "https://open.spotify.com/artist/SAMPLE0000000000000002",
    tracklistComplete: true,
    tracks: [
      {
        id: "t2",
        trackNo: 1,
        title: "Sample Title Track B",
        durationSec: null,
        isTitleTrack: true,
        // Not embeddable, so the widget falls back to a link out.
        spotifyUrl: "https://open.spotify.com/artist/SAMPLE0000000000000002",
        youtubeUrl: null,
      },
    ],
  },
  {
    slug: "sample-release-one",
    title: "Sample Release One",
    albumType: "mini_album",
    group: "album",
    releaseDate: "2025-03-01",
    year: "2025",
    cover: null,
    themeFrom: "#FF8CC0",
    themeTo: "#4D7CFF",
    spotifyUrl: null,
    tracklistComplete: false,
    // No link at all, so the widget says there is no embed yet.
    tracks: [
      {
        id: "t1",
        trackNo: 1,
        title: "Sample Title Track A",
        durationSec: 188,
        isTitleTrack: true,
        spotifyUrl: null,
        youtubeUrl: null,
      },
    ],
  },
];

const HERO_SLIDES: HeroSlide[] = [
  {
    id: "h1",
    image: svgImage("#FF8CC0", "#4D7CFF", "Sample hero one"),
    headline: "Sample headline",
    subline: "A placeholder line under the headline.",
    ctaLabel: "Sample button",
    ctaUrl: "/music",
  },
  {
    id: "h2",
    image: svgImage("#FFE66D", "#8BE8D4", "Sample hero two"),
    headline: null,
    subline: null,
    ctaLabel: null,
    ctaUrl: null,
  },
];

const POSTS: BlogCard[] = [
  {
    slug: "sample-post-one",
    title:
      "Sample post title, long enough to wrap onto a second line of the card",
    excerpt:
      "A placeholder excerpt for the preview. It is only here to show how three lines of text sit inside a card.",
    publishedAt: "2026-10-18T06:00:00.000000Z",
    readMinutes: 5,
    isAi: true,
    cover: null,
    tags: [{ slug: "sample", name: "Sample" }],
  },
  {
    slug: "sample-post-two",
    title: "Another sample post",
    excerpt: "A short placeholder excerpt.",
    publishedAt: "2026-10-17T06:00:00.000000Z",
    readMinutes: 4,
    isAi: false,
    cover: null,
    tags: [],
  },
  {
    slug: "sample-post-three",
    title: "A third sample post",
    excerpt: "Placeholder text, written by a person.",
    publishedAt: "2026-10-16T06:00:00.000000Z",
    readMinutes: 3,
    isAi: false,
    cover: null,
    tags: [{ slug: "fun", name: "Fun" }],
  },
];

const DAY = 24 * 60 * 60 * 1000;

/** The data the home page gets from `readHome`, with placeholders. */
export function sampleHome({ empty, carousel }: SampleOptions): HomeData {
  if (empty) return EMPTY_HOME;
  const show = new Date(Date.now() + 20 * DAY).toISOString();
  const event: ScheduleEvent = {
    id: "sample-event",
    title: "Sample event",
    eventType: "concert",
    city: "Sample City",
    venue: "Sample Venue",
    ticketUrl: null,
    sourceUrl: null,
    isCancelled: false,
    shows: [show],
    timeUnknown: false,
    timeZone: "Asia/Seoul",
  };
  return {
    carousel:
      carousel === "none"
        ? null
        : pickCarousel(carousel === "hero" ? HERO_SLIDES : [], ALBUMS),
    members: MEMBERS,
    latest: latestRelease(ALBUMS),
    titleTracks: titleTrackItems(ALBUMS),
    nextEvent: { event, show },
    posts: POSTS,
  };
}
