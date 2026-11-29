"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { footprint, type Footprint } from "@/lib/city/iso";
import type { CitySpot } from "@/lib/city/types";
import { SceneBoundary } from "./SceneBoundary";

/** A building's lift and growth when hovered or pinned, in city units / as a factor. */
const LIFT = 0.14;
const GROW = 0.06;

function PlainBuilding({ f, color }: { f: Footprint; color: string }) {
  const doorH = Math.min(0.7, f.h * 0.4);
  const geometry = useMemo(
    () => new RoundedBoxGeometry(f.w, f.h, f.d, 3, Math.min(0.14, f.w * 0.14)),
    [f.w, f.h, f.d],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh geometry={geometry} position={[0, f.h / 2, 0]}>
        <meshLambertMaterial color={color} />
      </mesh>
      {/* The white door, on the front-left face (+z) like the SVG drawing. */}
      <mesh position={[0, doorH / 2, f.d / 2 + 0.01]}>
        <planeGeometry args={[f.w * 0.2, doorH]} />
        <meshBasicMaterial color="#ffffff" />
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

/** A licensed .glb, fitted to the spot's footprint (largest ground extent = `f.w`) and set on the ground. */
function GlbBuilding({ url, f }: { url: string; f: Footprint }) {
  const gltf = useGLTF(url, false);
  const fitted = useMemo(() => {
    const object = gltf.scene.clone(true);
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const widest = Math.max(size.x, size.z);
    if (!Number.isFinite(widest) || widest <= 0)
      throw new Error("The model is empty");
    const k = f.w / widest;
    return {
      object,
      k,
      offset: new THREE.Vector3(-center.x * k, -box.min.y * k, -center.z * k),
    };
  }, [gltf, f.w]);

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

/**
 * One spot in the scene. A spot with a model shows it; while it loads, or if it fails (bad file, network, empty model),
 * the plain building stands in, so one broken model never takes the scene down.
 */
export function CityBuilding({
  spot,
  shadow,
  active,
  onHover,
  onSelect,
}: {
  spot: CitySpot;
  shadow: THREE.Texture;
  /** Hovered or pinned: lifts and grows a little. */
  active: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const f = useMemo(() => footprint(spot), [spot]);
  const body = useRef<THREE.Group>(null);
  const progress = useRef(0);

  // Eases towards the target and asks for another frame only until it gets there, so an idle scene draws nothing.
  useFrame((state, dt) => {
    const target = active ? 1 : 0;
    const next = THREE.MathUtils.damp(progress.current, target, 14, dt);
    progress.current = Math.abs(next - target) < 0.002 ? target : next;
    const p = progress.current;
    body.current?.position.set(0, p * LIFT, 0);
    body.current?.scale.setScalar(1 + p * GROW);
    if (p !== target) state.invalidate();
  });

  const plain = <PlainBuilding f={f} color={spot.color} />;
  const cx = f.x + f.w / 2;
  const cz = f.y + f.d / 2;
  const pad = f.w * 1.5;

  return (
    <group
      position={[cx, 0, cz]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
        onHover(spot.id);
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
        onHover(null);
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        // A drag that pans the map ends in a click too: only a real tap or click selects.
        if (e.delta > 4) return;
        e.stopPropagation();
        onSelect(spot.id);
      }}
    >
      {/* Soft contact shadow on the ground (a blurred disc: no shadow map to draw). */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0.12, 0.02, 0.12]}
        raycast={() => null}
      >
        <planeGeometry args={[pad, pad]} />
        <meshBasicMaterial
          map={shadow}
          transparent
          opacity={0.45}
          depthWrite={false}
          color="#5a5ea8"
        />
      </mesh>
      <group position={[0, f.z, 0]}>
        <group ref={body}>
          {spot.modelUrl ? (
            <SceneBoundary fallback={plain}>
              <Suspense fallback={plain}>
                <GlbBuilding url={spot.modelUrl} f={f} />
              </Suspense>
            </SceneBoundary>
          ) : (
            plain
          )}
        </group>
      </group>
    </group>
  );
}
