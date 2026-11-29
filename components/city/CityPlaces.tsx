import { LinkButton } from "@/components/ui/Button";
import type { CitySpot } from "@/lib/city/types";

/**
 * Every place on the map as plain DOM: its name, text and link. This is how keyboard and screen-reader visitors reach
 * everything the map shows, and it works with no JavaScript.
 */
export function CityPlaces({ spots }: { spots: readonly CitySpot[] }) {
  return (
    <section
      aria-labelledby="city-places-heading"
      className="flex flex-col gap-5"
    >
      <h2
        id="city-places-heading"
        className="m-0 font-display text-[clamp(26px,3.4vw,34px)] leading-[1.1] font-extrabold"
      >
        Places
      </h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {spots.map((spot) => (
          <li
            key={spot.id}
            className="sticker-card flex flex-col items-start gap-2 px-5 py-4"
          >
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="size-4 shrink-0 rounded-md border-2 border-ink"
                style={{ background: spot.color }}
              />
              <h3 className="m-0 font-display text-lg leading-tight font-extrabold">
                {spot.name}
              </h3>
            </div>
            {spot.description && (
              <p className="m-0 text-[15px] leading-normal text-muted">
                {spot.description}
              </p>
            )}
            {spot.link && (
              <LinkButton
                href={spot.link.href}
                variant="secondary"
                className="mt-1 min-h-11 px-4 text-sm"
                {...(spot.link.external ? { target: "_blank" } : {})}
              >
                {spot.link.label}
              </LinkButton>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
