// Pure isometric drawing of the city, built from the same spots the 3D scene shows. Same projection as
// `lib/home/city-teaser.ts` (the artboard's `buildCity()`), so the fallback looks like the home page drawing.
import { CITY_SIZE, type CitySpot, type SpotLink } from "./types";

/** SVG viewBox the drawing is made for (same as the home teaser). */
export const ISO_VIEWBOX = "0 20 1000 560";

type Point = readonly [number, number];

const U = 40;
const CX = 500;
const CY = 150;

/** City (x, y, z) to screen (x, y). */
export const project = (x: number, y: number, z: number): Point => [
  CX + (x - y) * U * 0.866,
  CY + (x + y) * U * 0.5 - z * U,
];

const poly = (points: readonly Point[]): string =>
  "M" +
  points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L") +
  " Z";

/** A spot's box in city units: `x`/`y` is the near-origin corner of the footprint, `z` the base height. */
export type Footprint = {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
};

/**
 * The box a spot takes up. Position is the footprint's centre; the box is kept inside the ground slab
 * (a house at the very edge would otherwise hang over it). Used by the SVG and the 3D scene alike.
 */
export function footprint(
  spot: Pick<CitySpot, "position" | "scale">,
): Footprint {
  const side = Math.min(CITY_SIZE, 0.9 * spot.scale);
  const h = 0.25 + 0.95 * spot.scale;
  const [px, py, pz] = spot.position;
  const half = side / 2;
  const x = Math.min(CITY_SIZE - side, Math.max(0, px - half));
  const y = Math.min(CITY_SIZE - side, Math.max(0, py - half));
  return { x, y, z: Math.max(0, pz), w: side, d: side, h };
}

/** How far back a box stands (its footprint centre, x + y): smaller is farther from the viewer. */
export const depthOf = (f: Footprint): number => f.x + f.w / 2 + f.y + f.d / 2;

const HEX = /^#([0-9A-Fa-f]{6})$/;

function channels(hex: string): [number, number, number] {
  const m = HEX.exec(hex);
  const v = m ? parseInt(m[1], 16) : 0xb8c8ff;
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/** `hex` moved `t` (0..1) of the way towards `toward`. */
export function mix(hex: string, toward: string, t: number): string {
  const a = channels(hex);
  const b = channels(toward);
  const out = a.map((c, i) => Math.round(c + (b[i] - c) * t));
  return "#" + out.map((c) => c.toString(16).padStart(2, "0")).join("");
}

/** Top, right and left faces of a building painted in `color`: the right face is the color itself. */
export function faceColors(color: string): {
  top: string;
  right: string;
  left: string;
} {
  return {
    top: mix(color, "#FFFFFF", 0.4),
    right: color,
    left: mix(color, "#1E1B3A", 0.2),
  };
}

/** A building stands behind the east-west road (so the people on it walk in front of it) when it ends before the road. */
const ROAD_START = 3.3;

/** The two people strolling along the roads: where each starts and ends on screen (same walk as the artboard). */
export const ROAD_WALKERS: readonly { from: Point; to: Point }[] = [
  { from: project(0.3, 3.55, 0), to: project(9.3, 3.55, 0) },
  { from: project(3.55, 0.3, 0), to: project(3.55, 9.3, 0) },
];

export type IsoBuilding = {
  id: string;
  name: string;
  link: SpotLink | null;
  /** Face paths (SVG path data). */
  top: string;
  left: string;
  right: string;
  door: string;
  /** A small window on the right face. */
  win: string;
  /** Ends before the first road, so the walkers pass in front of it. */
  behindRoad: boolean;
  /** Outline of the whole building, for hover and focus highlights and hit testing. */
  hit: string;
  /** Face fills. */
  colorTop: string;
  colorLeft: string;
  colorRight: string;
  /** Screen point just above the roof, for a label. */
  anchor: Point;
};

export type IsoCity = {
  viewBox: string;
  ground: string;
  slabL: string;
  slabR: string;
  road1: string;
  road2: string;
  /** Back to front, so painting them in order puts nearer buildings on top. */
  buildings: IsoBuilding[];
};

function building(spot: CitySpot): IsoBuilding {
  const { x, y, z, w, d, h } = footprint(spot);
  const top = z + h;
  const doorTop = z + Math.min(0.7, h * 0.4);
  const colors = faceColors(spot.color);
  const winH = Math.min(0.35, h * 0.2);
  const winZ = z + Math.min(Math.max(0.5, h * 0.55), h - winH - 0.05);
  return {
    id: spot.id,
    name: spot.name,
    link: spot.link,
    top: poly([
      project(x, y, top),
      project(x + w, y, top),
      project(x + w, y + d, top),
      project(x, y + d, top),
    ]),
    left: poly([
      project(x, y + d, z),
      project(x + w, y + d, z),
      project(x + w, y + d, top),
      project(x, y + d, top),
    ]),
    right: poly([
      project(x + w, y, z),
      project(x + w, y + d, z),
      project(x + w, y + d, top),
      project(x + w, y, top),
    ]),
    door: poly([
      project(x + w * 0.4, y + d, z),
      project(x + w * 0.6, y + d, z),
      project(x + w * 0.6, y + d, doorTop),
      project(x + w * 0.4, y + d, doorTop),
    ]),
    win: poly([
      project(x + w, y + d * 0.3, winZ),
      project(x + w, y + d * 0.7, winZ),
      project(x + w, y + d * 0.7, winZ + winH),
      project(x + w, y + d * 0.3, winZ + winH),
    ]),
    behindRoad: y + d <= ROAD_START,
    hit: poly([
      project(x, y + d, z),
      project(x + w, y + d, z),
      project(x + w, y, z),
      project(x + w, y, top),
      project(x, y, top),
      project(x, y + d, top),
    ]),
    colorTop: colors.top,
    colorRight: colors.right,
    colorLeft: colors.left,
    anchor: project(x + w / 2, y + d / 2, top),
  };
}

/** The whole drawing: ground slab, two roads and one building per spot, sorted back to front. */
export function buildIsoCity(spots: readonly CitySpot[]): IsoCity {
  const sorted = spots
    .map((spot) => ({ spot, depth: depthOf(footprint(spot)) }))
    .sort((a, b) => a.depth - b.depth || a.spot.id.localeCompare(b.spot.id));
  const S = CITY_SIZE;
  return {
    viewBox: ISO_VIEWBOX,
    ground: poly([
      project(0, 0, 0),
      project(S, 0, 0),
      project(S, S, 0),
      project(0, S, 0),
    ]),
    slabL: poly([
      project(0, S, 0),
      project(S, S, 0),
      project(S, S, -0.4),
      project(0, S, -0.4),
    ]),
    slabR: poly([
      project(S, 0, 0),
      project(S, S, 0),
      project(S, S, -0.4),
      project(S, 0, -0.4),
    ]),
    road1: poly([
      project(0, ROAD_START, 0),
      project(S, ROAD_START, 0),
      project(S, 3.8, 0),
      project(0, 3.8, 0),
    ]),
    road2: poly([
      project(ROAD_START, 0, 0),
      project(3.8, 0, 0),
      project(3.8, S, 0),
      project(ROAD_START, S, 0),
    ]),
    buildings: sorted.map(({ spot }) => building(spot)),
  };
}
