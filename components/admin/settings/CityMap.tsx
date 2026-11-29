"use client";

import type { MouseEvent } from "react";
import {
  COORD_MAX,
  MAP_PAD,
  MAP_SPAN,
  gridPoint,
  type AdminSpot,
} from "@/lib/city/admin-view";

type Props = {
  /** Every saved spot. The one being edited is left out: `point` stands for it. */
  spots: AdminSpot[];
  editedId: string | null;
  /** Where the editor's x and y say the spot is, or null when they are not numbers yet. */
  point: { x: number; y: number } | null;
  disabled?: boolean;
  onPick: (x: number, y: number) => void;
};

const TICKS = Array.from({ length: COORD_MAX / 2 + 1 }, (_, i) => i * 2);

/**
 * A small top-down map of the city grid: x runs to the right, y runs down. Dots are the other spots (green when
 * published), the ring is the spot being edited. Clicking sets its x and y; the number fields do the same by keyboard.
 */
export function CityMap({ spots, editedId, point, disabled, onPick }: Props) {
  function click(e: MouseEvent<SVGSVGElement>) {
    if (disabled) return;
    const box = e.currentTarget.getBoundingClientRect();
    const p = gridPoint(
      e.clientX - box.left,
      e.clientY - box.top,
      Math.min(box.width, box.height),
    );
    onPick(p.x, p.y);
  }

  return (
    <svg
      className="adm-city-map"
      viewBox={`${-MAP_PAD} ${-MAP_PAD} ${MAP_SPAN} ${MAP_SPAN}`}
      role="img"
      aria-label="Top-down map of the city. Click to set the spot's x and y, or use the number fields."
      onClick={click}
      data-disabled={disabled ? "" : undefined}
    >
      <rect
        className="adm-city-map-ground"
        x={0}
        y={0}
        width={COORD_MAX}
        height={COORD_MAX}
      />
      {TICKS.map((t) => (
        <g key={t}>
          <line
            className="adm-city-map-line"
            x1={t}
            y1={0}
            x2={t}
            y2={COORD_MAX}
          />
          <line
            className="adm-city-map-line"
            x1={0}
            y1={t}
            x2={COORD_MAX}
            y2={t}
          />
          <text
            className="adm-city-map-tick"
            x={t}
            y={-0.2}
            textAnchor="middle"
          >
            {t}
          </text>
          <text
            className="adm-city-map-tick"
            x={-0.2}
            y={t + 0.15}
            textAnchor="end"
          >
            {t}
          </text>
        </g>
      ))}
      {spots
        .filter((s) => s.id !== editedId)
        .map((s) => (
          <circle
            key={s.id}
            className={`adm-city-dot adm-city-dot-${s.status}`}
            cx={s.posX}
            cy={s.posY}
            r={0.2}
          >
            <title>{s.name}</title>
          </circle>
        ))}
      {point && (
        <g className="adm-city-edit" data-testid="map-edited">
          <circle cx={point.x} cy={point.y} r={0.42} />
          <circle cx={point.x} cy={point.y} r={0.14} />
        </g>
      )}
    </svg>
  );
}
