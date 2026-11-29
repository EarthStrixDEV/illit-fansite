import { formatDate } from "@/lib/members/public-view";
import type { MusicAlbum } from "@/lib/music/public-types";
import { albumGradient, eraDot } from "@/lib/music/public-view";

/** Dated releases, oldest first, each in its era colors. */
export function EraTimeline({ albums }: { albums: MusicAlbum[] }) {
  if (albums.length === 0) return null;
  return (
    <section aria-labelledby="eras-heading">
      <h2
        id="eras-heading"
        className="mb-4 font-display text-[clamp(30px,4vw,40px)] font-extrabold"
      >
        Era timeline
      </h2>
      {/* Scrolls sideways and holds no links, so it takes focus itself and keyboard users can scroll it. */}
      <ol
        role="list"
        className="music-scroll"
        tabIndex={0}
        aria-label="Era timeline"
      >
        {albums.map((album) => (
          <li
            key={album.slug}
            className="flex w-[210px] flex-none flex-col gap-2.5"
          >
            <div className="flex items-center gap-2" aria-hidden="true">
              <span
                className="block size-4 rotate-45 rounded-[5px] border-[3px] border-ink"
                style={{ background: eraDot(album) }}
              />
              <span className="block h-[3px] flex-1 bg-line" />
            </div>
            <div
              aria-hidden="true"
              className="aspect-[4/5] rounded-[18px] border-[5px] border-white"
              style={{ background: albumGradient(album) }}
            />
            <span className="text-[13px] text-muted">
              {formatDate(album.releaseDate)}
            </span>
            <span className="-mt-1.5 font-display text-xl font-extrabold [overflow-wrap:anywhere]">
              {album.title}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
