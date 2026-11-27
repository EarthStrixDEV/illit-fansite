"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * A cover that fills its parent. If the image fails to load it renders nothing, so the parent's gradient shows
 * instead of a broken-image icon. `key` the component by `src` so a new cover gets a fresh chance.
 */
export function CoverImage({
  src,
  alt,
  sizes,
  priority = false,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      className="object-cover"
      onError={() => setFailed(true)}
    />
  );
}
