"use client";

import { PhotoBoard } from "@/components/photos/PhotoBoard";
import type { PhotoFilters, PhotosPage } from "@/lib/photos/public-types";
import type { PhotoView } from "@/lib/photos/public-view";
import { samplePage } from "./sample-data";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The real board with a sample loader in place of /api/photos. It answers after a short pause, like a network
 * call would. With `fail` every load after the first page fails, to show the retry state.
 */
export function PreviewBoard({
  initial,
  filters,
  initialView,
  fail,
}: {
  initial: PhotosPage;
  filters: PhotoFilters;
  initialView: PhotoView;
  fail: boolean;
}) {
  return (
    <PhotoBoard
      initial={initial}
      filters={filters}
      initialView={initialView}
      defaultLayout="mosaic"
      fetchPage={async (query) => {
        await wait(250);
        if (fail) throw new Error("Sample failure");
        return samplePage(query);
      }}
    />
  );
}
