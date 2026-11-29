import Link from "next/link";
import { cx } from "@/lib/cx";
import { buildIsoCity, type IsoBuilding } from "@/lib/city/iso";
import type { CitySpot } from "@/lib/city/types";
import "@/styles/city.css";

function Body({ b }: { b: IsoBuilding }) {
  return (
    <>
      <g className="city-iso-body">
        <path d={b.left} fill={b.colorLeft} />
        <path d={b.right} fill={b.colorRight} />
        <path d={b.top} fill={b.colorTop} />
        <path d={b.door} fill="#fff" />
      </g>
      <path d={b.hit} className="city-iso-hit" />
      <text x={b.anchor[0]} y={b.anchor[1] - 14} className="city-iso-label">
        {b.name}
      </text>
    </>
  );
}

/**
 * The simplified isometric city as SVG, built from the same spots as the 3D scene. It renders on the server, so it is
 * what a visitor sees first, on small screens, with reduced motion, and when WebGL is missing or the scene fails.
 * A building with a link is an `<a>`; one without is a plain group. Nothing here needs JavaScript.
 */
export function CityFallback({
  spots,
  className,
}: {
  spots: readonly CitySpot[];
  className?: string;
}) {
  const city = buildIsoCity(spots);
  return (
    <div
      className={cx(
        "city-sky relative aspect-[4/3] w-full overflow-hidden sm:aspect-[1000/560]",
        className,
      )}
    >
      <svg
        viewBox={city.viewBox}
        // Crops the empty sky on both sides on a narrow, taller box; at the drawing's own ratio nothing is cropped.
        preserveAspectRatio="xMidYMid slice"
        width="100%"
        height="100%"
        className="absolute inset-0 block"
      >
        <g className="city-cloud" style={{ animationDelay: "-6s" }}>
          <ellipse cx="80" cy="90" rx="60" ry="20" fill="#fff" />
          <ellipse cx="110" cy="76" rx="36" ry="22" fill="#fff" />
        </g>
        <g className="city-cloud" style={{ animationDelay: "-38s" }}>
          <ellipse cx="60" cy="150" rx="46" ry="15" fill="#fff" opacity="0.8" />
          <ellipse cx="86" cy="140" rx="26" ry="16" fill="#fff" opacity="0.8" />
        </g>
        <path d={city.slabL} fill="#9FB6F0" />
        <path d={city.slabR} fill="#B9CAF5" />
        <path d={city.ground} fill="#E6EDFF" />
        <path d={city.road1} fill="#fff" />
        <path d={city.road2} fill="#fff" />
        {city.buildings.map((b) => {
          const label = b.link ? `${b.name}: ${b.link.label}` : b.name;
          if (!b.link)
            return (
              <g
                key={b.id}
                className="city-iso-b"
                role="img"
                aria-label={label}
              >
                <Body b={b} />
              </g>
            );
          if (b.link.external)
            return (
              <a
                key={b.id}
                href={b.link.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${label} (opens in a new tab)`}
                className="city-iso-b"
              >
                <Body b={b} />
              </a>
            );
          return (
            <Link
              key={b.id}
              href={b.link.href}
              aria-label={label}
              className="city-iso-b"
            >
              <Body b={b} />
            </Link>
          );
        })}
      </svg>
    </div>
  );
}
