"use client";

import dynamic from "next/dynamic";
import { useState, useSyncExternalStore } from "react";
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

/** The 3D scene on top of the SVG: the SVG stays visible until the first 3D frame is drawn, so there is no blank gap. */
function Layered({
  spots,
  onFail,
}: {
  spots: readonly CitySpot[];
  onFail: () => void;
}) {
  const [ready, setReady] = useState(false);
  return (
    <div className="relative" data-city-mode={ready ? "3d" : "3d-loading"}>
      <CityFallback spots={spots} className={ready ? "invisible" : undefined} />
      <SceneBoundary fallback={null} onError={onFail}>
        <CityScene
          spots={spots}
          onReady={() => setReady(true)}
          onFail={onFail}
        />
      </SceneBoundary>
    </div>
  );
}

/**
 * The city. A small screen, reduced motion, no WebGL, or a scene that crashes all get the simplified SVG (which is also
 * what shows while the 3D chunk loads); everyone else gets the 3D scene. The map is decoration for pointer users: the
 * places are also listed as plain links below it, so the whole box is hidden from assistive tech with a note.
 */
export function CityStage({ spots }: { spots: readonly CitySpot[] }) {
  const prefers3d = usePrefers3d();
  const [failed, setFailed] = useState(false);
  const show3d = prefers3d && !failed;
  return (
    <div>
      <p id="city-map-note" className="sr-only">
        A decorative map of the city. Every place on it is listed as a link
        under the map.
      </p>
      {show3d ? (
        <Layered spots={spots} onFail={() => setFailed(true)} />
      ) : (
        <div data-city-mode="svg">
          <CityFallback spots={spots} />
        </div>
      )}
    </div>
  );
}
