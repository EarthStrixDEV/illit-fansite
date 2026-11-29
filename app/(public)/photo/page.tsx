import type { Metadata } from "next";
import { PhotoBoard } from "@/components/photos/PhotoBoard";
import {
  getFirstPhotos,
  getPhotoFilters,
  getPhotoLayout,
} from "@/lib/photos/public-queries";
import {
  ALL_LAYOUTS_FIRST_LIMIT,
  ENDLESS_PAGE_SIZE,
  viewFromParams,
} from "@/lib/photos/public-view";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const { total } = await getPhotoFilters();
  const count =
    total > 0 ? `${total} ${total === 1 ? "photo" : "photos"}: ` : "";
  return pageMetadata({
    title: "Photos",
    path: "/photo",
    description: `${count}ILLIT's concept photos, teasers and stage shots grouped by era, in five layouts. Every photo shows its credit and links to its source. An unofficial fan site.`,
  });
}

/**
 * The reads are cached and tagged (a photo, member, release or setting save refreshes them); `searchParams` picks
 * the layout and filters, so the HTML itself is rendered per request from that cached data.
 */
export default async function PhotoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const [filters, defaultLayout] = await Promise.all([
    getPhotoFilters(),
    getPhotoLayout(),
  ]);
  const view = viewFromParams(params, filters, defaultLayout);
  // The endless layout starts with one page; the others show everything, so they start with as much as fits.
  const initial = await getFirstPhotos(
    view.album,
    view.member,
    view.layout === "endless" ? ENDLESS_PAGE_SIZE : ALL_LAYOUTS_FIRST_LIMIT,
  );
  return (
    <PhotoBoard
      initial={initial}
      filters={filters}
      initialView={view}
      defaultLayout={defaultLayout}
    />
  );
}
