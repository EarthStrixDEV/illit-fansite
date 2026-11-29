"use client";

import { MapControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type RefObject,
} from "react";
import * as THREE from "three";
import { IconButton } from "@/components/ui/IconButton";
import { footprint } from "@/lib/city/iso";
import { CITY_SIZE, type CitySpot } from "@/lib/city/types";
import "@/styles/city.css";
import { CityBuilding } from "./CityBuilding";
import { CityTip } from "./CityTip";

// Isometric camera: 45 degrees around, about 35 degrees up. Rotation is fixed; only pan and zoom move it.
const AZIMUTH = Math.PI / 4;
const ELEVATION = THREE.MathUtils.degToRad(35);
const CAMERA_DISTANCE = 40;
const CENTER = new THREE.Vector3(CITY_SIZE / 2, 0.8, CITY_SIZE / 2);
const MAX_ZOOM_IN = 3;
const MIN_ZOOM_OUT = 0.85;
/** How far in "Fly to" zooms, as a multiple of the zoom that fits the whole city. */
const FLY_ZOOM = 1.6;

type MapControlsImpl = ComponentRef<typeof MapControls>;

const cameraPosition = new THREE.Vector3(
  Math.cos(ELEVATION) * Math.sin(AZIMUTH),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.cos(AZIMUTH),
)
  .multiplyScalar(CAMERA_DISTANCE)
  .add(CENTER);

/** Sets the camera zoom (kept out of the components: three.js objects are changed in place). */
function setZoom(camera: THREE.OrthographicCamera, zoom: number) {
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
}

/** Moves the controls' target and the camera together, so the view slides without turning. */
function shiftView(
  controls: MapControlsImpl,
  camera: THREE.Camera,
  dx: number,
  dz: number,
) {
  controls.target.x += dx;
  controls.target.z += dz;
  camera.position.x += dx;
  camera.position.z += dz;
  controls.update();
}

/** A soft round blob, used under every building as its contact shadow. */
function makeShadowTexture(): THREE.Texture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.08,
      size / 2,
      size / 2,
      size / 2,
    );
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

/** Ground slab with its two visible sides, and the two white roads (the home page drawing's colors, unlit). */
function Ground({ night }: { night: boolean }) {
  const S = CITY_SIZE;
  const top = night ? "#7F92C9" : "#E6EDFF";
  const right = night ? "#6E80B8" : "#B9CAF5";
  const left = night ? "#5E6FA6" : "#9FB6F0";
  const road = night ? "#a4b0d8" : "#ffffff";
  return (
    <>
      <mesh position={[S / 2, -0.2, S / 2]}>
        <boxGeometry args={[S, 0.4, S]} />
        {/* Box faces: +x, -x, +y, -y, +z, -z */}
        <meshBasicMaterial attach="material-0" color={right} />
        <meshBasicMaterial attach="material-1" color={right} />
        <meshBasicMaterial attach="material-2" color={top} />
        <meshBasicMaterial attach="material-3" color={right} />
        <meshBasicMaterial attach="material-4" color={left} />
        <meshBasicMaterial attach="material-5" color={left} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[S / 2, 0.012, 3.55]}
        raycast={() => null}
      >
        <planeGeometry args={[S, 0.5]} />
        <meshBasicMaterial color={road} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[3.55, 0.014, S / 2]}
        raycast={() => null}
      >
        <planeGeometry args={[0.5, S]} />
        <meshBasicMaterial color={road} />
      </mesh>
    </>
  );
}

const CLOUDS = [
  { x: -3, y: 6.2, z: 1.5, s: 1.1, speed: 0.32 },
  { x: 6, y: 5.4, z: 0.2, s: 0.8, speed: 0.22 },
  { x: 12, y: 6.6, z: 3, s: 0.95, speed: 0.27 },
] as const;
const CLOUD_SPAN = 20;

