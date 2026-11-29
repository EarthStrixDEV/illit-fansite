"use client";

import dynamic from "next/dynamic";
import { useCallback, useState, useSyncExternalStore } from "react";
import { SceneBoundary } from "@/components/city/SceneBoundary";
import type { Placement, RoomItem } from "@/lib/fan/room-rules";
import "@/styles/fan-room.css";
import { RoomPlan } from "./RoomPlan";

// The 3D chunk (three.js, fiber, drei) is only fetched when a visitor can use it.
const RoomScene = dynamic(() => import("./RoomScene"), { ssr: false });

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
 * True on a wide screen, for a visitor who allows motion, with WebGL. The server snapshot is false, so the server and the
 * first client render both draw the 2D plan: nothing flashes, and nobody downloads the 3D chunk without need.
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

type PlacedItem = RoomItem & { placement: Placement };

function Layered({
  items,
  registerSnapshot,
  onFail,
}: {
  items: readonly PlacedItem[];
  registerSnapshot: (snap: (() => string | null) | null) => void;
  onFail: () => void;
}) {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  return (
    <div
      className="relative aspect-[6/5] w-full"
      data-room-mode={ready ? "3d" : "3d-loading"}
    >
      <RoomPlan
        items={items}
        className={ready ? "invisible mx-auto h-full" : "mx-auto h-full"}
      />
      <SceneBoundary fallback={null} onError={onFail}>
        <RoomScene
          items={items}
          onReady={onReady}
          onFail={onFail}
          registerSnapshot={registerSnapshot}
        />
      </SceneBoundary>
    </div>
  );
}

/**
 * The room. A small screen, reduced motion, no WebGL, or a scene that crashes all get the 2D plan (which is also what
 * shows while the 3D chunk loads); everyone else gets the isometric 3D room. The box is a picture of the same state the
 * inventory lists, so it is hidden from assistive technology and described by the caller.
 */
export function RoomStage({
  items,
  registerSnapshot,
}: {
  items: readonly PlacedItem[];
  registerSnapshot: (snap: (() => string | null) | null) => void;
}) {
  const prefers3d = usePrefers3d();
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  return prefers3d && !failed ? (
    <Layered
      items={items}
      registerSnapshot={registerSnapshot}
      onFail={onFail}
    />
  ) : (
    <div data-room-mode="plan" className="mx-auto w-full max-w-[520px]">
      <RoomPlan items={items} />
    </div>
  );
}
