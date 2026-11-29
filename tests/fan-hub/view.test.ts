import { describe, expect, it } from "vitest";
import type { HubEra, HubMember } from "@/lib/fan/hub-types";
import {
  anniversaryCountdown,
  cleanNickname,
  dayNumberSince,
  eraColors,
  FALLBACK_ERA,
  ordinal,
  parseStoredTheme,
  resolveTheme,
  safeHex,
  splitRemaining,
  teaserOpen,
  whenText,
} from "@/lib/fan/hub-view";

const member = (id: string, color = "#FFB3D1"): HubMember => ({
  id,
  name: `Member ${id}`,
  nameNative: null,
  color,
  photo: null,
});
const era = (id: string, from = "#111111", to = "#222222"): HubEra => ({
  id,
  title: `Era ${id}`,
  sub: "",
  from,
  to,
});

describe("colors", () => {
  it("lets only #rrggbb into inline styles", () => {
    expect(safeHex("#ffb3d1", "#000000")).toBe("#ffb3d1");
    expect(safeHex(" #FFB3D1 ", "#000000")).toBe("#FFB3D1");
    for (const bad of ["red", "#fff", "url(x)", "#ggg000", "", null, undefined])
      expect(safeHex(bad, "#000000")).toBe("#000000");
  });

  it("falls back per era position, so neighbours differ", () => {
    expect(eraColors("#AAAAAA", null, 0).from).toBe("#AAAAAA");
    expect(eraColors(null, null, 0)).not.toEqual(eraColors(null, null, 1));
    expect(eraColors(null, null, 5)).toEqual(eraColors(null, null, 0));
  });
});

describe("resolveTheme", () => {
  const members = [member("m1", "#FFB3D1"), member("m2", "#B8C8FF")];
  const eras = [era("e1"), era("e2", "#333333", "#444444")];

  it("wears the era, the newest by default", () => {
    const t = resolveTheme(
      { mode: "era", biasId: null, eraId: null },
      members,
      eras,
    );
    expect(t.era.id).toBe("e2");
    expect(t.bias).toBeNull();
    expect([t.tint, t.heroFrom, t.heroTo, t.accent]).toEqual([
      "#333333",
      "#333333",
      "#444444",
      "#444444",
    ]);
    expect(t.label).toBe("Era e2 era");
  });

  it("wears her color in bias mode, and keeps the picked era on the shelf", () => {
    const t = resolveTheme(
      { mode: "bias", biasId: "m1", eraId: "e1" },
      members,
      eras,
    );
    expect(t.bias?.id).toBe("m1");
    expect(t.era.id).toBe("e1");
    expect(t.tint).toBe("#FFB3D1");
    expect(t.heroTo).toBe("#222222");
    expect(t.label).toBe("Member m1’s color");
  });

  it("ignores a bias that is no longer published, and a mode of era", () => {
    expect(
      resolveTheme({ mode: "bias", biasId: "gone", eraId: null }, members, eras)
        .bias,
    ).toBeNull();
    expect(
      resolveTheme({ mode: "era", biasId: "m1", eraId: null }, members, eras)
        .bias,
    ).toBeNull();
  });

  it("still renders with no releases at all", () => {
    const t = resolveTheme({ mode: "era", biasId: null, eraId: null }, [], []);
    expect(t.era).toBe(FALLBACK_ERA);
  });
});

describe("parseStoredTheme", () => {
  const members = [member("m1")];
  const eras = [era("e1")];

  it("keeps a valid choice", () => {
    const raw = JSON.stringify({ mode: "bias", biasId: "m1", eraId: "e1" });
    expect(parseStoredTheme(raw, members, eras)).toEqual({
      mode: "bias",
      biasId: "m1",
      eraId: "e1",
    });
  });

  it("drops unknown ids and refuses anything else", () => {
    expect(
      parseStoredTheme(
        JSON.stringify({ mode: "era", biasId: "x", eraId: "y" }),
        members,
        eras,
      ),
    ).toEqual({ mode: "era", biasId: null, eraId: null });
    for (const raw of [
      null,
      "",
      "not json",
      "null",
      "42",
      JSON.stringify({ mode: "weird" }),
    ])
      expect(parseStoredTheme(raw, members, eras)).toBeNull();
  });
});

