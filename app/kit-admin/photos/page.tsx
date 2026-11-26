import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { MediaLibrary } from "@/components/admin/media/MediaLibrary";
import type { MediaItem } from "@/lib/media/types";

export const metadata = {
  title: "Admin Photo section preview (dev only)",
  robots: { index: false },
};

// Inline SVGs stand in for Blob images so the preview needs no network.
const art = (a: string, b: string, w: number, h: number) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  )}`;

const sample = (
  over: Partial<MediaItem> & Pick<MediaItem, "id" | "path">,
): MediaItem => ({
  url: art("#ff8cc0", "#4d7cff", 1600, 900),
  mimeType: "image/webp",
  width: 1600,
  height: 900,
  alt: "Sticker sheet of stars and hearts on a dotted background",
  credit: "Fan Hub",
  kind: "graphics",
  license: "own",
  sourceUrl: null,
  uploadedBy: null,
  createdAt: "2026-11-01T00:00:00.000Z",
  usageCount: 0,
  needsAttention: false,
  ...over,
});

const ITEMS: MediaItem[] = [
  sample({
    id: "00000000-0000-4000-8000-000000000001",
    path: "media/hero-sticker-sheet-a1b2.webp",
  }),
  sample({
    id: "00000000-0000-4000-8000-000000000002",
    path: "media/cover-bomb-c3d4.webp",
    kind: "covers",
    width: 1000,
    height: 1000,
    url: art("#ffe66d", "#ff8cc0", 1000, 1000),
    alt: "",
    license: "todo",
    credit: "BELIFT LAB press kit",
    usageCount: 0,
    needsAttention: true,
  }),
  sample({
    id: "00000000-0000-4000-8000-000000000003",
    path: "media/member-yunah-e5f6.webp",
    kind: "photos",
    width: 900,
    height: 1200,
    url: art("#ffb3d1", "#b8c8ff", 900, 1200),
    alt: "Yunah on stage",
    license: "todo",
    usageCount: 0,
    needsAttention: true,
  }),
];

/** Dev-only preview of the media screen for the "Add to Photo" section: sample files and a fake user, with the photo, member and release APIs mocked by the test (page.route). 404 in production. */
export default function KitAdminPhotosPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <MediaLibrary initial={{ items: ITEMS, needAttention: 2 }} />
    </AdminShell>
  );
}
