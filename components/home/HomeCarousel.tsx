import Image from "next/image";
import { Carousel, type Slide } from "@/components/ui/Carousel";
import { LinkButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import type { EraSlide, HeroSlide, HomeCarousel } from "@/lib/home/types";
import { eraCaption } from "@/lib/home/view";

const isExternal = (url: string) => !url.startsWith("/");

function heroSlide(slide: HeroSlide, index: number): Slide {
  const label = slide.headline ?? `Highlight ${index + 1}`;
  const hasCaption = slide.headline || slide.subline || slide.ctaUrl;
  return {
    id: slide.id,
    label,
    content: (
      <>
        <Image
          src={slide.image.url}
          alt={slide.image.alt}
          fill
          sizes="100vw"
          // Below the hero on phone and desktop, so it must not compete with the hero's own images and fonts.
          className="object-cover"
        />
        <Chip
          tone="white"
          className="absolute top-6 right-6 max-w-[calc(100%-3rem)] text-xs"
        >
          <span className="truncate">Photo: {slide.image.credit}</span>
        </Chip>
      </>
    ),
    caption: hasCaption ? (
      <div className="flex max-w-[min(420px,calc(100vw-96px))] flex-col gap-1">
        {slide.headline && (
          <span className="font-display text-[22px] leading-tight font-extrabold">
            {slide.headline}
          </span>
        )}
        {slide.subline && (
          <span className="text-[13px] text-muted">{slide.subline}</span>
        )}
        {slide.ctaUrl && slide.ctaLabel && (
          <LinkButton
            href={slide.ctaUrl}
            target={isExternal(slide.ctaUrl) ? "_blank" : undefined}
            className="mt-2 self-start"
          >
            {slide.ctaLabel}
            {isExternal(slide.ctaUrl) && (
              <span className="sr-only"> (opens in a new tab)</span>
            )}
          </LinkButton>
        )}
      </div>
    ) : undefined,
  };
}

function eraSlide(era: EraSlide): Slide {
  return {
    id: era.slug,
    label: era.title,
    content: (
      <>
        <div
          className="absolute inset-0"
          style={{ background: era.gradient }}
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-10 md:flex-row md:gap-12">
          {era.cover && (
            <span className="relative block size-[clamp(120px,30vw,300px)] flex-none rotate-3 overflow-hidden rounded-[20px] border-[6px] border-white shadow-[8px_8px_0_#1e1b3a]">
              <Image
                src={era.cover.url}
                alt={era.cover.alt}
                fill
                sizes="300px"
                className="object-cover"
              />
            </span>
          )}
          <span className="text-center font-display text-[clamp(40px,7vw,104px)] leading-[0.95] font-black tracking-[-0.03em] text-white/80 [overflow-wrap:anywhere]">
            {era.title}
          </span>
        </div>
        {era.cover && (
          <Chip
            tone="white"
            className="absolute top-6 right-6 max-w-[calc(100%-3rem)] text-xs"
          >
            <span className="truncate">Cover: {era.cover.credit}</span>
          </Chip>
        )}
      </>
    ),
    caption: (
      <>
        <span className="block font-display text-[22px] font-extrabold">
          {era.title}
        </span>
        <span className="text-[13px] text-muted">{eraCaption(era)}</span>
      </>
    ),
  };
}

/**
 * The carousel under the hero. Live hero slides (managed in Settings) win; with none it shows "Every era",
 * built from the published releases. Autoplay, pause on hover and reduced motion come from the shared Carousel.
 */
export function HomeCarouselSection({ carousel }: { carousel: HomeCarousel }) {
  return carousel.kind === "hero" ? (
    <Carousel title="Highlights" slides={carousel.slides.map(heroSlide)} />
  ) : (
    <Carousel title="Every era" slides={carousel.eras.map(eraSlide)} />
  );
}
