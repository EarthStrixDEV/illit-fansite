import { LinkButton } from "@/components/ui/Button";
import { buildCity, CITY_VIEWBOX } from "@/lib/home/city-teaser";
import "@/styles/home.css";

// The drawing never changes, so it is built once and rendered on the server.
const city = buildCity();

/** A static isometric mini city with a link to /city. The clouds drift only when the visitor allows motion (see home.css). */
export function CityTeaser({ fandomName }: { fandomName: string }) {
  return (
    <section
      aria-labelledby="home-city-heading"
      className="relative overflow-hidden rounded-[28px] shadow-sticker"
      style={{ background: "linear-gradient(180deg, #D9E4FF, #FFF0F7 75%)" }}
    >
      <div className="relative aspect-[1000/560] w-full">
        <svg
          viewBox={CITY_VIEWBOX}
          width="100%"
          height="100%"
          aria-hidden="true"
          className="absolute inset-0 block"
        >
          <g className="home-cloud" style={{ animationDelay: "-6s" }}>
            <ellipse cx="80" cy="90" rx="60" ry="20" fill="#fff" />
            <ellipse cx="110" cy="76" rx="36" ry="22" fill="#fff" />
          </g>
          <path d={city.slabL} fill="#9FB6F0" />
          <path d={city.slabR} fill="#B9CAF5" />
          <path d={city.ground} fill="#E6EDFF" />
          <path d={city.road1} fill="#fff" />
          <path d={city.road2} fill="#fff" />
          {city.blocks.map((b) => (
            <g key={b.top}>
              <path d={b.left} fill={b.colorLeft} />
              <path d={b.right} fill={b.colorRight} />
              <path d={b.top} fill={b.colorTop} />
              <path d={b.door} fill="#fff" />
            </g>
          ))}
        </svg>
      </div>
      <div className="sticker-card relative m-4 flex max-w-[460px] flex-col gap-3 px-6 py-[22px] md:absolute md:right-6 md:bottom-6 md:left-6 md:m-0 md:-rotate-1">
        <h2
          id="home-city-heading"
          className="m-0 font-display text-[clamp(24px,3vw,30px)] leading-[1.1] font-extrabold"
        >
          {fandomName} Town, a 3D mini city
        </h2>
        <p className="m-0 text-[15px] leading-[1.6] text-muted">
          A little isometric town built for fans. Wander in: every building is a
          door.
        </p>
        <LinkButton href="/city" className="self-start">
          Enter the city
        </LinkButton>
      </div>
    </section>
  );
}
