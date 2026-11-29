import { describe, expect, it } from "vitest";
import {
  bigFontSize,
  binderPercent,
  buildSlides,
  currentWrappedYear,
  imageNickname,
  lighten,
  MIN_FANS_FOR_RANK,
  parseYear,
  shareText,
  topPercent,
  WrappedData,
  WRAPPED_FIRST_YEAR,
} from "@/lib/fan/wrapped";

const data = (over: Partial<WrappedData> = {}): WrappedData => ({
  v: 1,
  year: 2027,
  fandomName: "GLLIT",
  nickname: "Fan",
  score: 40,
  rank: 2,
  fans: 40,
  activeDays: 30,
  logins: 25,
  liveAttended: 3,
  cardsAdded: 4,
  binder: { have: 5, want: 2, total: 10 },
  bias: { id: "m", name: "Test Member", color: "#FF0066", have: 3 },
  fandom: { fans: 40, actions: 900 },
  images: [],
  ...over,
});

describe("percentile", () => {
  it("is the top X% of fans, never below 1% or above 100%", () => {
    expect(topPercent(1, 40)).toBe(3);
    expect(topPercent(2, 40)).toBe(5);
    expect(topPercent(40, 40)).toBe(100);
    expect(topPercent(1, 1000)).toBe(1);
    expect(topPercent(1, 0)).toBe(100);
  });
  it("binder percent is rounded and capped", () => {
    expect(binderPercent({ have: 7, total: 10 })).toBe(70);
    expect(binderPercent({ have: 1, total: 3 })).toBe(33);
    expect(binderPercent({ have: 12, total: 10 })).toBe(100);
    expect(binderPercent({ have: 0, total: 0 })).toBe(0);
  });
});

describe("buildSlides", () => {
  it("builds the five slides from real data, with the fandom name and a percentile only", () => {
    const slides = buildSlides(data());
    expect(slides.map((s) => s.id)).toEqual([
      "intro",
      "days",
      "rank",
      "binder",
      "bias",
    ]);
    const rank = slides.find((s) => s.id === "rank")!;
    expect(rank.big).toBe("Top 5%");
    expect(rank.line).toBe("Of GLLIT on this site");
    expect(slides.find((s) => s.id === "days")).toMatchObject({
      big: "30",
      sub: "25 login days · 3 live rooms",
    });
    expect(slides.find((s) => s.id === "binder")).toMatchObject({
      big: "50%",
      line: "5 cards collected",
      sub: "4 added in 2027 · 2 on your wish list.",
    });
    expect(slides.find((s) => s.id === "bias")).toMatchObject({
      big: "Test Member",
      line: "3 cards in your binder",
    });
  });

  it("never builds a stream-minutes or most-played card", () => {
    const text = JSON.stringify(buildSlides(data())).toLowerCase();
    expect(text).not.toMatch(/stream|most played|hours|track/);
  });

  it("leaves out the slides with no data behind them", () => {
    const ids = (d: WrappedData) => buildSlides(d).map((s) => s.id);
    expect(
      ids(data({ activeDays: 0, logins: 0, liveAttended: 0 })),
    ).not.toContain("days");
    expect(ids(data({ fans: MIN_FANS_FOR_RANK - 1 }))).not.toContain("rank");
    expect(ids(data({ fans: MIN_FANS_FOR_RANK }))).toContain("rank");
    expect(
      ids(data({ binder: { have: 0, want: 0, total: 10 } })),
    ).not.toContain("binder");
    expect(ids(data({ binder: { have: 0, want: 1, total: 10 } }))).toContain(
      "binder",
    );
    expect(ids(data({ binder: { have: 3, want: 0, total: 0 } }))).not.toContain(
      "binder",
    );
    expect(ids(data({ bias: null }))).not.toContain("bias");
  });

  it("handles singular counts and a bias with no cards", () => {
    const slides = buildSlides(
      data({
        activeDays: 1,
        logins: 1,
        liveAttended: 0,
        cardsAdded: 0,
        binder: { have: 1, want: 0, total: 10 },
        bias: { id: "m", name: "Test Member", color: "#FF0066", have: 0 },
      }),
    );
    expect(slides.find((s) => s.id === "days")).toMatchObject({
      line: "day you showed up",
      sub: "1 login day",
    });
    expect(slides.find((s) => s.id === "binder")).toMatchObject({
      line: "1 card collected",
      sub: "Nothing left on your wish list.",
    });
    expect(slides.find((s) => s.id === "bias")?.line).toBe(
      "Your bias for 2027",
    );
  });

  it("softens a dark member color so the dark text stays readable", () => {
    const bg = buildSlides(
      data({ bias: { id: "m", name: "M", color: "#000000", have: 0 } }),
    ).find((s) => s.id === "bias")!.bg;
    expect(bg).toContain("#595959");
    expect(lighten("#000000", 1)).toBe("#ffffff");
    expect(lighten("#FF0066", 0)).toBe("#ff0066");
  });

  it("sizes a long stage name down", () => {
    expect(bigFontSize("2027")).toBe(76);
    expect(bigFontSize("Top 3%")).toBe(76);
    expect(bigFontSize("Top 10%")).toBe(52);
    expect(bigFontSize("A Long Stage Name")).toBe(36);
  });
});

describe("years", () => {
  it("accepts a four-digit year from the first Wrapped year to this year", () => {
    expect(parseYear("2027", 2027)).toBe(2027);
    expect(parseYear(String(WRAPPED_FIRST_YEAR), 2027)).toBe(
      WRAPPED_FIRST_YEAR,
    );
    expect(parseYear("2028", 2027)).toBeNull();
    expect(parseYear(String(WRAPPED_FIRST_YEAR - 1), 2027)).toBeNull();
    expect(parseYear("27", 2027)).toBeNull();
    expect(parseYear("2027x", 2027)).toBeNull();
    expect(parseYear("-2027", 2027)).toBeNull();
  });
  it("the current year follows Thai time", () => {
    // 2026-12-31 17:30Z is Jan 1 2027, 00:30 in Bangkok
    expect(currentWrappedYear(new Date("2026-12-31T17:30:00Z"))).toBe(2027);
    expect(currentWrappedYear(new Date("2026-12-31T16:30:00Z"))).toBe(2026);
  });
});

describe("share and image text", () => {
  it("the share text only says what the slides say", () => {
    expect(shareText(data())).toBe(
      "My GLLIT Wrapped 2027: 30 days with ILLIT. I'm in the Top 5% of GLLIT. #ILLIT #GLLIT",
    );
    expect(shareText(data({ fans: 3 }))).not.toContain("Top");
  });
  it("leaves a nickname the image font cannot draw off the PNG", () => {
    expect(imageNickname(" Sample Fan ")).toBe("Sample Fan");
    expect(imageNickname("Zoë")).toBe("Zoë");
    expect(imageNickname("글릿")).toBeNull();
    expect(imageNickname("แฟนคลับ")).toBeNull();
    expect(imageNickname("")).toBeNull();
  });
});

describe("snapshot shape", () => {
  it("accepts a snapshot without images or fandom name yet, and rejects a bad one", () => {
    const { images, fandomName, ...older } = data();
    void images;
    void fandomName;
    expect(WrappedData.parse(older)).toMatchObject({
      images: [],
      fandomName: "GLLIT",
    });
    expect(WrappedData.safeParse({}).success).toBe(false);
    expect(
      WrappedData.safeParse({
        ...data(),
        bias: { id: "m", name: "M", color: "red", have: 0 },
      }).success,
    ).toBe(false);
  });
});
