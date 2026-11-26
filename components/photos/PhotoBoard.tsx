"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Star } from "@/components/ui/icons";
import type {
  PhotoFetcher,
  PhotoFilters,
  PhotosPage,
} from "@/lib/photos/public-types";
import {
  albumTitleGradient,
  cellStyle,
  groupByAlbum,
  knownEras,
  knownTotal,
  pageSizeFor,
  shuffled,
  summaryLine,
  viewToSearch,
  type PhotoView,
} from "@/lib/photos/public-view";
import type { PhotoLayout } from "@/lib/photos/types";
import { fetchPhotosFromApi } from "./api-client";
import { PhotoCell } from "./PhotoCell";
import { PhotoLightbox } from "./PhotoLightbox";
import { PhotoSection } from "./PhotoSection";
import { PhotoToolbar } from "./PhotoToolbar";

type Feed = { items: PhotosPage["items"]; next: string | null };
type Phase = "idle" | "loading" | "error";

/**
 * The whole /photo page body. The first page, the filter options and the starting view come from the server through
 * props; `fetchPage` loads the rest (the site uses /api/photos, the dev preview passes a sample loader).
 *
 * The four grouped layouts show every photo, so they keep loading pages until the list is complete. The endless layout
 * loads a page when its sentinel scrolls into view, and has a Load more button for keyboards and browsers without
 * IntersectionObserver. The layout and both filters live in the URL (`?layout=&album=&member=`).
 */