/** A few puffy clouds high above the city. They drift only while `animate` is on; they never take part in picking. */
function Clouds({ animate, night }: { animate: boolean; night: boolean }) {
  const groups = useRef<(THREE.Group | null)[]>([]);
  const invalidate = useThree((s) => s.invalidate);

  // The scene is drawn on demand, so a slow drift asks for a frame about 20 times a second, and only while it can be seen.
  useEffect(() => {
    if (!animate) return;
    const id = window.setInterval(() => {
      if (!document.hidden) invalidate();
    }, 50);
    return () => window.clearInterval(id);
  }, [animate, invalidate]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    CLOUDS.forEach((c, i) => {
      const g = groups.current[i];
      if (g) g.position.x = ((c.x + 4 + t * c.speed) % CLOUD_SPAN) - 4;
    });
  });

  return (
    <>
      {CLOUDS.map((c, i) => (
        <group
          key={i}
          ref={(g) => {
            groups.current[i] = g;
          }}
          position={[c.x, c.y, c.z]}
          scale={c.s}
        >
          {(
            [
              [0, 0, 0, 1.6, 0.5],
              [0.9, 0.25, 0.1, 1.0, 0.55],
              [-0.8, 0.1, -0.1, 0.9, 0.4],
            ] as const
          ).map(([x, y, z, rx, ry], j) => (
            <mesh
              key={j}
              position={[x, y, z]}
              scale={[rx, ry, 0.7]}
              raycast={() => null}
            >
              <sphereGeometry args={[0.7, 20, 14]} />
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={night ? 0.2 : 1}
              />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

/** Keeps the whole city in view as the box resizes, and limits zoom and pan so the visitor cannot lose it. */
function CameraRig({
  controls,
  enableZoom,
}: {
  controls: RefObject<MapControlsImpl | null>;
  enableZoom: boolean;
}) {
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  // Pixels per city unit that fit the whole iso diamond (about 15 wide, 12 tall with the roofs) in the box.
  const fit = Math.min(size.width / 17, size.height / 12.5);

  useLayoutEffect(() => {
    setZoom(camera, fit);
    controls.current?.update();
    invalidate();
  }, [camera, controls, fit, invalidate]);

  // Pan stays inside the city; the more zoomed in, the more room there is to move.
  const clamping = useRef(false);
  const onChange = useCallback(() => {
    const c = controls.current;
    if (!c || clamping.current) return;
    const room = (CITY_SIZE / 2) * Math.max(0, 1 - fit / camera.zoom) + 0.4;
    const dx =
      THREE.MathUtils.clamp(c.target.x, CENTER.x - room, CENTER.x + room) -
      c.target.x;
    const dz =
      THREE.MathUtils.clamp(c.target.z, CENTER.z - room, CENTER.z + room) -
      c.target.z;
    if (dx === 0 && dz === 0) return;
    clamping.current = true;
    shiftView(c, camera, dx, dz);
    clamping.current = false;
  }, [camera, controls, fit]);

  useEffect(() => {
    const c = controls.current;
    c?.addEventListener("change", onChange);
    return () => c?.removeEventListener("change", onChange);
  }, [controls, onChange]);

  return (
    <MapControls
      ref={controls}
      makeDefault
      target={CENTER.toArray()}
      enableRotate={false}
      enableZoom={enableZoom}
      minZoom={fit * MIN_ZOOM_OUT}
      maxZoom={fit * MAX_ZOOM_IN}
      enableDamping
      dampingFactor={0.12}
      zoomSpeed={0.8}
    />
  );
}

/** Where "Fly to" is taking the view: the ground point to centre and the zoom to reach. */
type Flight = { x: number; z: number; zoom: number; age: number };

/** Slides and zooms the view towards the flight goal, asking for frames only while it moves. */
function FlightRig({
  controls,
  flightRef,
}: {
  controls: RefObject<MapControlsImpl | null>;
  flightRef: RefObject<Flight | null>;
}) {
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  useFrame((state, dt) => {
    const c = controls.current;
    const g = flightRef.current;
    if (!c || !g) return;
    g.age += dt;
    const damp = THREE.MathUtils.damp;
    shiftView(
      c,
      camera,
      damp(c.target.x, g.x, 5, dt) - c.target.x,
      damp(c.target.z, g.z, 5, dt) - c.target.z,
    );
    setZoom(
      camera,
      THREE.MathUtils.clamp(
        damp(camera.zoom, g.zoom, 5, dt),
        c.minZoom,
        c.maxZoom,
      ),
    );
    // The pan limit may stop the view short of the goal, so a flight also ends after a moment.
    const arrived =
      Math.abs(g.x - c.target.x) < 0.01 &&
      Math.abs(g.z - c.target.z) < 0.01 &&
      Math.abs(g.zoom - camera.zoom) < 0.5;
    if (arrived || g.age > 1.5) flightRef.current = null;
    else state.invalidate();
  });
  return null;
}

/** Hands the canvas's `invalidate` to code outside it (the legend), which has to ask for a frame to start a flight. */
function InvalidateProbe({
  targetRef,
}: {
  targetRef: { current: (() => void) | null };
}) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    targetRef.current = invalidate;
    return () => {
      targetRef.current = null;
    };
  }, [invalidate, targetRef]);
  return null;
}

/** Moves the card to (x, y) inside the map box and shows it. */
function placeTip(el: HTMLElement, x: number, y: number) {
  el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  el.style.visibility = "visible";
}

/** Places the card above the active building every frame, so it follows pan and zoom. */
function TipAnchor({
  spot,
  tipEl,
}: {
  spot: CitySpot | null;
  tipEl: RefObject<HTMLDivElement | null>;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const point = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const el = tipEl.current;
    if (!el || !spot) return;
    const f = footprint(spot);
    point.set(f.x + f.w / 2, f.z + f.h + 0.2, f.y + f.d / 2).project(camera);
    const px = (point.x * 0.5 + 0.5) * size.width;
    const py = (-point.y * 0.5 + 0.5) * size.height;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const x = THREE.MathUtils.clamp(px - w / 2, 8, size.width - w - 8);
    const y = Math.max(8, py - h - 10);
    placeTip(el, x, y);
  });
  return null;
}

/** Tells the page the first frame is on screen, so the SVG that stood in while loading can go. */
function ReadyProbe({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    onReady();
  });
  return null;
}

export type CitySceneProps = {
  spots: readonly CitySpot[];
  /** The night look: darker ground, softer clouds, dimmer light. The sky behind the canvas is the page's. */
  night: boolean;
  /** The first frame is drawn. */
  onReady: () => void;
  /** The scene cannot run (no WebGL, context lost, a crash): show the SVG instead. */
  onFail: () => void;
};

/**
 * The 3D mini city: orthographic isometric camera, pastel flat-lit buildings, one per spot, with a card on hover and a
 * pinned card on click or tap. Rotation is fixed; pan and zoom are limited. Drawn on demand, so an idle tab costs nothing.
 */
export default function CityScene({
  spots,
  night,
  onReady,
  onFail,
}: CitySceneProps) {
  const root = useRef<HTMLDivElement>(null);
  const tipEl = useRef<HTMLDivElement>(null);
  const controls = useRef<MapControlsImpl>(null);
  const downAt = useRef<[number, number] | null>(null);
  const flight = useRef<Flight | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const leaveTimer = useRef<number | undefined>(undefined);
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [visible, setVisible] = useState(true);
  const shadow = useMemo(() => makeShadowTexture(), []);

  useEffect(() => () => shadow.dispose(), [shadow]);
  useEffect(
    () => () => {
      window.clearTimeout(leaveTimer.current);
      document.body.style.cursor = "";
    },
    [],
  );

  // Pause the drifting clouds when the map is scrolled out of view.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPinned(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pinned]);

  const hover = useCallback((id: string | null) => {
    window.clearTimeout(leaveTimer.current);
    if (id) setHovered(id);
    // A short grace period lets the pointer travel from the building to its card.
    else leaveTimer.current = window.setTimeout(() => setHovered(null), 220);
  }, []);
  const select = useCallback((id: string) => {
    setHovered(id);
    setPinned((p) => (p === id ? null : id));
  }, []);

  const tipId = hovered ?? pinned;
  const tipSpot = spots.find((s) => s.id === tipId) ?? null;

  // "Fly to": centre the building, zoom in, and pin its card.
  const flyTo = (spot: CitySpot) => {
    const c = controls.current;
    if (!c) return;
    const f = footprint(spot);
    flight.current = {
      x: f.x + f.w / 2,
      z: f.y + f.d / 2,
      zoom: (c.minZoom / MIN_ZOOM_OUT) * FLY_ZOOM,
      age: 0,
    };
    setHovered(null);
    setPinned(spot.id);
    invalidateRef.current?.();
  };

  const zoomBy = (factor: number) => {
    const c = controls.current;
    if (!c) return;
    flight.current = null;
    const cam = c.object as THREE.OrthographicCamera;
    setZoom(
      cam,
      THREE.MathUtils.clamp(cam.zoom * factor, c.minZoom, c.maxZoom),
    );
    c.update();
  };
  const resetView = () => {
    const c = controls.current;
    if (!c) return;
    flight.current = null;
    setPinned(null);
    const cam = c.object as THREE.OrthographicCamera;
    c.target.copy(CENTER);
    cam.position.copy(cameraPosition);
    setZoom(cam, c.minZoom / MIN_ZOOM_OUT);
    c.update();
  };

  return (
    <div
      ref={root}
      className="absolute inset-0"
      onPointerDown={(e) => {
        flight.current = null;
        setEngaged(true);
        downAt.current = [e.clientX, e.clientY];
      }}
      onPointerLeave={() => setEngaged(false)}
    >
      <div aria-hidden="true" className="city-canvas absolute inset-0">
        <Canvas
          orthographic
          flat
          frameloop="demand"
          dpr={[1, 1.5]}
          gl={{ antialias: true, powerPreference: "low-power" }}
          camera={{
            position: cameraPosition.toArray(),
            zoom: 50,
            near: 0.1,
            far: 120,
          }}
          onCreated={({ gl }) =>
            gl.domElement.addEventListener("webglcontextlost", (e) => {
              e.preventDefault();
              onFail();
            })
          }
          onPointerMissed={(e) => {
            // A drag that pans the map ends in a click too: only a click that stayed put closes the card.
            const d = downAt.current;
            if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 4) return;
            setPinned(null);
          }}
        >
          <ambientLight intensity={night ? 1.5 : 2.3} />
          <directionalLight position={[6, 10, 4]} intensity={night ? 1 : 1.6} />
          <Ground night={night} />
          <Clouds animate={visible} night={night} />
          {spots.map((spot) => (
            <CityBuilding
              key={spot.id}
              spot={spot}
              shadow={shadow}
              active={spot.id === hovered || spot.id === pinned}
              onHover={hover}
              onSelect={select}
            />
          ))}
          <CameraRig controls={controls} enableZoom={engaged} />
          <FlightRig controls={controls} flightRef={flight} />
          <InvalidateProbe targetRef={invalidateRef} />
          <TipAnchor spot={tipSpot} tipEl={tipEl} />
          <ReadyProbe onReady={onReady} />
        </Canvas>
      </div>

      {tipSpot && (
        <CityTip
          key={tipSpot.id}
          spot={tipSpot}
          pinned={pinned === tipSpot.id}
          elRef={tipEl}
          onEnter={() => hover(tipSpot.id)}
          onLeave={() => hover(null)}
          onClose={() => setPinned(null)}
        />
      )}

      <nav
        aria-label="Buildings"
        className="city-panel absolute top-[72px] right-5 flex max-h-[calc(100%-250px)] w-[230px] flex-col p-3"
      >
        <span className="px-3 pt-1 pb-2 font-display text-xs font-extrabold tracking-[0.1em] text-[#5e5a78] uppercase">
          Fly to
        </span>
        <div className="flex flex-col gap-0.5 overflow-y-auto">
          {spots.map((spot) => (
            <button
              key={spot.id}
              type="button"
              data-on={pinned === spot.id || undefined}
              className="city-leg"
              onClick={() => flyTo(spot)}
              onPointerEnter={() => hover(spot.id)}
              onPointerLeave={() => hover(null)}
              onFocus={() => hover(spot.id)}
              onBlur={() => hover(null)}
            >
              <span
                aria-hidden="true"
                className="size-3 shrink-0 rounded-[4px] border-2 border-[#1e1b3a]"
                style={{ background: spot.color }}
              />
              <span className="min-w-0 truncate">{spot.name}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="absolute right-5 bottom-5 flex flex-col gap-2">
        <IconButton
          label="Zoom in"
          className="city-ibtn"
          onClick={() => zoomBy(1.4)}
        >
          <span aria-hidden="true" className="text-xl leading-none font-bold">
            +
          </span>
        </IconButton>
        <IconButton
          label="Zoom out"
          className="city-ibtn"
          onClick={() => zoomBy(1 / 1.4)}
        >
          <span aria-hidden="true" className="text-xl leading-none font-bold">
            −
          </span>
        </IconButton>
        <IconButton
          label="Reset view"
          className="city-ibtn"
          onClick={resetView}
        >
          <span aria-hidden="true" className="text-base leading-none font-bold">
            ⌂
          </span>
        </IconButton>
      </div>
    </div>
  );
}