describe("countdown math", () => {
  it("splits the remaining time and never goes negative", () => {
    const now = Date.UTC(2026, 0, 1);
    const target = now + ((2 * 24 + 3) * 3600 + 4 * 60 + 5) * 1000;
    expect(splitRemaining(target, now)).toEqual({
      d: 2,
      h: 3,
      m: 4,
      s: 5,
      done: false,
    });
    expect(splitRemaining(now - 5000, now)).toEqual({
      d: 0,
      h: 0,
      m: 0,
      s: 0,
      done: true,
    });
  });

  it("opens a teaser at its unlock time, and keeps one without a time locked", () => {
    const at = "2026-01-01T00:00:00.000Z";
    const ms = Date.parse(at);
    expect(teaserOpen({ unlockAt: at }, ms - 1)).toBe(false);
    expect(teaserOpen({ unlockAt: at }, ms)).toBe(true);
    expect(teaserOpen({ unlockAt: null }, ms)).toBe(false);
  });

  it("shows KST first, then Thailand, with the Thai date when it differs", () => {
    expect(whenText("2027-03-24T15:00:00.000Z")).toBe(
      "Thu, Mar 25, 00:00 KST, which is Wed, Mar 24, 22:00 in Thailand (ICT).",
    );
  });
});

describe("dayNumberSince", () => {
  it("counts the join day as day 1, on the Thai calendar", () => {
    expect(
      dayNumberSince("2026-03-01", Date.parse("2026-03-01T05:00:00Z")),
    ).toBe(1);
    expect(
      dayNumberSince("2026-03-01", Date.parse("2026-03-02T05:00:00Z")),
    ).toBe(2);
    expect(
      dayNumberSince("2026-03-01", Date.parse("2026-03-10T05:00:00Z")),
    ).toBe(10);
  });

  it("turns over at midnight in Thailand (17:00 UTC), not in UTC", () => {
    expect(
      dayNumberSince("2026-03-01", Date.parse("2026-03-01T16:59:59Z")),
    ).toBe(1);
    expect(
      dayNumberSince("2026-03-01", Date.parse("2026-03-01T17:00:00Z")),
    ).toBe(2);
  });

  it("is never below 1, even for a join date in the future", () => {
    expect(
      dayNumberSince("2030-01-01", Date.parse("2026-03-01T00:00:00Z")),
    ).toBe(1);
  });
});

describe("ordinal", () => {
  it("writes English ordinals, including the teens", () => {
    const got = [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal);
    expect(got).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
      "111th",
    ]);
  });
});

describe("anniversaryCountdown (the hero when no countdown is published)", () => {
  const MIDNIGHT_2026 = "2026-03-24T15:00:00.000Z"; // Mar 25 00:00 KST
  const MIDNIGHT_2027 = "2027-03-24T15:00:00.000Z";

  it("counts down to the next Mar 25 at 00:00 KST", () => {
    const c = anniversaryCountdown(
      "2024-03-25",
      "GLLIT",
      new Date("2026-11-29T00:00:00Z"),
    );
    expect(c).toMatchObject({
      id: null,
      kind: "fallback",
      title: "3rd anniversary with GLLIT",
      targetAt: MIDNIGHT_2027,
      teasers: [],
      hasRoom: false,
    });
  });

  it("keeps the same midnight until it has passed, on the day itself", () => {
    const before = new Date(Date.parse(MIDNIGHT_2026) - 1000);
    const exactly = new Date(MIDNIGHT_2026);
    const after = new Date(Date.parse(MIDNIGHT_2026) + 1000);
    expect(anniversaryCountdown("2024-03-25", "G", before)?.targetAt).toBe(
      MIDNIGHT_2026,
    );
    expect(anniversaryCountdown("2024-03-25", "G", exactly)?.targetAt).toBe(
      MIDNIGHT_2026,
    );
    expect(anniversaryCountdown("2024-03-25", "G", after)?.targetAt).toBe(
      MIDNIGHT_2027,
    );
    expect(anniversaryCountdown("2024-03-25", "G", before)?.title).toBe(
      "2nd anniversary with G",
    );
  });

  it("is null, not a crash, for a debut date that is not a date", () => {
    const now = new Date("2026-01-01T00:00:00Z");
    expect(anniversaryCountdown("2024-02-30", "G", now)).toBeNull();
    expect(anniversaryCountdown("garbage", "G", now)).toBeNull();
  });
});

describe("cleanNickname", () => {
  it("trims, and accepts 1 to 30 characters", () => {
    expect(cleanNickname("  Mina  ")).toBe("Mina");
    expect(cleanNickname("a")).toBe("a");
    expect(cleanNickname("a".repeat(30))).toBe("a".repeat(30));
  });

  it("refuses empty, too long, and control characters", () => {
    expect(cleanNickname("")).toBeNull();
    expect(cleanNickname("   ")).toBeNull();
    expect(cleanNickname("a".repeat(31))).toBeNull();
    expect(cleanNickname("two\nlines")).toBeNull();
    expect(cleanNickname("nul\u0000")).toBeNull();
  });

  it("counts characters, as the database does, not UTF-16 units", () => {
    expect(cleanNickname("💗".repeat(30))).toBe("💗".repeat(30));
    expect(cleanNickname("💗".repeat(31))).toBeNull();
  });
});
