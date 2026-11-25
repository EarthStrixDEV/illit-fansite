"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { ChevronLeft, ChevronRight } from "./icons";
import { IconButton } from "./IconButton";

export type Slide = {
  id: string;
  /** Used for the dot's accessible name. */
  label: string;
  content: ReactNode;
  /** Small sticker card at the bottom left while this slide is showing. */
  caption?: ReactNode;
};

type Props = { title: string; slides: Slide[]; intervalMs?: number };

/** Fading carousel. Autoplays every 4.5s, pauses on hover or focus, and never autoplays under reduced motion. */
export function Carousel({ title, slides, intervalMs = 4500 }: Props) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const autoplay = !reduced && !hovered && !focused && slides.length > 1;

  useEffect(() => {
    if (!autoplay) return;
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % slides.length),
      intervalMs,
    );
    return () => clearInterval(timer);
  }, [autoplay, slides.length, intervalMs]);

  const go = (i: number) => setIndex((i + slides.length) % slides.length);
  const active = slides[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label={title}
      className="py-10"
    >
      <div className="mx-auto mb-5 flex max-w-[1200px] flex-wrap items-end justify-between gap-4 px-6">
        <h2 className="font-display text-[52px] font-extrabold tracking-[-0.02em]">
          {title}
        </h2>
        <span className="text-[15px] text-muted">
          {index + 1} / {slides.length} · pauses on hover
        </span>
      </div>
      <div
        className="relative aspect-[4/5] max-h-[720px] w-full overflow-hidden bg-[#1e1b3a] md:aspect-video"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <div aria-live={autoplay ? "off" : "polite"}>
          {slides.map((slide, i) => (
            <div
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}`}
              inert={i !== index}
              className="absolute inset-0 overflow-hidden transition-opacity duration-700"
              style={{ opacity: i === index ? 1 : 0 }}
            >
              <div
                className="absolute inset-0"
                style={
                  i === index
                    ? { animation: "kenburns 7s ease-out both" }
                    : undefined
                }
              >
                {slide.content}
              </div>
            </div>
          ))}
        </div>
        {active.caption && (
          <div className="sticker-card absolute bottom-7 left-[max(24px,calc(50%-576px))] -rotate-[1.5deg] px-[18px] py-3">
            {active.caption}
          </div>
        )}
        <IconButton
          label="Previous"
          onClick={() => go(index - 1)}
          className="absolute top-1/2 left-6 -mt-[22px]"
        >
          <ChevronLeft />
        </IconButton>
        <IconButton
          label="Next"
          onClick={() => go(index + 1)}
          className="absolute top-1/2 right-6 -mt-[22px]"
        >
          <ChevronRight />
        </IconButton>
      </div>
      <div className="mt-2 flex justify-center gap-0.5">
        {slides.map((slide, i) => (
          <button
            key={slide.id}
            type="button"
            className="dot-hit"
            aria-label={`Go to ${slide.label}`}
            aria-current={i === index}
            onClick={() => go(i)}
          >
            <span className="dot" data-active={i === index} />
          </button>
        ))}
      </div>
    </section>
  );
}
