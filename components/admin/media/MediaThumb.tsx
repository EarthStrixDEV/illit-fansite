import { isModelMime, type MediaItem } from "@/lib/media/types";
import { orientation } from "@/lib/media/view";

type Props = {
  item: Pick<MediaItem, "url" | "mimeType" | "width" | "height">;
  /** Alt text of an image; a model has no picture to describe. */
  alt?: string;
};

/** The picture of a library file. A .glb has nothing to load as an image, so it gets a 3D cube. */
export function MediaThumb({ item, alt = "" }: Props) {
  if (isModelMime(item.mimeType))
    return (
      <span className="adm-thumb adm-ratio-sq" role="img" aria-label="3D model">
        <svg
          width="44"
          height="44"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5L12 2.5z" />
          <path d="M3.5 7.25L12 12l8.5-4.75M12 12v9.5" />
        </svg>
      </span>
    );
  return (
    <span
      className={`adm-thumb adm-ratio-${orientation(item.width, item.height)}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN */}
      <img src={item.url} alt={alt} loading="lazy" />
    </span>
  );
}
