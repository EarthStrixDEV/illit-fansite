"use client";

import Image from "next/image";
import { useRef, useState, type PointerEvent } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";

type Props = {
  name: string;
  nativeName?: string;
  /** Back face and gradient color. */
  color: string;
  image?: { src: string; alt: string };
  /** Lines on the back, such as birth date, nationality, one fact. */
  details: string[];
  /** For example "Holo". Read by screen readers only. */
  rarity?: string;
  defaultFlipped?: boolean;
};

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** Photocard: ±15° tilt that follows the mouse, a holo foil that slides with it, and a click-to-flip back. */
export function TiltCard({
  name,
  nativeName,
  color,
  image,
  details,
  rarity,
  defaultFlipped = false,
}: Props) {
  const reduced = useReducedMotion();
  const [pointer, setPointer] = useState<{ px: number; py: number } | null>(
    null,
  );
  const [flipped, setFlipped] = useState(defaultFlipped);
  const lockUntil = useRef(0);

  const tilt = reduced ? null : pointer;
  const rotateX = tilt ? (0.5 - tilt.py) * 30 : 0;
  const rotateY = (tilt ? (tilt.px - 0.5) * 30 : 0) + (flipped ? 180 : 0);
  const foilOpacity = tilt
    ? 0.3 + Math.hypot(tilt.px - 0.5, tilt.py - 0.5)
    : 0.15;

  function onPointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (reduced || e.pointerType !== "mouse" || Date.now() < lockUntil.current)
      return;
    const box = e.currentTarget.getBoundingClientRect();
    setPointer({
      px: clamp01((e.clientX - box.left) / box.width),
      py: clamp01((e.clientY - box.top) / box.height),
    });
  }

  function flip() {
    // Ignore tilt for a moment so the card does not jitter while it turns.
    lockUntil.current = Date.now() + 700;
    setFlipped((f) => !f);
    setPointer(null);
  }

  const label = `${name} photocard${rarity ? ` (${rarity})` : ""}. ${flipped ? details.join(". ") : "Flip for quick facts"}`;

  return (
    <button
      type="button"
      className="photocard"
      aria-label={label}
      aria-pressed={flipped}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setPointer(null)}
      onClick={flip}
    >
      <span className="photocard-stage">
        <span
          className="relative block aspect-[3/4]"
          style={{
            transformStyle: "preserve-3d",
            transform: `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`,
            transition: tilt
              ? "transform 120ms ease-out"
              : "transform 650ms var(--spring)",
          }}
        >
          <span
            className="photocard-face shadow-[0_16px_30px_rgba(30,27,58,0.15)]"
            style={{
              background: `linear-gradient(160deg, ${color}, #F6F8FF 125%)`,
            }}
          >
            {image && (
              <Image
                src={image.src}
                alt={image.alt}
                fill
                sizes="(max-width: 640px) 200px, 220px"
                className="object-cover"
              />
            )}
            <span
              className="absolute inset-0 block"
              style={{
                background:
                  "linear-gradient(115deg, transparent 20%, rgba(255,79,154,.55) 38%, rgba(77,124,255,.55) 50%, rgba(139,232,212,.55) 62%, transparent 78%)",
                backgroundSize: "260% 260%",
                backgroundPosition: `${(tilt ? tilt.px * 100 : 50).toFixed(1)}% ${(tilt ? tilt.py * 100 : 30).toFixed(1)}%`,
                mixBlendMode: "color-dodge",
                opacity: foilOpacity,
              }}
            />
            <span className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-[#1e1b3a]/65 to-transparent px-3.5 pt-9 pb-3 text-white">
              <span className="font-display text-2xl font-extrabold">
                {name}
              </span>
              {nativeName && (
                <span className="text-[13px] opacity-90">{nativeName}</span>
              )}
            </span>
          </span>
          <span
            className="photocard-face flex flex-col justify-between px-4 py-[18px] text-[#1e1b3a]"
            style={{ background: color, transform: "rotateY(180deg)" }}
          >
            <span className="block -rotate-6 font-signature text-[44px] leading-none">
              {name}
            </span>
            <span className="flex flex-col gap-2 text-[13px] leading-[1.45]">
              {details.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </span>
          </span>
        </span>
      </span>
    </button>
  );
}
