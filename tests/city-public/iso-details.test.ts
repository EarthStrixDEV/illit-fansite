import { describe, expect, it } from "vitest";
import { buildIsoCity, footprint, project, ROAD_WALKERS } from "@/lib/city/iso";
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

describe("building details", () => {
  it("draws a window on every building, even the smallest", () => {
    for (const scale of [0.2, 1, 3]) {
      const [b] = buildIsoCity([spot("a", { scale })]).buildings;
      expect(b.win).toMatch(/^M[\d. -]+( L[\d. -]+)+ Z$/);
      expect(b.win.split(" L")).toHaveLength(4);
    }
  });

  it("keeps the window on the wall: below the roof line and above the ground line", () => {
    const sp = spot("a", { scale: 0.2 });
    const f = footprint(sp);
    const [b] = buildIsoCity([sp]).buildings;
    const corners = b.win
      .replace(/[MZ]/g, "")
      .split("L")
      .map((pt) => pt.trim().split(" ").map(Number));
    // Corners run bottom-front, bottom-back, top-back, top-front, on the right face at x + w.
    const at = (frac: number, z: number) =>
      project(f.x + f.w, f.y + f.d * frac, z)[1];
    expect(corners).toHaveLength(4);
    expect(corners[2][1]).toBeGreaterThan(at(0.7, f.z + f.h));
    expect(corners[3][1]).toBeGreaterThan(at(0.3, f.z + f.h));
    expect(corners[0][1]).toBeLessThan(at(0.3, f.z));
    expect(corners[1][1]).toBeLessThan(at(0.7, f.z));
  });

  it("marks a building that ends before the first road as behind it", () => {
    const { buildings } = buildIsoCity([
      spot("back", { position: [2, 1.5, 0] }),
      spot("front", { position: [2, 6, 0] }),
    ]);
    const byId = Object.fromEntries(buildings.map((b) => [b.id, b]));
    expect(byId.back.behindRoad).toBe(true);
    expect(byId.front.behindRoad).toBe(false);
  });
});

describe("ROAD_WALKERS", () => {
  it("walks along the middle of each road, from one edge of the ground to the other", () => {
    const [a, b] = ROAD_WALKERS;
    expect(a.from).toEqual(project(0.3, 3.55, 0));
    expect(a.to).toEqual(project(9.3, 3.55, 0));
    expect(b.from).toEqual(project(3.55, 0.3, 0));
    expect(b.to).toEqual(project(3.55, 9.3, 0));
  });
});
