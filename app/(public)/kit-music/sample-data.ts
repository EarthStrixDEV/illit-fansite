// Sample data for the dev-only /kit-music preview: the 12 releases of the IllitMusic artboard, with the artboard's
// lead tracks. Spotify and YouTube ids are valid-shaped but fake (they start with SAMPLE / SampleVid), covers are
// inline SVGs, and the two "Sample B-side" tracks only exist to show the track list ordering and "Show all".
// Nothing here is real catalog content.
import type {
  MusicAlbum,
  MusicImage,
  MusicTrack,
} from "@/lib/music/public-types";
import { sortAlbums } from "@/lib/music/public-view";
import { albumGroup, type AlbumType } from "@/lib/music/types";

const spotify = (kind: "track" | "album" | "artist", n: number) =>
  `https://open.spotify.com/${kind}/SAMPLE${String(n).padStart(16, "0")}`;
const youtube = (n: number) =>
  `https://www.youtube.com/watch?v=SampleVid${String(n).padStart(2, "0")}`;

/** An inline SVG stand-in for a cover. */
function sampleCover(from: string, to: string, label: string): MusicImage {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="300" cy="260" r="120" fill="#fff" fill-opacity=".35"/><text x="50%" y="500" font-family="sans-serif" font-size="44" font-weight="700" text-anchor="middle" fill="#1e1b3a" fill-opacity=".7">${label}</text></svg>`;
  return {
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    alt: `Sample placeholder cover: ${label}`,
    credit: "Sample SVG (preview only)",
    width: 600,
    height: 600,
  };
}

type Seed = {
  slug: string;
  title: string;
  type: AlbumType;
  date: string;
  from: string;
  to: string;
  /** Album-level Spotify link, so a track with no link of its own falls back to the album embed. */
  spotifyUrl?: string;
  cover?: boolean;
  tracks?: Omit<MusicTrack, "id" | "trackNo">[];
};

const track = (
  title: string,
  over: Partial<Omit<MusicTrack, "id" | "trackNo" | "title">> = {},
): Omit<MusicTrack, "id" | "trackNo"> => ({
  title,
  durationSec: null,
  isTitleTrack: false,
  spotifyUrl: null,
  youtubeUrl: null,
  ...over,
});

// Embeddable album links 2-12 for the releases, track links 21+, a non-embeddable artist link for "I Got Your Back".
const SEEDS: Seed[] = [
  {
    slug: "i-got-your-back",
    title: "I Got Your Back",
    type: "japanese_single",
    date: "2026-07-26",
    from: "#4D7CFF",
    to: "#8BE8D4",
    // A link that cannot be embedded: the hero links to it and the player offers "Listen on Spotify".
    spotifyUrl: spotify("artist", 1),
    cover: true,
    tracks: [track("I Got Your Back", { isTitleTrack: true })],
  },
  {
    slug: "iconic-by-mistake",
    title: "Iconic by Mistake",
    type: "collab_ost",
    date: "2026-06-12",
    from: "#1E1B3A",
    to: "#FF4F9A",
    spotifyUrl: spotify("album", 2),
  },
  {
    slug: "mamihlapinatapai",
    title: "Mamihlapinatapai",
    type: "mini_album",
    date: "2026-04-30",
    from: "#8BE8D4",
    to: "#4D7CFF",
    spotifyUrl: spotify("album", 3),
    cover: true,
    tracks: [
      track("It’s Me", {
        isTitleTrack: true,
        spotifyUrl: spotify("track", 21),
        youtubeUrl: youtube(1),
      }),
    ],
  },
  {
    slug: "sunday-morning",
    title: "Sunday Morning",
    type: "japanese_single",
    date: "2026-01-13",
    from: "#FFF6C9",
    to: "#A8EBD9",
  },
  {
    slug: "not-cute-anymore",
    title: "Not Cute Anymore",
    type: "single_album",
    date: "2025-11-24",
    from: "#1E1B3A",
    to: "#4D7CFF",
    spotifyUrl: spotify("album", 5),
    tracks: [
      track("Not Cute Anymore", {
        isTitleTrack: true,
        spotifyUrl: spotify("track", 22),
        youtubeUrl: youtube(2),
      }),
    ],
  },
  {
    slug: "secret-quest",
    title: "Secret Quest",
    type: "collab_ost",
    date: "2025-11-04",
    from: "#FFE66D",
    to: "#4D7CFF",
  },
  {
    slug: "toki-yo-tomare",
    title: "Toki Yo Tomare",
    type: "japanese_single",
    date: "2025-09-01",
    from: "#E0C4FF",
    to: "#FFB3D1",
    spotifyUrl: spotify("album", 7),
    // No track link: the player falls back to the album embed and says so.
    tracks: [track("Toki Yo Tomare", { isTitleTrack: true })],
  },
  {
    slug: "bomb",
    title: "bomb",
    type: "mini_album",
    date: "2025-06-16",
    from: "#FFE66D",
    to: "#FF8CC0",
    spotifyUrl: spotify("album", 8),
    tracks: [
      track("Do the Dance", {
        isTitleTrack: true,
        spotifyUrl: spotify("track", 23),
        youtubeUrl: youtube(3),
      }),
      track("Sample B-side 2", { durationSec: 201 }),
    ],
  },
  {
    slug: "almond-chocolate",
    title: "Almond Chocolate",
    type: "japanese_single",
    date: "2025-02-14",
    from: "#FFD9A8",
    to: "#B07A55",
    // No link at all: the player shows "No official embed yet".
    tracks: [track("Almond Chocolate", { isTitleTrack: true })],
  },
  {
    slug: "baby-its-both",
    title: "Baby It’s Both",
    type: "collab_ost",
    date: "2024-11-22",
    from: "#FF8CC0",
    to: "#E0C4FF",
  },
  {
    slug: "ill-like-you",
    title: "I’ll Like You",
    type: "mini_album",
    date: "2024-10-21",
    from: "#FFB3D1",
    to: "#B8C8FF",
    spotifyUrl: spotify("album", 11),
    tracks: [
      track("Cherish (My Love)", {
        isTitleTrack: true,
        spotifyUrl: spotify("track", 24),
        youtubeUrl: youtube(4),
      }),
    ],
  },
  {
    slug: "super-real-me",
    title: "Super Real Me",
    type: "mini_album",
    date: "2024-03-25",
    from: "#FF8CC0",
    to: "#4D7CFF",
    spotifyUrl: spotify("album", 12),
    tracks: [
      track("Sample B-side 1", { durationSec: 185 }),
      track("Magnetic", {
        isTitleTrack: true,
        spotifyUrl: spotify("track", 25),
        youtubeUrl: youtube(5),
      }),
    ],
  },
];

export function sampleAlbums(): MusicAlbum[] {
  return sortAlbums(
    SEEDS.map((s) => ({
      slug: s.slug,
      title: s.title,
      albumType: s.type,
      group: albumGroup(s.type),
      releaseDate: s.date,
      year: s.date.slice(0, 4),
      cover: s.cover ? sampleCover(s.from, s.to, s.title) : null,
      themeFrom: s.from,
      themeTo: s.to,
      spotifyUrl: s.spotifyUrl ?? null,
      // Only the releases with a checked tracklist show a track count.
      tracklistComplete: s.slug === "not-cute-anymore",
      tracks: (s.tracks ?? []).map((t, i) => ({
        ...t,
        id: `${s.slug}-${i + 1}`,
        trackNo: i + 1,
      })),
    })),
  );
}
