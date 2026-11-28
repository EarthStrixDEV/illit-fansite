import { describe, expect, it } from "vitest";
import { buildCity } from "@/lib/home/city-teaser";

describe("buildCity", () => {
  const city = buildCity();

  it("draws the ground, two slab sides, two roads and nine buildings", () => {
    for (const d of [
      city.ground,
      city.slabL,
      city.slabR,
      city.road1,
      city.road2,
    ])
      expect(d).toMatch(/^M[\d. -]+( L[\d. -]+){3} Z$/);
    expect(city.blocks).toHaveLength(9);
  });

  it("projects the ground as an isometric diamond around x = 500", () => {
    // (0,0) is the top corner, (10,0) the right, (10,10) the bottom, (0,10) the left.
    expect(city.ground).toBe(
      "M500.0 150.0 L846.4 350.0 L500.0 550.0 L153.6 350.0 Z",
    );
  });

  it("gives every building three faces and a door, all valid paths", () => {
    for (const b of city.blocks)
      for (const d of [b.top, b.left, b.right, b.door])
        expect(d).toMatch(/^M[\d. -]+( L[\d. -]+){3} Z$/);
  });

  it("uses only #rrggbb colors", () => {
    for (const b of city.blocks)
      for (const c of [b.colorTop, b.colorLeft, b.colorRight])
        expect(c).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it("paints buildings back to front, so a nearer one is drawn later", () => {
    // The pink landmark in the back corner comes first, the yellow one in the front corner last.
    const colors = city.blocks.map((b) => b.colorTop);
    expect(colors[0]).toBe("#FFC2DC");
    expect(colors.at(-1)).toBe("#FFF3B0");
    expect(new Set(city.blocks.map((b) => b.top)).size).toBe(
      city.blocks.length,
    );
  });

  it("is deterministic", () => {
    expect(buildCity()).toEqual(city);
  });
});
