import { IconButton } from "@/components/ui/IconButton";
import type {
  PhotoFilterAlbum,
  PhotoFilterMember,
} from "@/lib/photos/public-types";
import {
  PHOTO_LAYOUT_LABEL,
  PHOTO_LAYOUTS,
  type PhotoLayout,
} from "@/lib/photos/types";

// The layout icons from the artboards, one path each.
const LAYOUT_ICON: Record<PhotoLayout, string> = {
  mosaic: "M3 3h10v10H3zM15 3h6v6h-6zM15 11h6v10h-6zM3 15h10v6H3z",
  masonry: "M3 3h5v11H3zM10 3h5v6h-5zM17 3h4v14h-4zM3 16h5v5H3zM10 11h5v10h-5z",
  grid: "M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z",
  collage: "M3.5 6.5l8-2 2 8-8 2zM11 12.5l8.5 1-1 8-8.5-1z",
  endless: "M3 3h8v7H3zM13 3h8v4h-8zM13 9h8v6h-8zM3 12h8v3H3zM8 19l4 2.5 4-2.5",
};

const SHUFFLE_ICON = "M16 4h4v4M4 20L20 4M20 16v4h-4M15 15l5 5M4 4l5 5";

/** Era chips, member chips, the layout buttons and Shuffle, then the live count line. */
export function PhotoToolbar({
  albums,
  members,
  album,
  member,
  layout,
  summary,
  onAlbum,
  onMember,
  onLayout,
  onShuffle,
}: {
  albums: PhotoFilterAlbum[];
  members: PhotoFilterMember[];
  album: string | null;
  member: string | null;
  layout: PhotoLayout;
  /** "12 photos · 3 eras · Mosaic" */
  summary: string;
  onAlbum: (slug: string | null) => void;
  onMember: (slug: string | null) => void;
  onLayout: (layout: PhotoLayout) => void;
  onShuffle: () => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="photo-bar">
        <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-2">
          <div role="group" aria-label="Filter by era" className="photo-chips">
            <button
              type="button"
              className="photo-chip"
              aria-pressed={album === null}
              onClick={() => onAlbum(null)}
            >
              All eras
            </button>
            {albums.map((a) => (
              <button
                key={a.slug}
                type="button"
                className="photo-chip"
                aria-pressed={album === a.slug}
                onClick={() => onAlbum(a.slug)}
              >
                <span
                  aria-hidden="true"
                  className="photo-dot"
                  style={{ background: a.themeTo ?? a.themeFrom ?? "#B8C8FF" }}
                />
                {a.title}
              </button>
            ))}
          </div>
          {members.length > 0 && (
            <div
              role="group"
              aria-label="Filter by member"
              className="photo-chips"
            >
              <button
                type="button"
                className="photo-chip"
                aria-pressed={member === null}
                onClick={() => onMember(null)}
              >
                All members
              </button>
              {members.map((m) => (
                <button
                  key={m.slug}
                  type="button"
                  className="photo-chip"
                  aria-pressed={member === m.slug}
                  onClick={() => onMember(m.slug)}
                >
                  <span
                    aria-hidden="true"
                    className="photo-dot photo-dot-round"
                    style={{ background: m.colorHex }}
                  />
                  {m.stageName}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div role="group" aria-label="Layout" className="photo-layouts">
            {PHOTO_LAYOUTS.map((l) => (
              <button
                key={l}
                type="button"
                className="photo-layout"
                aria-pressed={layout === l}
                aria-label={`${PHOTO_LAYOUT_LABEL[l]} layout`}
                title={PHOTO_LAYOUT_LABEL[l]}
                onClick={() => onLayout(l)}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d={LAYOUT_ICON[l]} />
                </svg>
              </button>
            ))}
          </div>
          <IconButton
            label="Shuffle photos"
            title="Shuffle"
            onClick={onShuffle}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d={SHUFFLE_ICON} />
            </svg>
          </IconButton>
        </div>
      </div>
      <p
        role="status"
        aria-live="polite"
        className="ml-2 text-[13px] text-muted"
      >
        {summary}
      </p>
    </div>
  );
}
