"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";
import { Modal } from "@/components/ui/Modal";
import type { MemberPhoto } from "@/lib/members/public-types";

const DEFAULT_RATIO = { width: 4, height: 5 };

/** Masonry of licensed photos. A click opens a lightbox (a bottom sheet on phones) with arrow-key browsing. */
export function Gallery({
  photos,
  name,
}: {
  photos: MemberPhoto[];
  name: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? null : photos[open];

  const isOpen = open !== null;
  const count = photos.length;
  const step = useCallback(
    (d: number) =>
      setOpen((i) => (i === null ? i : (i + d + count) % count)),
    [count],
  );

  // The modal makes the rest of the page inert, so a window listener only ever sees keys meant for the lightbox,
  // wherever focus is inside it (the close button comes first).
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, step]);

  return (
    <section aria-labelledby="gallery-heading" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="gallery-heading"
          className="font-display text-[40px] leading-tight font-extrabold"
        >
          Gallery
        </h2>
        {photos.length > 0 && (
          <p className="text-[13px] text-muted">
            Click to open · arrow keys to browse
          </p>
        )}
      </div>

      {photos.length === 0 ? (
        <EmptyState>No photos of {name} yet.</EmptyState>
      ) : (
        <ul className="m-0 list-none columns-2 gap-4 p-0 sm:columns-3">
          {photos.map((photo, i) => {
            const { width, height } = photo.image.width &&
              photo.image.height
              ? { width: photo.image.width, height: photo.image.height }
              : DEFAULT_RATIO;
            return (
              <li key={photo.id} className="mb-4 break-inside-avoid">
                <button
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`Open photo ${i + 1} of ${photos.length}${photo.caption ? `: ${photo.caption}` : ""}`}
                  className="relative block w-full cursor-zoom-in overflow-hidden rounded-[18px] border-4 border-white bg-surface p-0 shadow-[0_8px_18px_rgba(30,27,58,0.1)] motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-(--spring) motion-safe:hover:-translate-y-0.5 motion-safe:hover:-rotate-1"
                  style={{ aspectRatio: `${width} / ${height}` }}
                >
                  <Image
                    src={photo.image.url}
                    alt={photo.image.alt}
                    fill
                    sizes="(max-width: 640px) 50vw, 33vw"
                    className="object-cover"
                  />
                  <Chip
                    tone="white"
                    className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] text-xs"
                  >
                    <span className="truncate">
                      Photo: {photo.image.credit}
                    </span>
                  </Chip>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={open !== null}
        onClose={() => setOpen(null)}
        title={`${name} · photo ${(open ?? 0) + 1} of ${photos.length}`}
      >
        {current && (
          <div className="flex flex-col items-center gap-4">
            <Image
              src={current.image.url}
              alt={current.image.alt}
              width={current.image.width ?? 1200}
              height={current.image.height ?? 1500}
              sizes="(max-width: 640px) 100vw, 672px"
              className="h-auto max-h-[60dvh] w-auto max-w-full rounded-2xl border-4 border-white object-contain"
            />
            <div className="flex flex-col items-center gap-1 text-center">
              {current.caption && <p>{current.caption}</p>}
              <p className="text-sm text-muted">
                Photo: {current.image.credit}
              </p>
            </div>
            {photos.length > 1 && (
              <div className="flex items-center gap-4">
                <IconButton label="Previous photo" onClick={() => step(-1)}>
                  <ChevronLeft />
                </IconButton>
                <span className="text-sm tabular-nums">
                  {(open ?? 0) + 1} / {photos.length}
                </span>
                <IconButton label="Next photo" onClick={() => step(1)}>
                  <ChevronRight />
                </IconButton>
              </div>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
