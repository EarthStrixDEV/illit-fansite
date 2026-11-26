"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * A photo that fills its parent. If the image fails to load it renders nothing, so the parent's era gradient shows
 * instead of a broken-image icon. `key` the component by `src` so a new photo gets a fresh chance.
 */
export function PhotoImage({
  src,
  alt,
  sizes,
  contain = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  contain?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      className={contain ? "object-contain" : "object-cover"}
      onError={() => setFailed(true)}
    />
  );
}
