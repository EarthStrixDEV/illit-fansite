import { describe, expect, it } from "vitest";
import {
  completeness,
  formatBirthday,
  slugify,
} from "@/lib/members/admin-view";

const full = {
  stageName: "Yunah",
  nameNative: "윤아",
  birthDate: "2004-01-15",
  nationality: "South Korean",
  position: ["Vocal"],
  realName: "Song Yun-ah",
  bio: "Bio",
  avatarId: "a",
  facts: [{ sourceUrl: "https://example.com" }],
};

describe("completeness", () => {
  it("counts all ten items and is ready", () => {
    expect(completeness(full)).toEqual({ filled: 10, total: 10, ready: true });
  });

  it("scores a bare member 1 of 10 (stage name only) and needs data", () => {
    const bare = {
      stageName: "X",
      nameNative: null,
      birthDate: null,
      nationality: null,
      position: [],
      realName: null,
      bio: null,
      avatarId: null,
      facts: [],
    };
    expect(completeness(bare)).toEqual({ filled: 1, total: 10, ready: false });
  });

  it("is ready from 8 and not at 7", () => {
    // No avatar and no facts: 10 - avatar - a fact - facts sourced = 7.
    const seven = completeness({ ...full, avatarId: null, facts: [] });
    expect(seven).toEqual({ filled: 7, total: 10, ready: false });
    expect(completeness({ ...full, avatarId: null }).filled).toBe(9);
    const eight = completeness({ ...full, avatarId: null, bio: "  " });
    expect(eight).toEqual({ filled: 8, total: 10, ready: true });
  });

  it("counts a fact without a source as a fact but not as sourced", () => {
    const mixed = [{ sourceUrl: "https://a.b" }, { sourceUrl: " " }];
    expect(completeness({ ...full, facts: mixed }).filled).toBe(9);
    expect(completeness({ ...full, facts: [{ sourceUrl: null }] }).filled).toBe(
      9,
    );
  });

  it("does not count blank text or an all-blank position", () => {
    expect(
      completeness({ ...full, nameNative: "  ", position: [" "] }).filled,
    ).toBe(8);
  });
});

describe("view helpers", () => {
  it("formats a birthday", () => {
    expect(formatBirthday("2004-01-15")).toBe("Jan 15, 2004");
    expect(formatBirthday(null)).toBe("—");
  });

  it("makes a slug from a stage name", () => {
    expect(slugify("Yun-ah Kim")).toBe("yun-ah-kim");
    expect(slugify("  Mōka!! ")).toBe("moka");
    expect(slugify("윤아")).toBe("");
  });
});
