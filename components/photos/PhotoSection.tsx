import { LinkButton } from "@/components/ui/Button";
import type { PhotoItem } from "@/lib/photos/public-types";
import {
  albumTitleGradient,
  cellStyle,
  sectionKicker,
  type PhotoSection as Section,
} from "@/lib/photos/public-view";
import type { PhotoLayout } from "@/lib/photos/types";
import { PhotoCell } from "./PhotoCell";

/** One era: its header (swatch, kind and date, title, photo count, Listen link) and its photos in the chosen layout. */
export function PhotoSection({
  section,
  layout,
  onOpen,
}: {
  section: Section;
  layout: PhotoLayout;
  onOpen: (scope: string, id: string) => void;
}) {
  const { album, items } = section;
  const gradient = albumTitleGradient(album);
  const headingId = `photo-era-${section.key}`;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-5 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className="photo-swatch"
            style={{ backgroundImage: gradient }}
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-[13px] text-muted">
              {sectionKicker(album)}
            </span>
            <h2
              id={headingId}
              className="font-display text-[clamp(28px,4vw,40px)] leading-[1.1] font-extrabold"
            >
              {album?.title ?? "More photos"}
            </h2>
          </span>
        </div>
        <span className="flex items-center gap-3 text-sm text-muted">
          {items.length} {items.length === 1 ? "photo" : "photos"}
          {album && (
            <LinkButton
              href="/music"
              variant="secondary"
              className="photo-listen"
            >
              Listen
            </LinkButton>
          )}
        </span>
      </div>
      <PhotoGrid
        items={items}
        layout={layout}
        gradient={gradient}
        onOpen={(id) => onOpen(section.key, id)}
      />
    </section>
  );
}

/** The photos of one section in a layout. The class names come from `cellStyle`, the shapes from styles/components.css. */
function PhotoGrid({
  items,
  layout,
  gradient,
  onOpen,
}: {
  items: PhotoItem[];
  layout: PhotoLayout;
  gradient: string;
  onOpen: (id: string) => void;
}) {
  return (
    <div className={`photo-${layout}`}>
      {items.map((item, i) => (
        <PhotoCell
          key={item.id}
          item={item}
          position={i + 1}
          layout={layout}
          cell={cellStyle(layout, item, i)}
          gradient={gradient}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
