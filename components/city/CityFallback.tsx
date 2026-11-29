import Link from "next/link";
import { cx } from "@/lib/cx";
import { buildIsoCity, ROAD_WALKERS, type IsoBuilding } from "@/lib/city/iso";
import type { CitySpot } from "@/lib/city/types";
import { STAR_PATH } from "@/components/ui/icons";
import "@/styles/city.css";

/** Day and night colors of the drawing (the artboard's). */
const PALETTE = {
  day: {
    cloud: "#fff",
    ground: "#E6EDFF",
    slabL: "#9FB6F0",
    slabR: "#B9CAF5",
    road: "#fff",
    door: "#fff",
    win: "rgba(255,255,255,.8)",
  },
  night: {
    cloud: "rgba(255,255,255,.14)",
    ground: "#7F92C9",
    slabL: "#5E6FA6",
    slabR: "#6E80B8",
    road: "rgba(255,255,255,.3)",
    door: "#FFE66D",
    win: "#FFE66D",
  },
} as const;

const OUTLINE = {
  stroke: "#1E1B3A",
  strokeWidth: 2,
  strokeLinejoin: "round",
} as const;

function Body({
  b,
  colors,
}: {
  b: IsoBuilding;
  colors: (typeof PALETTE)[keyof typeof PALETTE];
}) {
  const labelWidth = b.name.length * 12 + 28;
  const [ax, ay] = b.anchor;
  return (
    <>
      <g className="city-iso-body">
        <path d={b.left} fill={b.colorLeft} {...OUTLINE} />
        <path d={b.right} fill={b.colorRight} {...OUTLINE} />
        <path d={b.top} fill={b.colorTop} {...OUTLINE} />
        <path d={b.door} fill={colors.door} />
        <path d={b.win} fill={colors.win} />
      </g>
      <path d={b.hit} className="city-iso-hit" />
      <g className="city-iso-label" aria-hidden="true">
        <rect
          x={ax - labelWidth / 2}
          y={ay - 52}
          width={labelWidth}
          height={34}
          rx={17}
        />
        <text x={ax} y={ay - 29}>
          {b.name}
        </text>
      </g>
    </>
  );
}

