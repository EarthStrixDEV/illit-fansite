// The isometric mini-city drawing on the home page, ported from the artboard's `buildCity()`.
// Pure: it returns SVG path data only, so the page renders it on the server.

/** SVG viewBox the drawing is made for. */
export const CITY_VIEWBOX = "0 20 1000 560";

type Point = readonly [number, number];

/** A building footprint (x, y, width, depth) and height in city units, with its top / right / left colors. */
type Building = {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  c: readonly [top: string, right: string, left: string];
};

export type CityBlock = {
  left: string;
  right: string;
  top: string;
  door: string;
  colorLeft: string;
  colorRight: string;
  colorTop: string;
};

export type CityTeaser = {
  ground: string;
  slabL: string;
  slabR: string;
  road1: string;
  road2: string;
  /** Back to front, so painting them in order puts nearer buildings on top. */
  blocks: CityBlock[];
};

const U = 40;
const CX = 500;
const CY = 150;

/** City (x, y, z) to screen (x, y). */
const project = (x: number, y: number, z: number): Point => [
  CX + (x - y) * U * 0.866,
  CY + (x + y) * U * 0.5 - z * U,
];

const poly = (points: Point[]): string =>
  "M" +
  points.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" L") +
  " Z";

const HOUSE_SIDES = ["#FFFFFF", "#E3E8F7"] as const;

// Four landmarks around the edge and the five member houses in the middle (one pastel color each).
const BUILDINGS: Building[] = [
  { x: 1, y: 1, w: 2, d: 2, h: 2.2, c: ["#FFC2DC", "#FF8CC0", "#FF4F9A"] },
  {
    x: 5.6,
    y: 0.8,
    w: 3.2,
    d: 2.2,
    h: 3,
    c: ["#C9D6FF", "#8FA9FF", "#4D7CFF"],
  },
  { x: 1, y: 5, w: 2, d: 2.4, h: 2.6, c: ["#C8F3EA", "#8BE8D4", "#4FC7AE"] },
  { x: 6.4, y: 6.2, w: 2, d: 2, h: 1.6, c: ["#FFF3B0", "#FFE66D", "#E9C93A"] },
  { x: 4.1, y: 4.2, w: 0.9, d: 0.9, h: 1.1, c: ["#FFB3D1", ...HOUSE_SIDES] },
  { x: 5.3, y: 4.2, w: 0.9, d: 0.9, h: 1.3, c: ["#B8C8FF", ...HOUSE_SIDES] },
  { x: 4.1, y: 5.4, w: 0.9, d: 0.9, h: 1.0, c: ["#FFD9A8", ...HOUSE_SIDES] },
  { x: 5.3, y: 5.4, w: 0.9, d: 0.9, h: 1.2, c: ["#A8EBD9", ...HOUSE_SIDES] },
  { x: 4.7, y: 6.6, w: 0.9, d: 0.9, h: 1.15, c: ["#E0C4FF", ...HOUSE_SIDES] },
];

function block(b: Building): CityBlock {
  const { x, y, w, d, h } = b;
  const doorTop = Math.min(0.7, h * 0.4);
  return {
    top: poly([
      project(x, y, h),
      project(x + w, y, h),
      project(x + w, y + d, h),
      project(x, y + d, h),
    ]),
    left: poly([
      project(x, y + d, 0),
      project(x + w, y + d, 0),
      project(x + w, y + d, h),
      project(x, y + d, h),
    ]),
    right: poly([
      project(x + w, y, 0),
      project(x + w, y + d, 0),
      project(x + w, y + d, h),
      project(x + w, y, h),
    ]),
    door: poly([
      project(x + w * 0.4, y + d, 0),
      project(x + w * 0.6, y + d, 0),
      project(x + w * 0.6, y + d, doorTop),
      project(x + w * 0.4, y + d, doorTop),
    ]),
    colorTop: b.c[0],
    colorRight: b.c[1],
    colorLeft: b.c[2],
  };
}

/** How far back a building stands (its footprint centre, x + y): smaller is farther from the viewer. */
const depth = (b: Building) => b.x + b.w / 2 + b.y + b.d / 2;

/** The whole drawing: ground slab, two roads and the buildings sorted back to front. */
export function buildCity(): CityTeaser {
  const blocks = [...BUILDINGS].sort((a, b) => depth(a) - depth(b)).map(block);
  return {
    ground: poly([
      project(0, 0, 0),
      project(10, 0, 0),
      project(10, 10, 0),
      project(0, 10, 0),
    ]),
    slabL: poly([
      project(0, 10, 0),
      project(10, 10, 0),
      project(10, 10, -0.4),
      project(0, 10, -0.4),
    ]),
    slabR: poly([
      project(10, 0, 0),
      project(10, 10, 0),
      project(10, 10, -0.4),
      project(10, 0, -0.4),
    ]),
    road1: poly([
      project(0, 3.3, 0),
      project(10, 3.3, 0),
      project(10, 3.8, 0),
      project(0, 3.8, 0),
    ]),
    road2: poly([
      project(3.3, 0, 0),
      project(3.8, 0, 0),
      project(3.8, 10, 0),
      project(3.3, 10, 0),
    ]),
    blocks,
  };
}
