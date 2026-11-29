import { mkdirSync, writeFileSync } from "node:fs";
import { imageSize } from "image-size";
import { describe, expect, it } from "vitest";
import { buildSlides, type WrappedData } from "@/lib/fan/wrapped";
import { renderSlidePng } from "@/lib/fan/wrapped-image";

const data: WrappedData = {
  v: 1,
  year: 2027,
  fandomName: "GLLIT",
  nickname: "Sample Fan",
  score: 40,
  rank: 2,
  fans: 40,
  activeDays: 30,
  logins: 25,
  liveAttended: 3,
  cardsAdded: 4,
  binder: { have: 5, want: 2, total: 10 },
  bias: { id: "m", name: "Sample Member", color: "#FF0066", have: 3 },
  fandom: { fans: 40, actions: 900 },
  images: [],
};

describe("renderSlidePng (the real next/og renderer)", () => {
  it("draws every slide as a 1080x1920 PNG, also for a nickname the font cannot draw", async () => {
    const slides = buildSlides(data);
    for (const [name, i] of [
      ["Sample Fan", 0],
      ["글릿", slides.length - 1],
    ] as const) {
      const png = await renderSlidePng(
        slides[i],
        i,
        slides.length,
        name,
        data.fandomName,
      );
      // WRAPPED_PNG_DIR=<dir> keeps the PNGs for a look
      if (process.env.WRAPPED_PNG_DIR) {
        mkdirSync(process.env.WRAPPED_PNG_DIR, { recursive: true });
        writeFileSync(`${process.env.WRAPPED_PNG_DIR}/slide-${i}.png`, png);
      }
      expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
      expect(imageSize(png)).toMatchObject({
        type: "png",
        width: 1080,
        height: 1920,
      });
    }
  }, 60_000);
});