function Building({
  b,
  colors,
}: {
  b: IsoBuilding;
  colors: (typeof PALETTE)[keyof typeof PALETTE];
}) {
  const label = b.link ? `${b.name}: ${b.link.label}` : b.name;
  if (!b.link)
    return (
      <g className="city-iso-b" role="img" aria-label={label}>
        <Body b={b} colors={colors} />
      </g>
    );
  if (b.link.external)
    return (
      <a
        href={b.link.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label} (opens in a new tab)`}
        className="city-iso-b"
      >
        <Body b={b} colors={colors} />
      </a>
    );
  return (
    <Link href={b.link.href} aria-label={label} className="city-iso-b">
      <Body b={b} colors={colors} />
    </Link>
  );
}

/** A little person walking along a road and back, with a bob in the step. */
function Walker({
  from,
  to,
  shirt,
  hair,
  delay,
  duration,
}: {
  from: readonly [number, number];
  to: readonly [number, number];
  shirt: string;
  hair: string;
  delay: string;
  /** Seconds for one trip along the road. */
  duration: number;
}) {
  return (
    <g transform={`translate(${from[0].toFixed(1)} ${from[1].toFixed(1)})`}>
      <g
        className="city-walker"
        style={
          {
            animationDuration: `${duration}s`,
            "--dx": `${(to[0] - from[0]).toFixed(1)}px`,
            "--dy": `${(to[1] - from[1]).toFixed(1)}px`,
          } as React.CSSProperties
        }
      >
        <g className="city-bob" style={{ animationDelay: delay }}>
          <ellipse cx="0" cy="0" rx="7" ry="3" fill="rgba(30,27,58,.2)" />
          <rect
            x="-6"
            y="-20"
            width="12"
            height="16"
            rx="6"
            fill={shirt}
            stroke="#1E1B3A"
            strokeWidth="1.5"
          />
          <circle
            cx="0"
            cy="-26"
            r="8"
            fill="#FFE6D6"
            stroke="#1E1B3A"
            strokeWidth="1.5"
          />
          <path d="M-8 -28a8 8 0 0 1 16 0z" fill={hair} />
        </g>
      </g>
    </g>
  );
}

/**
 * The simplified isometric city as SVG, built from the same spots as the 3D scene. It renders on the server, so it is
 * what a visitor sees first, on small screens, with reduced motion, and when WebGL is missing or the scene fails.
 * A building with a link is an `<a>`; one without is a plain group. Nothing here needs JavaScript. It fills the box it
 * is put in: whole city in view, centred; on a phone the box is 4:3 and the drawing is cropped a little at the sides.
 */
export function CityFallback({
  spots,
  night = false,
  className,
}: {
  spots: readonly CitySpot[];
  night?: boolean;
  className?: string;
}) {
  const city = buildIsoCity(spots);
  const colors = night ? PALETTE.night : PALETTE.day;
  const back = city.buildings.filter((b) => b.behindRoad);
  const front = city.buildings.filter((b) => !b.behindRoad);
  const [w1, w2] = ROAD_WALKERS;
  return (
    <div
      className={cx(
        "absolute inset-x-0 top-1/2 aspect-[4/3] -translate-y-1/2 overflow-hidden sm:inset-0 sm:aspect-auto sm:translate-y-0",
        className,
      )}
    >
      <svg
        viewBox={city.viewBox}
        preserveAspectRatio="xMidYMid meet"
        width="100%"
        height="100%"
        className="block origin-center max-sm:scale-[1.34]"
        data-night={night || undefined}
      >
        <g className="city-cloud" style={{ animationDelay: "-6s" }}>
          <ellipse cx="80" cy="90" rx="60" ry="20" fill={colors.cloud} />
          <ellipse cx="110" cy="76" rx="36" ry="22" fill={colors.cloud} />
        </g>
        <g className="city-cloud" style={{ animationDelay: "-22s" }}>
          <ellipse cx="60" cy="150" rx="46" ry="15" fill={colors.cloud} />
          <ellipse cx="86" cy="140" rx="26" ry="16" fill={colors.cloud} />
        </g>
        <path d={city.slabL} fill={colors.slabL} />
        <path d={city.slabR} fill={colors.slabR} />
        <path d={city.ground} fill={colors.ground} />
        <path d={city.road1} fill={colors.road} />
        <path d={city.road2} fill={colors.road} />
        <g className={night ? "city-dim" : undefined}>
          {back.map((b) => (
            <Building key={b.id} b={b} colors={colors} />
          ))}
        </g>
        <Walker
          from={w1.from}
          to={w1.to}
          shirt="#FF4F9A"
          hair="#1E1B3A"
          delay="0s"
          duration={14}
        />
        <Walker
          from={w2.from}
          to={w2.to}
          shirt="#4D7CFF"
          hair="#8A5C3C"
          delay="-1s"
          duration={17}
        />
        <g className={night ? "city-dim" : undefined}>
          {front.map((b) => (
            <Building key={b.id} b={b} colors={colors} />
          ))}
        </g>
        <g transform="translate(700 70) scale(1.6)" aria-hidden="true">
          <path
            className="city-spinstar"
            d={STAR_PATH}
            fill="#FFE66D"
            stroke="#1E1B3A"
            strokeWidth="1"
          />
        </g>
        <g transform="translate(220 140) scale(1.1)" aria-hidden="true">
          <path
            className="city-spinstar city-spinstar-rev"
            d={STAR_PATH}
            fill="#FF4F9A"
            stroke="#1E1B3A"
            strokeWidth="1"
          />
        </g>
      </svg>
    </div>
  );
}
