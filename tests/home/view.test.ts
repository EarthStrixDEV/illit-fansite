import { describe, expect, it } from "vitest";
import type { EraSlide, HeroSlide, HomeMember } from "@/lib/home/types";
import {
  eraCaption,
  eraSlides,
  homeTitle,
  leadTrack,
  MAX_ERAS,
  MAX_TITLE_TRACKS,
  memberDetails,
  membersHeading,
  pickCarousel,
  safeCtaUrl,
  titleTrackItems,
} from "@/lib/home/view";
import type { MusicAlbum, MusicTrack } from "@/lib/music/public-types";

const track = (n: number, over: Partial<MusicTrack> = {}): MusicTrack => ({
  id: `t${n}`,
  trackNo: n,
  title: `Track ${n}`,
  durationSec: null,
  isTitleTrack: false,
  spotifyUrl: null,
  youtubeUrl: null,
  ...over,
});

const album = (
  slug: string,
  date: string | null,
  over: Partial<MusicAlbum> = {},
): MusicAlbum => ({
  slug,
  title: slug.toUpperCase(),
  albumType: "mini_album",
  group: "album",
  releaseDate: date,
  year: date?.slice(0, 4) ?? null,
  cover: null,
  themeFrom: "#FF4F9A",
  themeTo: "#4D7CFF",
  spotifyUrl: null,
  tracklistComplete: false,
  tracks: [],
  ...over,
});

const slide = (id: string): HeroSlide => ({
  id,
  image: {
    url: "https://x/y.jpg",
    alt: "",
    credit: "c",
    width: null,
    height: null,
  },
  headline: null,
  subline: null,
  ctaLabel: null,
  ctaUrl: null,
});

describe("safeCtaUrl", () => {
  it("accepts a same-site path and an http(s) URL", () => {
    expect(safeCtaUrl("/music")).toBe("/music");
    expect(safeCtaUrl(" /blog/post-1?x=1#top ")).toBe("/blog/post-1?x=1#top");
    expect(safeCtaUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeCtaUrl("http://example.com")).toBe("http://example.com/");
  });

  it("rejects protocol-relative, script and other schemes, and blanks", () => {
    for (const bad of [
      "//evil.example",
      "/\\evil.example",
      "javascript:alert(1)",
      "data:text/html,x",
      "mailto:a@b.c",
      "music",
      "/a b",
      "",
      "   ",
      null,
      undefined,
    ])
      expect(safeCtaUrl(bad)).toBeNull();
  });
});

describe("eras", () => {
  const albums = [
    album("old", "2024-03-25", { tracks: [track(1, { isTitleTrack: true })] }),
    album("undated", null),
    album("new", "2025-06-16", {
      albumType: "single_album",
      tracks: [track(2), track(1, { title: "Lead", isTitleTrack: true })],
    }),
  ];

  it("lists releases newest first with undated ones last", () => {
    expect(eraSlides(albums).map((e) => e.slug)).toEqual([
      "new",
      "old",
      "undated",
    ]);
  });

  it("uses the title track as the lead and claims none when none is marked", () => {
    const eras = eraSlides(albums);
    expect(eras[0]).toMatchObject({
      kindLabel: "Single album",
      leadTrack: "Lead",
    });
    expect(eras[2].leadTrack).toBeNull();
    expect(leadTrack(album("x", null))).toBeNull();
  });

  it("carries the era gradient and caps the list", () => {
    expect(eraSlides(albums)[0].gradient).toBe(
      "linear-gradient(135deg, #FF4F9A, #4D7CFF)",
    );
    const many = Array.from({ length: MAX_ERAS + 3 }, (_, i) =>
      album(`a${i}`, `2024-01-${String(i + 1).padStart(2, "0")}`),
    );
    expect(eraSlides(many)).toHaveLength(MAX_ERAS);
  });

  it("writes the caption from what is known", () => {
    const base: EraSlide = {
      slug: "s",
      title: "T",
      kindLabel: "Mini album",
      releaseDate: "2024-03-25",
      leadTrack: "Magnetic",
      gradient: "",
      cover: null,
    };
    expect(eraCaption(base)).toBe("Mini album · Mar 25, 2024 · “Magnetic”");
    expect(eraCaption({ ...base, releaseDate: null, leadTrack: null })).toBe(
      "Mini album",
    );
  });
});

