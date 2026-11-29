import { describe, expect, it } from "vitest";
import { STAR_BURST_COUNT, starBurstPiece } from "@/lib/game/public-view";

describe("starBurstPiece", () => {
  it("is the same star every time, so server and browser agree", () => {
    for (let i = 0; i < STAR_BURST_COUNT; i++)
      expect(starBurstPiece(i)).toEqual(starBurstPiece(i));
  });

  it("fans the stars round the card: the first goes right, the opposite one goes left", () => {
    expect(starBurstPiece(0).dx).toBeGreaterThan(0);
    expect(Math.abs(starBurstPiece(0).dy)).toBeLessThanOrEqual(1);
    expect(starBurstPiece(STAR_BURST_COUNT / 2).dx).toBeLessThan(0);
  });

  it("gives every star a size, a delay and a brand color", () => {
    for (let i = 0; i < STAR_BURST_COUNT; i++) {
      const p = starBurstPiece(i);
      expect(p.size).toBeGreaterThanOrEqual(14);
      expect(p.size).toBeLessThanOrEqual(26);
      expect(p.delay).toBeGreaterThanOrEqual(0);
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
