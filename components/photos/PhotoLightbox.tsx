"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { Chip } from "@/components/ui/Chip";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";
import { Modal } from "@/components/ui/Modal";
import { formatDate } from "@/lib/members/public-view";
import type { PhotoFilterMember, PhotoItem } from "@/lib/photos/public-types";
import {
  kindLabel,
  lightboxNeighbours,
  photoLabel,
} from "@/lib/photos/public-view";
import { PhotoImage } from "./PhotoImage";

/**
 * The photo large in its own shape (a Modal: centered on desktop, a bottom sheet on phones) with previous and next,
 * arrow keys, a thumbnail strip, the details, and always the credit, plus a source link when there is one.
 * Escape closes it and the browser returns focus to the photo that opened it.
 */
export function PhotoLightbox({
  items,
  openId,
  title,
  groupLabel,
  gradient,
  members,
  onSelect,
  onClose,
}: {
  /** The photos it steps through: the section it was opened from, or the whole feed. */
  items: PhotoItem[];
  openId: string | null;
  title: string;
  groupLabel: string;
  gradient: string;
  members: PhotoFilterMember[];
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const index = openId ? items.findIndex((i) => i.id === openId) : -1;
  const open = index >= 0;
  const current = open ? items[index] : null;
  const { prev, next } = lightboxNeighbours(items.length, index);

  // The modal makes the rest of the page inert, so a window listener only sees keys meant for the lightbox.
  useEffect(() => {
    if (!open) return;
    const go = (to: number) => onSelect(items[to].id);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(prev);
      else if (e.key === "ArrowRight") go(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, items, prev, next, onSelect]);

  const thumbs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    thumbs.current
      ?.querySelector<HTMLElement>("[aria-pressed='true']")
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [openId]);

  const label = current ? photoLabel(current, index + 1) : "";
  const who = current
    ? current.memberSlugs.flatMap((slug) => {
        const m = members.find((x) => x.slug === slug);
        return m ? [m] : [];
      })
    : [];
  const width = current?.width ?? 1200;
  const height = current?.height ?? 1200;

  return (
    <Modal open={open} onClose={onClose} title={title} className="photo-lb">
      {current && (
        <div className="flex flex-col items-center gap-4">
          <div className="photo-lb-stage">
            {items.length > 1 && (
              <IconButton
                label="Previous photo"
                onClick={() => onSelect(items[prev].id)}
              >
                <ChevronLeft />
              </IconButton>
            )}
            <figure className="photo-lb-fig">
              <div
                key={current.id}
                className="photo-lb-frame"
                style={
                  {
                    aspectRatio: `${width} / ${height}`,
                    "--ratio": width / height,
                    backgroundImage: gradient,
                  } as CSSProperties
                }
              >
                <PhotoImage
                  key={current.url}
                  src={current.url}
                  alt={label}
                  sizes="(max-width: 640px) 100vw, 640px"
                  contain
                />
              </div>
              <figcaption className="flex flex-col items-center gap-2 text-center">
                {current.caption && <p>{current.caption}</p>}
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {kindLabel(current) && (
                    <Chip tone="butter">{kindLabel(current)}</Chip>
                  )}
                  {who.map((m) => (
                    <Chip key={m.slug} tone="sky">
                      <span
                        aria-hidden="true"
                        className="photo-dot photo-dot-round"
                        style={{ background: m.colorHex }}
                      />
                      {m.stageName}
                    </Chip>
                  ))}
                  {formatDate(current.takenOn) && (
                    <Chip tone="white">{formatDate(current.takenOn)}</Chip>
                  )}
                </div>
                <p className="text-sm text-muted">
                  Photo: {current.credit}
                  {current.sourceUrl && (
                    <>
                      {" · "}
                      <a
                        href={current.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="photo-source"
                      >
                        Source
                      </a>
                    </>
                  )}
                </p>
                <p className="text-sm text-muted tabular-nums">
                  {index + 1} / {items.length}
                </p>
              </figcaption>
            </figure>
            {items.length > 1 && (
              <IconButton
                label="Next photo"
                onClick={() => onSelect(items[next].id)}
              >
                <ChevronRight />
              </IconButton>
            )}
          </div>
          {items.length > 1 && (
            <div
              ref={thumbs}
              role="group"
              aria-label={groupLabel}
              className="photo-thumbs"
            >
              {items.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  className="photo-thumb"
                  aria-pressed={i === index}
                  aria-label={photoLabel(item, i + 1)}
                  style={{ backgroundImage: gradient }}
                  onClick={() => onSelect(item.id)}
                >
                  <PhotoImage
                    key={item.url}
                    src={item.url}
                    alt=""
                    sizes="56px"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
