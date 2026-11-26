import type { CSSProperties } from "react";
import { cx } from "@/lib/cx";
import type { PhotoItem } from "@/lib/photos/public-types";
import {
  kindLabel,
  pad2,
  photoLabel,
  type CellStyle,
} from "@/lib/photos/public-view";
import type { PhotoLayout } from "@/lib/photos/types";
import { PhotoImage } from "./PhotoImage";

const SIZES: Record<PhotoLayout, string> = {
  mosaic: "(max-width: 760px) 50vw, 25vw",
  masonry: "(max-width: 760px) 50vw, 25vw",
  grid: "(max-width: 760px) 50vw, 20vw",
  collage: "(max-width: 760px) 45vw, 230px",
  endless: "(max-width: 760px) 50vw, 25vw",
};

/**
 * One photo as a real button that opens the lightbox. Behind the image sits the era gradient, which shows if the
 * image is missing or fails. Every photo shows its credit.
 */
export function PhotoCell({
  item,
  position,
  layout,
  cell,
  gradient,
  eraTag,
  onOpen,
}: {
  item: PhotoItem;
  /** 1-based position in its section or feed; used for the "Photo N" name and the number badge. */
  position: number;
  layout: PhotoLayout;
  cell: CellStyle;
  gradient: string;
  /** The era's title, shown on the photo in the endless feed. */
  eraTag?: string | null;
  onOpen: (id: string) => void;
}) {
  const label = photoLabel(item, position);
  const kind = kindLabel(item);

  return (
    <button
      type="button"
      className={cx("ph", cell.className)}
      style={{ "--r": cell.rotation ?? undefined } as CSSProperties}
      aria-label={label}
      onClick={() => onOpen(item.id)}
    >
      <span
        className="img"
        style={{ backgroundImage: gradient }}
        aria-hidden="true"
      />
      <span className="ph-pic" aria-hidden="true">
        <PhotoImage
          key={item.url}
          src={item.url}
          alt={label}
          sizes={SIZES[layout]}
        />
      </span>
      {eraTag && <span className="tag">{eraTag}</span>}
      <span className="cap" aria-hidden="true">
        <span>{kind ?? "Photo"}</span>
        <span className="num">{pad2(position)}</span>
      </span>
      <span className="ph-credit" aria-hidden="true">
        Photo: {item.credit}
      </span>
    </button>
  );
}
