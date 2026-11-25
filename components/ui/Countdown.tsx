"use client";

import { useSyncExternalStore } from "react";

// One tick per second. The snapshot is rounded to the second so it is stable between reads.
function subscribeToClock(onTick: () => void) {
  const timer = setInterval(onTick, 1000);
  return () => clearInterval(timer);
}
const currentSecond = () => Math.floor(Date.now() / 1000) * 1000;

const UNITS = ["Days", "Hours", "Min", "Sec"] as const;
const pad = (n: number) => String(n).padStart(2, "0");

/** Four boxes counting down to `target`. Shows dashes until mounted so server and client markup match. */
export function Countdown({ target }: { target: string | Date }) {
  const now = useSyncExternalStore(subscribeToClock, currentSecond, () => null);

  const left =
    now === null
      ? null
      : Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000));
  const values =
    left === null
      ? ["––", "––", "––", "––"]
      : [
          Math.floor(left / 86400),
          Math.floor((left % 86400) / 3600),
          Math.floor((left % 3600) / 60),
          left % 60,
        ].map(pad);

  return (
    <div
      role="timer"
      aria-label="Time left"
      className="grid grid-cols-4 gap-2.5"
      style={{ gridTemplateColumns: "repeat(4, minmax(64px, 88px))" }}
    >
      {UNITS.map((unit, i) => (
        <div key={unit} className="flex flex-col items-center gap-1">
          <span className="w-full rounded-[14px] bg-white py-3 text-center font-display text-[32px] font-extrabold text-[#1e1b3a] tabular-nums">
            {values[i]}
          </span>
          <span className="text-[11px] font-bold tracking-[0.08em] uppercase">
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}
