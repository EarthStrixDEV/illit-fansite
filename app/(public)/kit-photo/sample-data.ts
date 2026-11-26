// Sample data for the dev-only /kit-photo preview. The six eras, their titles, kinds, months and colors are the ones
// on the IllitPhotosEndless artboard, and the members are the seed members (scripts/seed-core.ts). Everything else is
// invented for the preview: the photos are inline SVG gradients, the credit is "Sample credit", the source links are
// example.com, and the day of each date is a placeholder. Nothing here is real photo content.
import type {
  PhotoFilterAlbum,
  PhotoFilterMember,
  PhotoFilters,
  PhotoItem,
  PhotoQuery,
  PhotosPage,
} from "@/lib/photos/public-types";
import { PHOTO_KINDS } from "@/lib/photos/types";

type Era = Omit<PhotoFilterAlbum, "count" | "releaseDate"> & {
  releaseDate: string;
  n: number;
  /** Three colors for the sample SVG photos. */
  colors: [string, string, string];
};

const ERAS: Era[] = [
  { slug: "i-got-your-back", title: "I Got Your Back", albumType: "japanese_single", releaseDate: "2026-07-01", themeFrom: "#4D7CFF", themeTo: "#8BE8D4", n: 6, colors: ["#4D7CFF", "#8BE8D4", "#F6F8FF"] },
  { slug: "mamihlapinatapai", title: "Mamihlapinatapai", albumType: "mini_album", releaseDate: "2026-04-01", themeFrom: "#8BE8D4", themeTo: "#4D7CFF", n: 8, colors: ["#8BE8D4", "#4D7CFF", "#FFE66D"] },
  { slug: "not-cute-anymore", title: "Not Cute Anymore", albumType: "single_album", releaseDate: "2025-11-01", themeFrom: "#1E1B3A", themeTo: "#4D7CFF", n: 7, colors: ["#1E1B3A", "#4D7CFF", "#FF8CC0"] },
  { slug: "bomb", title: "bomb", albumType: "mini_album", releaseDate: "2025-06-01", themeFrom: "#FFE66D", themeTo: "#FF8CC0", n: 8, colors: ["#FFE66D", "#FF8CC0", "#FFF6C9"] },
  { slug: "ill-like-you", title: "I’ll Like You", albumType: "mini_album", releaseDate: "2024-10-01", themeFrom: "#FFB3D1", themeTo: "#B8C8FF", n: 6, colors: ["#FFB3D1", "#B8C8FF", "#F6F8FF"] },
  { slug: "super-real-me", title: "Super Real Me", albumType: "mini_album", releaseDate: "2024-03-01", themeFrom: "#FF8CC0", themeTo: "#FF4F9A", n: 7, colors: ["#FF8CC0", "#FF4F9A", "#4D7CFF"] },
]; // prettier-ignore

const MEMBERS: Omit<PhotoFilterMember, "count">[] = [
  { slug: "yunah", stageName: "Yunah", colorHex: "#FFB3D1" },
  { slug: "minju", stageName: "Minju", colorHex: "#B8C8FF" },
  { slug: "moka", stageName: "Moka", colorHex: "#FFD9A8" },
  { slug: "wonhee", stageName: "Wonhee", colorHex: "#A8EBD9" },
  { slug: "iroha", stageName: "Iroha", colorHex: "#E0C4FF" },
];

// Sizes cycle through every orientation: tall 4:5, square, wide 16:10, tall 3:4, tall 2:3, wide 5:4.
const SIZES: [number, number][] = [
  [800, 1000],
  [1000, 1000],
  [1200, 750],
  [750, 1000],
  [800, 1200],
  [1000, 800],
];

/** An inline SVG gradient standing in for a photo. */
function sampleSvg(
  colors: Era["colors"],
  i: number,
  width: number,
  height: number,
  label: string,
): string {
  const [a, b, c] = [0, 1, 2].map((k) => colors[(i + k) % 3]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs><linearGradient id="g" gradientTransform="rotate(${((i * 37) % 120) + 20} .5 .5)"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${width * 0.5}" cy="${height * 0.4}" r="${Math.min(width, height) * 0.16}" fill="#1e1b3a" fill-opacity=".14"/><text x="50%" y="${height * 0.9}" font-family="sans-serif" font-size="${Math.min(width, height) * 0.06}" font-weight="700" text-anchor="middle" fill="#1e1b3a" fill-opacity=".55">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function build(): PhotoItem[] {
  let n = 0;
  return ERAS.flatMap((era, k) =>
    Array.from({ length: era.n }, (_, i): PhotoItem => {
      n += 1;
      const [width, height] = SIZES[(i + k * 2) % SIZES.length];
      const label = `Sample photo ${n}`;
      // Iroha is not in any photo of the first era, so member + era can show the "no photos match" state.
      const pool =
        k === 0 ? MEMBERS.filter((m) => m.slug !== "iroha") : MEMBERS;
      const pick = (j: number) => pool[j % pool.length].slug;
      const members =
        i % 6 === 0
          ? pool.map((m) => m.slug)
          : i % 4 === 1
            ? [pick(i + k), pick(i + k + 2)]
            : [pick(i + k)];
      return {
        id: `sample-${String(n).padStart(2, "0")}`,
        url: sampleSvg(era.colors, i + k, width, height, label),
        width,
        height,
        // Some photos have only a caption and a few have neither, to show the label fallbacks.
        alt: i % 4 === 0 || i % 9 === 8 ? null : `${label} from ${era.title}`,
        caption: i % 4 === 0 ? `Sample caption ${n}` : null,
        credit: i % 5 === 3 ? "Sample credit (press kit)" : "Sample credit",
        sourceUrl:
          n % 2 === 0 ? `https://example.com/sample-source/${n}` : null,
        kind: PHOTO_KINDS[(i + k) % PHOTO_KINDS.length],
        takenOn: `${era.releaseDate.slice(0, 8)}${String(1 + ((i * 3) % 27)).padStart(2, "0")}`,
        albumSlug: era.slug,
        memberSlugs: members,
      };
    }),
  );
}

export const SAMPLE_PHOTOS: PhotoItem[] = build();

export function sampleFilters(): PhotoFilters {
  const count = (test: (p: PhotoItem) => boolean) =>
    SAMPLE_PHOTOS.filter(test).length;
  return {
    total: SAMPLE_PHOTOS.length,
    albums: ERAS.map((era) => ({
      slug: era.slug,
      title: era.title,
      albumType: era.albumType,
      releaseDate: era.releaseDate,
      themeFrom: era.themeFrom,
      themeTo: era.themeTo,
      count: count((p) => p.albumSlug === era.slug),
    })),
    members: MEMBERS.map((m) => ({
      ...m,
      count: count((p) => p.memberSlugs.includes(m.slug)),
    })),
  };
}

/** The same contract as /api/photos over the sample list. The cursor is just an offset here. */
export function samplePage({
  album,
  member,
  cursor,
  limit,
}: PhotoQuery): PhotosPage {
  const all = SAMPLE_PHOTOS.filter(
    (p) =>
      (!album || p.albumSlug === album) &&
      (!member || p.memberSlugs.includes(member)),
  );
  const start = cursor ? Number(cursor.replace("offset:", "")) || 0 : 0;
  const items = all.slice(start, start + limit);
  const end = start + items.length;
  return { items, nextCursor: end < all.length ? `offset:${end}` : null };
}
