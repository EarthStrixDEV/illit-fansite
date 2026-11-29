"use client";

import { useGLTF } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { SceneBoundary } from "@/components/city/SceneBoundary";
import {
  ROOM_HALF,
  ROOM_HEIGHT,
  itemColor,
  itemSize,
  type Placement,
  type RoomItem,
} from "@/lib/fan/room-rules";

// Isometric camera: 45 degrees around, about 35 degrees up, fixed. The room is a floor and two back walls
// (x = -ROOM_HALF on the left, z = -ROOM_HALF on the right); the other two sides are open so the items show.
const AZIMUTH = Math.PI / 4;
const ELEVATION = THREE.MathUtils.degToRad(35);
const CAMERA_DISTANCE = 40;
const TARGET = new THREE.Vector3(0, ROOM_HEIGHT * 0.38, 0);
const WALL = 0.2;

const cameraPosition = new THREE.Vector3(
  Math.cos(ELEVATION) * Math.sin(AZIMUTH),
  Math.sin(ELEVATION),
  Math.cos(ELEVATION) * Math.cos(AZIMUTH),
)
  .multiplyScalar(CAMERA_DISTANCE)
  .add(TARGET);

type PlacedItem = RoomItem & { placement: Placement };

/** The room shell: floor slab and the two back walls, in the artboard's colors (flat lit, so they match the 2D plan). */
function Shell() {
  const S = ROOM_HALF * 2;
  return (
    <>
      <mesh position={[0, -WALL / 2, 0]}>
        <boxGeometry args={[S + WALL, WALL, S + WALL]} />
        <meshLambertMaterial color="#f3e4d6" />
      </mesh>
      <mesh position={[-ROOM_HALF - WALL / 2, ROOM_HEIGHT / 2, 0]}>
        <boxGeometry args={[WALL, ROOM_HEIGHT, S + WALL]} />
        <meshLambertMaterial color="#f7e7ef" />
      </mesh>
      <mesh position={[0, ROOM_HEIGHT / 2, -ROOM_HALF - WALL / 2]}>
        <boxGeometry args={[S, ROOM_HEIGHT, WALL]} />
        <meshLambertMaterial color="#ede6fa" />
      </mesh>
    </>
  );
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.geometry.dispose();
    const materials: THREE.Material[] = Array.isArray(node.material)
      ? node.material
      : [node.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}

/** A licensed .glb, scaled so its largest side fits the item's placeholder box, centred on the ground. */
function GlbItem({
  url,
  size,
}: {
  url: string;
  size: readonly [number, number, number];
}) {
  const gltf = useGLTF(url, false);
  const fitted = useMemo(() => {
    const object = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(object);
    const dims = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const biggest = Math.max(dims.x, dims.y, dims.z);
    if (!Number.isFinite(biggest) || biggest <= 0)
      throw new Error("The model is empty");
    const k = Math.max(...size) / biggest;
    return {
      object,
      k,
      offset: new THREE.Vector3(-center.x * k, -box.min.y * k, -center.z * k),
    };
  }, [gltf, size]);

  useEffect(
    () => () => {
      disposeTree(fitted.object);
      useGLTF.clear(url);
    },
    [fitted, url],
  );

  return (
    <group position={fitted.offset} scale={fitted.k}>
      <primitive object={fitted.object} />
    </group>
  );
}

/** One placed item. Without a model (every seeded item) or while it loads or fails, a plain box of the item's size. */
function Item({ item }: { item: PlacedItem }) {
  const size = itemSize(item.slug);
  const { x, y, z, rot } = item.placement;
  const box = (
    <mesh position={[0, size[1] / 2, 0]}>
      <boxGeometry args={[size[0], size[1], size[2]]} />
      <meshLambertMaterial color={itemColor(item.slug)} />
    </mesh>
  );
  return (
    <group
      position={[x, y, z]}
      rotation={[0, THREE.MathUtils.degToRad(rot), 0]}
    >
      {item.modelUrl ? (
        <SceneBoundary fallback={box}>
          <Suspense fallback={box}>
            <GlbItem url={item.modelUrl} size={size} />
          </Suspense>
        </SceneBoundary>
      ) : (
        box
      )}
    </group>
  );
}

/** Sets the zoom and aims at the room (kept out of the components: three.js objects are changed in place). */
function aimCamera(camera: THREE.OrthographicCamera, zoom: number) {
  camera.zoom = zoom;
  camera.lookAt(TARGET);
  camera.updateProjectionMatrix();
}

/** Keeps the whole room in view as the box resizes. The camera is fixed: the room does not pan or zoom. */
function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.OrthographicCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  // The floor diagonal is about 8.5 units wide; floor depth plus wall height is about 8.3 tall.
  const fit = Math.min(size.width / 10, size.height / 9.4);

  useLayoutEffect(() => {
    aimCamera(camera, fit);
    invalidate();
  }, [camera, fit, invalidate]);
  return null;
}

/**
 * Hands the page a way to take a picture of the room. The scene is drawn on demand and without `preserveDrawingBuffer`
 * (that flag costs memory all the time), so the picture is read in the same task as a fresh render, which is when the
 * drawing buffer still holds the frame.
 */
function Snapshot({
  register,
}: {
  register: (snap: (() => string | null) | null) => void;
}) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    register(() => {
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL("image/png");
      } catch {
        return null;
      }
    });
    return () => register(null);
  }, [gl, scene, camera, register]);
  return null;
}

/** Tells the page the first frame is on screen, so the 2D plan that stood in while loading can go. */
function ReadyProbe({ onReady }: { onReady: () => void }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    // One frame after the first paint of the scene.
    const id = requestAnimationFrame(() => {
      invalidate();
      onReady();
    });
    return () => cancelAnimationFrame(id);
  }, [invalidate, onReady]);
  return null;
}

export type RoomSceneProps = {
  /** Items in the room: unlocked, placed, with a placement. */
  items: readonly PlacedItem[];
  onReady: () => void;
  /** The scene cannot run (no WebGL, context lost, a crash): show the 2D plan instead. */
  onFail: () => void;
  registerSnapshot: (snap: (() => string | null) | null) => void;
};

/**
 * The 3D room: orthographic isometric camera, pastel flat-lit shell and one box (or licensed model) per placed item.
 * Drawn on demand, so an idle tab costs nothing; React re-renders ask for the next frame.
 */
export default function RoomScene({
  items,
  onReady,
  onFail,
  registerSnapshot,
}: RoomSceneProps) {
  return (
    <div aria-hidden="true" className="fan-room-canvas absolute inset-0">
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
      >
        <color attach="background" args={["#eaf4ff"]} />
        <ambientLight intensity={2.2} />
        <directionalLight position={[6, 10, 4]} intensity={1.7} />
        <Shell />
        {items.map((item) => (
          <Item key={item.id} item={item} />
        ))}
        <CameraRig />
        <Snapshot register={registerSnapshot} />
        <ReadyProbe onReady={onReady} />
      </Canvas>
    </div>
  );
}
