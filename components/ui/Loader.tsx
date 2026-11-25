import { useId } from "react";
import { STAR_PATH } from "./icons";

/** A star that fills from the bottom as `value` goes from 0 to 100. */
export function Loader({ value, size = 72 }: { value: number; size?: number }) {
  const clipId = `star-${useId().replace(/:/g, "")}`;
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const top = 23 - (22 * pct) / 100; // the star spans y = 1 to 23
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="progressbar"
      aria-label="Loading"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <defs>
        <clipPath id={clipId}>
          <path d={STAR_PATH} />
        </clipPath>
      </defs>
      <path d={STAR_PATH} fill="#fff" />
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y={top} width="24" height={24 - top} fill="#FF4F9A" />
      </g>
      <path d={STAR_PATH} fill="none" stroke="#1E1B3A" strokeWidth="1" />
    </svg>
  );
}
