import { describe, expect, it } from "vitest";
import {
  buildIsoCity,
  depthOf,
  faceColors,
  footprint,
  ISO_VIEWBOX,
  mix,
  project,
} from "@/lib/city/iso";
import type { CitySpot } from "@/lib/city/types";

const spot = (id: string, over: Partial<CitySpot> = {}): CitySpot => ({
  id,
  name: `Spot ${id}`,
  description: null,
  position: [5, 5, 0],
  scale: 1,
  color: "#B8C8FF",
  modelUrl: null,
  link: null,
  ...over,
});

describe("project", () => {
  it("matches the home page drawing: origin at (500, 150), x goes right-down, y left-down, z goes up", () => {
    expect(project(0, 0, 0)).toEqual([500, 150]);
    const [rx, ry] = project(1, 0, 0);
    expect(rx).toBeCloseTo(500 + 40 * 0.866);
    expect(ry).toBeCloseTo(150 + 20);
    const [lx, ly] = project(0, 1, 0);
    expect(lx).toBeCloseTo(500 - 40 * 0.866);
    expect(ly).toBeCloseTo(150 + 20);
    expect(project(0, 0, 1)).toEqual([500, 110]);
  });
});

describe("footprint", () => {
  it("is centred on the position and grows with scale", () => {
    const small = footprint({ position: [5, 5, 0], scale: 1 });
    expect(small.w).toBeCloseTo(0.9);
    expect(small.x + small.w / 2).toBeCloseTo(5);
    expect(small.y + small.d / 2).toBeCloseTo(5);
    const big = footprint({ position: [5, 5, 0], scale: 3 });
    expect(big.w).toBeGreaterThan(small.w);
    expect(big.h).toBeGreaterThan(small.h);
  });

  it("keeps the box on the ground slab and above the ground", () => {
    const f = footprint({ position: [10, 0, -1], scale: 3 });
    expect(f.x + f.w).toBeLessThanOrEqual(10 + 1e-9);
    expect(f.y).toBeGreaterThanOrEqual(0);
    expect(f.z).toBe(0);
  });
});

describe("colors", () => {
  it("mixes towards a color and keeps a valid hex", () => {
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
    expect(mix("#123456", "#FFFFFF", 0)).toBe("#123456");
    expect(mix("#123456", "#FFFFFF", 1)).toBe("#ffffff");
  });

  it("paints the right face in the spot color, the top lighter and the left darker", () => {
    const c = faceColors("#4D7CFF");
    expect(c.right).toBe("#4D7CFF");
    const lum = (hex: string) =>
      parseInt(hex.slice(1, 3), 16) +
      parseInt(hex.slice(3, 5), 16) +
      parseInt(hex.slice(5, 7), 16);
    expect(lum(c.top)).toBeGreaterThan(lum(c.right));
    expect(lum(c.left)).toBeLessThan(lum(c.right));
  });
});

describe("buildIsoCity", () => {
  it("returns the ground, roads and no buildings for no spots", () => {
    const city = buildIsoCity([]);
    expect(city.viewBox).toBe(ISO_VIEWBOX);
    expect(city.buildings).toEqual([]);
    expect(city.ground).toMatch(/^M/);
    expect(city.road1).toMatch(/^M/);
    expect(city.road2).toMatch(/^M/);
  });

  it("sorts buildings back to front (small x + y first), with the id as a stable tie-break", () => {
    const city = buildIsoCity([
      spot("c", { position: [8, 8, 0] }),
      spot("b", { position: [5, 5, 0] }),
      spot("a", { position: [2, 2, 0] }),
      spot("z", { position: [4, 6, 0] }), // same depth as "b"
    ]);
    expect(city.buildings.map((b) => b.id)).toEqual(["a", "b", "z", "c"]);
    expect(depthOf(footprint(spot("a", { position: [2, 2, 0] })))).toBeLessThan(
      depthOf(footprint(spot("b"))),
    );
  });

  it("gives each building its faces, door, outline and label point", () => {
    const link = { href: "/music", label: "Open music", external: false };
    const [b] = buildIsoCity([spot("a", { name: "Hall", link })]).buildings;
    expect(b.name).toBe("Hall");
    expect(b.link).toEqual(link);
    for (const path of [b.top, b.left, b.right, b.door, b.hit])
      expect(path).toMatch(/^M[\d. -]+( L[\d. -]+)+ Z$/);
    // The outline is a hexagon: six corners.
    expect(b.hit.split(" L")).toHaveLength(6);
    expect(b.colorRight).toBe("#B8C8FF");
    const f = footprint(spot("a"));
    expect(b.anchor).toEqual(project(f.x + f.w / 2, f.y + f.d / 2, f.z + f.h));
  });

  it("draws a raised building higher on screen than the same one on the ground", () => {
    const [ground] = buildIsoCity([spot("g")]).buildings;
    const [raised] = buildIsoCity([
      spot("r", { position: [5, 5, 2] }),
    ]).buildings;
    expect(raised.anchor[1]).toBeLessThan(ground.anchor[1]);
    expect(raised.anchor[0]).toBe(ground.anchor[0]);
  });

  it("does not change the spots it is given", () => {
    const spots = [spot("b", { position: [8, 8, 0] }), spot("a")];
    const before = JSON.stringify(spots);
    buildIsoCity(spots);
    expect(JSON.stringify(spots)).toBe(before);
  });
});