export function PhotoBoard({
  initial,
  filters,
  initialView,
  defaultLayout,
  fetchPage = fetchPhotosFromApi,
}: {
  initial: PhotosPage;
  filters: PhotoFilters;
  initialView: PhotoView;
  /** The site's default layout (`site_settings.photo_layout`): it is the one left out of the URL. */
  defaultLayout: PhotoLayout;
  fetchPage?: PhotoFetcher;
}) {
  const [view, setView] = useState(initialView);
  const [feed, setFeed] = useState<Feed>({
    items: initial.items,
    next: initial.nextCursor,
  });
  const [phase, setPhase] = useState<Phase>("idle");
  const [open, setOpen] = useState<{ scope: string; id: string } | null>(null);
  // Bumps when the filters change, so a late answer for the old filters is dropped and never mixed in.
  const run = useRef(0);
  const inflight = useRef<number | null>(null);
  // The layout as of now, for a load that is already running when the layout changes.
  const layoutNow = useRef(initialView.layout);
  const sentinel = useRef<HTMLDivElement>(null);

  const { layout, album, member } = view;
  const endless = layout === "endless";

  /**
   * Loads from `cursor` (null: the first page) for the filters of `v` and appends the photos to the feed. In the
   * grouped layouts it keeps going until the list is complete; in the endless layout it loads one page.
   */
  const loadPages = useCallback(
    async (v: Pick<PhotoView, "album" | "member">, from: string | null) => {
      const mine = run.current;
      if (inflight.current === mine) return;
      inflight.current = mine;
      setPhase("loading");
      try {
        let cursor = from;
        do {
          const page = await fetchPage({
            album: v.album,
            member: v.member,
            cursor,
            limit: pageSizeFor(layoutNow.current),
          });
          if (mine !== run.current) return;
          cursor = page.nextCursor;
          setFeed((f) => ({
            items: [...f.items, ...page.items],
            next: page.nextCursor,
          }));
        } while (cursor !== null && layoutNow.current !== "endless");
        setPhase("idle");
      } catch {
        if (mine === run.current) setPhase("error");
      } finally {
        if (inflight.current === mine) inflight.current = null;
      }
    },
    [fetchPage],
  );

  const syncUrl = (next: PhotoView) => {
    const url = new URL(window.location.href);
    url.search = viewToSearch(next, defaultLayout);
    window.history.replaceState(window.history.state, "", url);
  };

  const changeLayout = (next: PhotoLayout) => {
    const nextView = { ...view, layout: next };
    layoutNow.current = next;
    setView(nextView);
    syncUrl(nextView);
    // The grouped layouts show everything, so a feed that stopped early (the endless layout) is completed.
    if (next !== "endless" && feed.next !== null && phase !== "error")
      void loadPages(nextView, feed.next);
  };

  const changeFilters = (
    patch: Partial<Pick<PhotoView, "album" | "member">>,
  ) => {
    const nextView = { ...view, ...patch };
    run.current += 1;
    setView(nextView);
    setFeed({ items: [], next: null });
    syncUrl(nextView);
    void loadPages(nextView, null);
  };

  // The endless feed loads the next page when its sentinel is near the viewport. Observing again after every page
  // makes a sentinel that is still in view (a short page, a tall window) load the following one.
  useEffect(() => {
    const el = sentinel.current;
    if (
      !endless ||
      !el ||
      feed.next === null ||
      phase !== "idle" ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting))
          void loadPages({ album, member }, feed.next);
      },
      { rootMargin: "0px 0px 240px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [endless, album, member, feed.next, feed.items.length, phase, loadPages]);

  const sections = useMemo(
    () => groupByAlbum(feed.items, filters.albums),
    [feed.items, filters.albums],
  );
  const gradients = useMemo(
    () => new Map(filters.albums.map((a) => [a.slug, albumTitleGradient(a)])),
    [filters.albums],
  );
  const titles = useMemo(
    () => new Map(filters.albums.map((a) => [a.slug, a.title])),
    [filters.albums],
  );
  const neutral = albumTitleGradient(null);

  const loading = phase === "loading";
  const total = knownTotal(filters, view);
  const eras =
    knownEras(filters, view) ?? sections.filter((s) => s.album).length;
  const summary =
    total !== null || !loading
      ? summaryLine(total ?? feed.items.length, eras, layout)
      : "Loading photos…";

  const nothingAtAll =
    filters.total === 0 && feed.items.length === 0 && !album && !member;
  const noMatches = !nothingAtAll && feed.items.length === 0 && !loading;

  // The lightbox steps through the section it was opened from, or the whole feed in the endless layout.
  const openSection = open
    ? sections.find((s) => s.key === open.scope)
    : undefined;
  const lightboxItems = endless ? feed.items : (openSection?.items ?? []);
  const lightboxGradient = openSection
    ? albumTitleGradient(openSection.album)
    : neutral;

  const resetFilters = () => changeFilters({ album: null, member: null });

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="flex flex-col gap-7">
        <header className="relative flex flex-col gap-3">
          <Star
            size={72}
            fill="#FFE66D"
            className="absolute top-0 right-[4%] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
          />
          <h1 className="font-display text-[clamp(48px,7vw,88px)] leading-[0.95] font-black tracking-[-0.03em]">
            The{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              photos
            </span>
          </h1>
          <p className="max-w-[60ch] text-[17px] leading-relaxed text-muted">
            Concept photos, teasers and stage shots, grouped by era. Pick a
            layout, shuffle the photos, or open any photo full screen. Every
            photo shows its credit.
          </p>
        </header>

        {nothingAtAll ? (
          <EmptyState>
            No photos yet. Check back after the next release.
          </EmptyState>
        ) : (
          <>
            <PhotoToolbar
              albums={filters.albums}
              members={filters.members}
              album={album}
              member={member}
              layout={layout}
              summary={summary}
              onAlbum={(slug) => changeFilters({ album: slug })}
              onMember={(slug) => changeFilters({ member: slug })}
              onLayout={changeLayout}
              onShuffle={() =>
                setFeed((f) => ({
                  ...f,
                  items: shuffled(f.items, Math.random),
                }))
              }
            />

            {noMatches && (
              <EmptyState
                action={
                  <Button variant="secondary" onClick={resetFilters}>
                    Show everything
                  </Button>
                }
              >
                No photos match these filters.
              </EmptyState>
            )}

            {feed.items.length === 0 && loading && (
              <div
                role="status"
                aria-label="Loading photos"
                className="photo-mosaic"
              >
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <Skeleton key={i} className={i === 0 ? "s2" : "s3"} />
                ))}
              </div>
            )}

            {!endless &&
              sections.map((section) => (
                <PhotoSection
                  key={`${section.key}-${layout}`}
                  section={section}
                  layout={layout}
                  onOpen={(scope, id) => setOpen({ scope, id })}
                />
              ))}

            {endless && feed.items.length > 0 && (
              <section aria-label="All photos" className="flex flex-col gap-5">
                <div className="photo-mosaic photo-endless">
                  {feed.items.map((item, i) => (
                    <PhotoCell
                      key={item.id}
                      item={item}
                      position={i + 1}
                      layout="endless"
                      cell={cellStyle("endless", item, i)}
                      gradient={
                        (item.albumSlug && gradients.get(item.albumSlug)) ||
                        neutral
                      }
                      eraTag={item.albumSlug && titles.get(item.albumSlug)}
                      onOpen={(id) => setOpen({ scope: "feed", id })}
                    />
                  ))}
                </div>
              </section>
            )}

            <div
              ref={sentinel}
              className="flex min-h-12 flex-col items-center gap-3 py-2"
            >
              {loading && feed.items.length > 0 && (
                <p
                  role="status"
                  className="flex flex-col items-center gap-2 text-sm text-muted"
                >
                  <span className="photo-bounce" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                  Loading more photos…
                </p>
              )}
              {phase === "error" && (
                <div
                  role="alert"
                  className="flex flex-col items-center gap-3 text-center text-sm"
                >
                  <p>
                    Couldn’t load photos. Check your connection and try again.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() => void loadPages(view, feed.next)}
                  >
                    Try again
                  </Button>
                </div>
              )}
              {feed.next !== null && phase === "idle" && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => void loadPages(view, feed.next)}
                  >
                    Load more
                  </Button>
                  <span className="text-[13px] text-muted">
                    Showing {feed.items.length}
                    {total !== null ? ` of ${total}` : ""}
                  </span>
                </>
              )}
              {endless &&
                feed.next === null &&
                phase === "idle" &&
                feed.items.length > 0 && (
                  <div className="photo-end">
                    <span className="font-display text-2xl font-semibold">
                      That’s every photo so far
                    </span>
                    <span className="text-sm text-muted">
                      {feed.items.length}{" "}
                      {feed.items.length === 1 ? "photo" : "photos"}. New ones
                      show up here after each release.
                    </span>
                    <Button
                      variant="secondary"
                      onClick={() => window.scrollTo({ top: 0 })}
                    >
                      Back to top
                    </Button>
                  </div>
                )}
            </div>
          </>
        )}
      </div>

      <PhotoLightbox
        items={lightboxItems}
        openId={open?.id ?? null}
        title={
          endless ? "All photos" : (openSection?.album?.title ?? "More photos")
        }
        groupLabel={endless ? "Photos in the feed" : "Photos in this era"}
        gradient={lightboxGradient}
        members={filters.members}
        onSelect={(id) => setOpen((o) => (o ? { ...o, id } : o))}
        onClose={() => setOpen(null)}
      />
    </div>
  );
}
