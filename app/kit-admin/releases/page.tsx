import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { ReleasesAdmin } from "@/components/admin/releases/ReleasesAdmin";
import type { AdminAlbumSummary } from "@/lib/music/admin-view";

export const metadata = {
  title: "Admin releases preview (dev only)",
  robots: { index: false },
};

// An inline SVG stands in for a Blob image so the preview needs no network.
const art = (a: string, b: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  )}`;

function release(
  n: number,
  r: Partial<AdminAlbumSummary> &
    Pick<AdminAlbumSummary, "slug" | "title" | "albumType">,
): AdminAlbumSummary {
  return {
    id: `30000000-0000-4000-8000-00000000000${n}`,
    releaseDate: null,
    coverId: null,
    coverUrl: null,
    description: null,
    spotifyUrl: null,
    themeFrom: null,
    themeTo: null,
    tracklistComplete: false,
    status: "draft",
    updatedAt: "2026-11-01T00:00:00.000Z",
    trackCount: 0,
    ...r,
  };
}

const RELEASES: AdminAlbumSummary[] = [
  release(1, {
    slug: "i-got-your-back",
    title: "I Got Your Back",
    albumType: "japanese_single",
    releaseDate: "2026-07-26",
    themeFrom: "#4D7CFF",
    themeTo: "#8BE8D4",
    status: "published",
    trackCount: 1,
    tracklistComplete: true,
  }),
  release(2, {
    slug: "mamihlapinatapai",
    title: "Mamihlapinatapai",
    albumType: "mini_album",
    releaseDate: "2026-04-30",
    coverId: "00000000-0000-4000-8000-0000000000c1",
    coverUrl: art("#8be8d4", "#4d7cff"),
    spotifyUrl: "https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy",
    themeFrom: "#8BE8D4",
    themeTo: "#4D7CFF",
    status: "published",
    trackCount: 3,
  }),
  release(3, {
    slug: "not-cute-anymore",
    title: "Not Cute Anymore",
    albumType: "single_album",
    releaseDate: "2025-11-24",
    themeFrom: "#1E1B3A",
    themeTo: "#4D7CFF",
    status: "published",
    trackCount: 2,
    tracklistComplete: true,
  }),
  release(4, {
    slug: "secret-quest",
    title: "Secret Quest",
    albumType: "collab_ost",
    releaseDate: "2025-11-04",
    themeFrom: "#FFE66D",
    themeTo: "#4D7CFF",
    trackCount: 1,
  }),
  release(5, {
    slug: "moonride",
    title: "Moonride",
    albumType: "promo_single",
    themeFrom: "#2B2440",
    themeTo: "#A8D8FF",
    status: "archived",
    trackCount: 1,
  }),
];

/** Dev-only preview of the Releases screen with sample data and a fake user. 404 in production. */
export default function KitAdminReleasesPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <ReleasesAdmin initial={RELEASES} />
    </AdminShell>
  );
}
