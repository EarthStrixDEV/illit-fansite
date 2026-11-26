import Image from "next/image";
import { cx } from "@/lib/cx";
import type { MusicAlbum } from "@/lib/music/public-types";
import { albumGradient } from "@/lib/music/public-view";

/**
 * The licensed cover, or the album era gradient when there is none. The caller positions it (next/image fill needs a positioned box) and shows the credit,
 * next to the image, so every place that uses a cover decides where it fits.
 */
export function Cover({
  album,
  sizes,
  priority = false,
  className,
}: {
  album: Pick<MusicAlbum, "cover" | "themeFrom" | "themeTo">;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cx("block overflow-hidden", className)}
      style={{ background: albumGradient(album) }}
    >
      {album.cover && (
        <Image
          src={album.cover.url}
          alt={album.cover.alt}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover"
        />
      )}
    </span>
  );
}
