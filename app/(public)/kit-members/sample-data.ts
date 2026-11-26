// Sample data for the dev-only /kit-members preview. Names, native names, birth dates and colors are the
// seed values (scripts/seed-core.ts). Sources are example URLs and photos are inline SVGs, so nothing here is real content.
import type {
  MemberImage,
  MemberPhoto,
  MemberProfile,
  MemberSummary,
} from "@/lib/members/public-types";

/** An inline SVG stand-in for a photo. */
function sampleImage(
  color: string,
  label: string,
  width: number,
  height: number,
): MemberImage {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#f6f8ff"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${width / 2}" cy="${height * 0.38}" r="${width * 0.17}" fill="#1e1b3a" fill-opacity=".18"/><rect x="${width * 0.28}" y="${height * 0.6}" width="${width * 0.44}" height="${height * 0.5}" rx="${width * 0.2}" fill="#1e1b3a" fill-opacity=".18"/><text x="50%" y="${height * 0.92}" font-family="sans-serif" font-size="${width * 0.07}" font-weight="700" text-anchor="middle" fill="#1e1b3a" fill-opacity=".6">${label}</text></svg>`;
  return {
    url: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
    alt: `Sample placeholder image: ${label}`,
    credit: "Sample SVG (preview only)",
    width,
    height,
  };
}

type Seed = {
  slug: string;
  stageName: string;
  nameNative: string;
  birthDate: string;
  colorHex: string;
  nationality: string;
  fact: string;
  withAvatar: boolean;
};

const SEEDS: Seed[] = [
  {
    slug: "yunah",
    stageName: "Yunah",
    nameNative: "윤아",
    birthDate: "2004-01-15",
    colorHex: "#FFB3D1",
    nationality: "South Korean",
    fact: "Sang in the Chungju MBC Children's Choir; trained the longest, about six years",
    withAvatar: true,
  },
  {
    slug: "minju",
    stageName: "Minju",
    nameNative: "민주",
    birthDate: "2004-05-11",
    colorHex: "#B8C8FF",
    nationality: "South Korean",
    fact: "Trained at YG Entertainment about three years before joining Belift Lab in 2021",
    withAvatar: true,
  },
  {
    slug: "moka",
    stageName: "Moka",
    nameNative: "모카 · もか",
    birthDate: "2004-10-08",
    colorHex: "#FFD9A8",
    nationality: "Japanese",
    fact: "Built early experience in dance competitions and crews",
    withAvatar: false,
  },
  {
    slug: "wonhee",
    stageName: "Wonhee",
    nameNative: "원희",
    birthDate: "2007-06-26",
    colorHex: "#A8EBD9",
    nationality: "South Korean",
    fact: "Scouted near Seoul Express Bus Terminal",
    withAvatar: true,
  },
  {
    slug: "iroha",
    stageName: "Iroha",
    nameNative: "이로하 · いろは",
    birthDate: "2008-02-04",
    colorHex: "#E0C4FF",
    nationality: "Japanese",
    fact: "Started dancing very young; moved to Korea at 11 to train",
    withAvatar: false,
  },
];

const RATIOS: [number, number][] = [
  [800, 1000],
  [800, 600],
  [800, 1100],
  [800, 800],
  [800, 1200],
  [800, 700],
];

const photosFor = (seed: Seed): MemberPhoto[] =>
  RATIOS.map(([w, h], i) => ({
    id: `${seed.slug}-photo-${i + 1}`,
    caption: i === 0 ? `Sample caption for photo ${i + 1}` : null,
    image: sampleImage(seed.colorHex, `${seed.stageName} ${i + 1}`, w, h),
  }));

/** Wonhee has everything, Moka and Iroha have nothing extra, so the empty states show. */
export const SAMPLE_MEMBERS: MemberProfile[] = SEEDS.map(
  (seed): MemberProfile => {
    const full = seed.slug === "wonhee";
    return {
      slug: seed.slug,
      stageName: seed.stageName,
      nameNative: seed.nameNative,
      colorHex: seed.colorHex,
      birthDate: seed.birthDate,
      nationality: seed.nationality,
      positions: [],
      avatar: seed.withAvatar
        ? sampleImage(seed.colorHex, seed.stageName, 600, 800)
        : null,
      fact: seed.fact,
      realName: null,
      bio: null,
      facts: [
        {
          id: `${seed.slug}-fact-1`,
          label: "Background",
          value: seed.fact,
          sourceUrl: `https://example.com/sources/${seed.slug}-background`,
        },
        ...(full
          ? [
              {
                id: `${seed.slug}-fact-2`,
                label: "Sample",
                value: "A placeholder fact so the preview shows a second card.",
                sourceUrl: "https://example.com/sources/sample-2",
              },
              {
                id: `${seed.slug}-fact-3`,
                label: "Sample",
                value: "Another placeholder fact, without a source link.",
                sourceUrl: null,
              },
            ]
          : []),
      ],
      tracks: full
        ? [
            {
              id: "t-1",
              title: "Sample title track",
              trackNo: 1,
              isTitleTrack: true,
              albumSlug: "sample-album",
              albumTitle: "Sample EP",
              albumReleaseDate: "2025-06-16",
              spotifyUrl: "https://open.spotify.com/search/example",
              youtubeUrl: null,
            },
            {
              id: "t-2",
              title: "Sample b-side",
              trackNo: 3,
              isTitleTrack: false,
              albumSlug: "sample-album",
              albumTitle: "Sample EP",
              albumReleaseDate: "2025-06-16",
              spotifyUrl: null,
              youtubeUrl:
                "https://www.youtube.com/results?search_query=example",
            },
            {
              id: "t-3",
              title: "Sample earlier track",
              trackNo: 2,
              isTitleTrack: false,
              albumSlug: "sample-first",
              albumTitle: "Sample First EP",
              albumReleaseDate: "2024-03-25",
              spotifyUrl: null,
              youtubeUrl: null,
            },
          ]
        : [],
      posts: full
        ? [
            {
              slug: "sample-post-one",
              title: "Sample post about this member",
              excerpt: "A short excerpt so the card has some body text.",
              publishedAt: "2026-05-01T09:00:00.000Z",
              readMinutes: 3,
            },
            {
              slug: "sample-post-two",
              title: "A second sample post with a longer title that wraps",
              excerpt: null,
              publishedAt: "2026-03-12T09:00:00.000Z",
              readMinutes: null,
            },
          ]
        : [],
      photos:
        seed.slug === "iroha" || seed.slug === "moka" ? [] : photosFor(seed),
    };
  },
);

/** `withPositions` adds fake positions so the filter can be tried; the real data has none yet. */
export const sampleSummaries = (withPositions = false): MemberSummary[] =>
  SAMPLE_MEMBERS.map((m, i) => ({
    slug: m.slug,
    stageName: m.stageName,
    nameNative: m.nameNative,
    colorHex: m.colorHex,
    birthDate: m.birthDate,
    nationality: m.nationality,
    positions: withPositions ? [i % 2 ? "Sample B" : "Sample A"] : [],
    avatar: m.avatar,
    fact: m.fact,
  }));
