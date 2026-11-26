import { notFound } from "next/navigation";
import {
  ALL_LAYOUTS_FIRST_LIMIT,
  ENDLESS_PAGE_SIZE,
  viewFromParams,
} from "@/lib/photos/public-view";
import { PreviewBoard } from "./PreviewBoard";
import { sampleFilters, samplePage } from "./sample-data";

export const metadata = { title: "Photos preview", robots: { index: false } };

/**
 * Dev-only preview of /photo with ~40 sample photos and a sample loader instead of /api/photos.
 * `?layout=`, `?album=` and `?member=` work as on the real page. `?empty=1` shows the page with no photos;
 * `?fail=1` makes every load after the first page fail.
 */
export default async function KitPhotoPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (process.env.NODE_ENV === "production") notFound();
  const params = await searchParams;
  const empty = params.empty === "1";
  const filters = empty
    ? { members: [], albums: [], total: 0 }
    : sampleFilters();
  const view = viewFromParams(params, filters, "mosaic");
  const initial = empty
    ? { items: [], nextCursor: null }
    : samplePage({
        album: view.album,
        member: view.member,
        cursor: null,
        limit:
          view.layout === "endless"
            ? ENDLESS_PAGE_SIZE
            : ALL_LAYOUTS_FIRST_LIMIT,
      });
  return (
    <PreviewBoard
      initial={initial}
      filters={filters}
      initialView={view}
      fail={params.fail === "1"}
    />
  );
}