describe("pickCarousel", () => {
  const albums = [album("a", "2024-01-01")];

  it("prefers live hero slides", () => {
    expect(pickCarousel([slide("1")], albums)?.kind).toBe("hero");
  });

  it("falls back to the releases, and is null with neither", () => {
    expect(pickCarousel([], albums)?.kind).toBe("eras");
    expect(pickCarousel([], [])).toBeNull();
  });
});

describe("titleTrackItems", () => {
  it("lists title tracks only, newest release first, track order within a release", () => {
    const items = titleTrackItems([
      album("old", "2024-01-01", {
        tracks: [track(1, { title: "Old Title", isTitleTrack: true })],
      }),
      album("new", "2025-01-01", {
        tracks: [
          track(3, { title: "New B", isTitleTrack: true }),
          track(1, { title: "New A", isTitleTrack: true }),
          track(2, { title: "Not a title track" }),
        ],
      }),
    ]);
    expect(items.map((i) => i.title)).toEqual(["New A", "New B", "Old Title"]);
  });

  it("caps the list and skips releases without a title track", () => {
    const albums = Array.from({ length: 8 }, (_, i) =>
      album(`a${i}`, `2024-0${i + 1}-01`, {
        tracks: [track(1, { isTitleTrack: true })],
      }),
    );
    expect(titleTrackItems(albums)).toHaveLength(MAX_TITLE_TRACKS);
    expect(
      titleTrackItems([album("none", "2024-01-01", { tracks: [track(1)] })]),
    ).toEqual([]);
  });

  it("only embeds an official Spotify link and otherwise links out", () => {
    const [embedded, linked, bare] = titleTrackItems([
      album("a", "2025-03-01", {
        tracks: [
          track(1, {
            isTitleTrack: true,
            spotifyUrl: "https://open.spotify.com/track/0000000000000000000001",
          }),
        ],
      }),
      album("b", "2025-02-01", {
        tracks: [
          track(1, {
            isTitleTrack: true,
            spotifyUrl: "https://example.com/song",
          }),
        ],
      }),
      album("c", "2025-01-01", { tracks: [track(1, { isTitleTrack: true })] }),
    ]);
    expect(embedded.embed?.url).toBe(
      "https://open.spotify.com/embed/track/0000000000000000000001",
    );
    expect(linked.embed).toBeNull();
    expect(linked.listenUrl).toBe("https://example.com/song");
    expect(bare).toMatchObject({ embed: null, listenUrl: null });
  });
});

describe("member cards", () => {
  const member: HomeMember = {
    slug: "m",
    stageName: "M",
    nameNative: null,
    colorHex: "#FFB3D1",
    birthDate: "2007-06-26",
    nationality: "Nation",
    avatar: null,
    fact: "Label: value",
  };

  it("lists the back-of-card lines that are known, in order", () => {
    expect(memberDetails(member)).toEqual([
      "Born Jun 26, 2007",
      "Nation",
      "Label: value",
    ]);
  });

  it("leaves out what is unknown, including the fact line", () => {
    expect(
      memberDetails({
        ...member,
        birthDate: null,
        nationality: null,
        fact: null,
      }),
    ).toEqual([]);
    expect(memberDetails({ ...member, fact: null })).toEqual([
      "Born Jun 26, 2007",
      "Nation",
    ]);
  });

  it("titles the row by how many members there are", () => {
    expect(membersHeading(5)).toBe("Meet the five");
    expect(membersHeading(4)).toBe("Meet the members");
  });
});

describe("homeTitle", () => {
  it("marks the site name as unofficial unless it already says so", () => {
    expect(homeTitle("ILLIT Fan Site")).toBe("ILLIT Fan Site (unofficial)");
    expect(homeTitle("ILLIT Unofficial Fan Site")).toBe(
      "ILLIT Unofficial Fan Site",
    );
  });
});
