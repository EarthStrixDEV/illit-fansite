"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { IconButton } from "@/components/ui/IconButton";
import { Moon } from "@/components/ui/icons";
import type { CitySpot } from "@/lib/city/types";
import { CityFallback } from "./CityFallback";
import { SceneBoundary } from "./SceneBoundary";

// The 3D chunk (three.js, fiber, drei) is only fetched when a visitor can use it.
const CityScene = dynamic(() => import("./CityScene"), { ssr: false });

const WIDE = "(min-width: 640px)";
const MOTION = "(prefers-reduced-motion: no-preference)";

function subscribe(onChange: () => void) {
  const queries = [WIDE, MOTION].map((q) => window.matchMedia(q));
  for (const mq of queries) mq.addEventListener("change", onChange);
  return () => {
    for (const mq of queries) mq.removeEventListener("change", onChange);
  };
}

let webgl: boolean | undefined;
/** Whether this browser can make a WebGL context at all (probed once, then the probe context is released). */
function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      webgl = gl !== null;
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/**
 * True on a wide screen, for a visitor who allows motion, with WebGL. The server snapshot is false, so the server and
 * the first client render both draw the SVG: nothing flashes, and nobody downloads the 3D chunk without need.
 */
function usePrefers3d(): boolean {
  return useSyncExternalStore(
    subscribe,
    () =>
      window.matchMedia(WIDE).matches &&
      window.matchMedia(MOTION).matches &&
      hasWebGL(),
    () => false,
  );
}

function Sun() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />
    </svg>
  );
}

/** Twinkling night stars, spread the same way on every render. */
const STARS = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 37) % 100,
  y: (i * 23) % 45,
  r: 2 + (i % 3),
  delay: -(i % 5) * 0.4,
}));

/** The 3D scene on top of the SVG: the SVG stays visible until the first 3D frame is drawn, so there is no blank gap. */
function Layered({
  spots,
  night,
  onFail,
}: {
  spots: readonly CitySpot[];
  night: boolean;
  onFail: () => void;
}) {
  const [ready, setReady] = useState(false);
  return (
    <div
      className="absolute inset-0"
      data-city-mode={ready ? "3d" : "3d-loading"}
    >
      <CityFallback
        spots={spots}
        night={night}
        className={ready ? "invisible" : undefined}
      />
      <SceneBoundary fallback={null} onError={onFail}>
        <CityScene
          spots={spots}
          night={night}
          onReady={() => setReady(true)}
          onFail={onFail}
        />
      </SceneBoundary>
    </div>
  );
}

/**
 * The city, as a stage that fills the screen under the site header: sky, the map, a title card (`children`), a night
 * switch and a hint. A small screen, reduced motion, no WebGL, or a scene that crashes all get the simplified SVG (which
 * is also what shows while the 3D chunk loads); everyone else gets the 3D scene. The map is decoration for pointer
 * users: the places are also listed as plain links below it, so the map is hidden from assistive tech with a note.
 */
export function CityStage({
  spots,
  children,
}: {
  spots: readonly CitySpot[];
  /** The title card, top left. */
  children: ReactNode;
}) {
  const prefers3d = usePrefers3d();
  const [failed, setFailed] = useState(false);
  const [night, setNight] = useState(false);
  const show3d = prefers3d && !failed;
  return (
    <div
      className="city-stage relative h-[480px] overflow-hidden sm:h-[clamp(560px,calc(100svh-4rem),920px)]"
      data-night={night || undefined}
    >
      <div
        aria-hidden="true"
        className="dot-grid absolute inset-0"
        style={{ opacity: night ? 0.2 : 1 }}
      />
      {night && (
        <div aria-hidden="true" className="absolute inset-0">
          {STARS.map((s, i) => (
            <span
              key={i}
              className="city-twinkle absolute rounded-full bg-[#FFE66D]"
              style={{
                left: `${s.x}%`,
                top: `${s.y}%`,
                width: s.r,
                height: s.r,
                animationDelay: `${s.delay}s`,
              }}
            />
          ))}
        </div>
      )}
      <p id="city-map-note" className="sr-only">
        A decorative map of the city. Every place on it is listed as a link
        under the map.
      </p>
      {show3d ? (
        <Layered spots={spots} night={night} onFail={() => setFailed(true)} />
      ) : (
        <div data-city-mode="svg">
          <CityFallback spots={spots} night={night} />
        </div>
      )}

      <div className="absolute top-3 left-3 sm:top-5 sm:left-5">{children}</div>
      <div className="absolute top-3 right-3 sm:top-5 sm:right-5">
        <IconButton
          label="Night mode"
          aria-pressed={night}
          className="city-ibtn"
          onClick={() => setNight((n) => !n)}
        >
          {night ? <Sun /> : <Moon size={18} />}
        </IconButton>
      </div>
      <p className="city-panel city-hint pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 sm:bottom-5">
        {show3d ? "Drag to explore · Click a building" : "Tap a building"}
      </p>
    </div>
  );
}
