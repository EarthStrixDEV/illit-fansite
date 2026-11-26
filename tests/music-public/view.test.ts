import { describe, expect, it } from "vitest";
import type { MusicAlbum, MusicTrack } from "@/lib/music/public-types";
import {
  albumGradient,
  buildQueue,
  eraDot,
  eraEntries,
  eraGradient,
  filterByTab,
  insertNext,
  latestRelease,
  leadKey,
  musicVideos,
  orderTracks,
  releaseLine,
  resolveSpotify,
  sortAlbums,
  stepIndex,
  upNext,
  validHex,
} from "@/lib/music/public-view";
import { albumGroup, type AlbumType } from "@/lib/music/types";

const SP_TRACK = "https://open.spotify.com/track/0000000000000000000001";
const SP_ALBUM = "https://open.spotify.com/album/0000000000000000000002";

let n = 0;
const track = (over: Partial<MusicTrack> = {}): MusicTrack => ({
  id: `t${++n}`,
  trackNo: 1,
  title: `Track ${n}`,
  durationSec: null,
  isTitleTrack: false,
  spotifyUrl: null,
  youtubeUrl: null,
  ...over,
});

const album = (
  slug: string,
  releaseDate: string | null,
  over: Partial<MusicAlbum> & { albumType?: AlbumType } = {},
): MusicAlbum => {
  const albumType = over.albumType ?? "mini_album";
  return {
    slug,
    title: slug,
    albumType,
    group: albumGroup(albumType),
    releaseDate,
    year: releaseDate?.slice(0, 4) ?? null,
    cover: null,
    themeFrom: null,
    themeTo: null,
    spotifyUrl: null,
    tracklistComplete: false,
    tracks: [],
    ...over,
  };
};

describe("era colors", () => {
  it("accepts only #rrggbb", () => {
    expect(validHex("#FF4F9A")).toBe("#FF4F9A");
    expect(validHex(" #ff4f9a ")).toBe("#ff4f9a");
    for (const bad of [
      "red",
      "#fff",
      "#12345",
      "#12345g",
      "url(x)",
      "",
      null,
      undefined,
    ])
      expect(validHex(bad)).toBeNull();
  });

  it("builds a gradient from the two era colors", () => {
    expect(eraGradient("#FF4F9A", "#4D7CFF")).toBe(
      "linear-gradient(135deg, #FF4F9A, #4D7CFF)",
    );
  });

  it("never lets an invalid color into the CSS, and falls back to a neutral gradient", () => {
    const evil = "red; background: url(//evil.example)";
    const css = eraGradient(evil, "#4D7CFF");
    expect(css).not.toContain("evil");
    expect(css).toContain("#4D7CFF");
    expect(eraGradient(null, null)).toBe(eraGradient("nope", "also nope"));
    expect(eraGradient(null, null)).toMatch(
      /^linear-gradient\(135deg, #[0-9A-F]{6}, #[0-9A-F]{6}\)$/,
    );
  });

  it("uses an album's own colors for its gradient and timeline dot", () => {
    const a = album("a", "2025-01-01", {
      themeFrom: "#112233",
      themeTo: "#445566",
    });
    expect(albumGradient(a)).toBe("linear-gradient(135deg, #112233, #445566)");
    expect(eraDot(a)).toBe("#112233");
    expect(eraDot(album("b", null, { themeTo: "#445566" }))).toBe("#445566");
    expect(eraDot(album("c", null))).toMatch(/^#[0-9A-F]{6}$/);
  });
});

describe("albums", () => {
  const list = [
    album("undated", null),
    album("old", "2024-03-25"),
    album("new", "2025-06-16"),
    album("b-same-day", "2024-10-21"),
    album("a-same-day", "2024-10-21"),
  ];

  it("sorts newest first, same-day releases by title, undated last, without changing the input", () => {
    const before = list.map((a) => a.slug);
    expect(sortAlbums(list).map((a) => a.slug)).toEqual([
      "new",
      "a-same-day",
      "b-same-day",
      "old",
      "undated",
    ]);
    expect(list.map((a) => a.slug)).toEqual(before);
  });

  it("filters by tab using the album group", () => {
    const mixed = [
      album("ep", "2024-03-25", { albumType: "mini_album" }),
      album("sa", "2025-11-24", { albumType: "single_album" }),
      album("jp", "2025-02-14", { albumType: "japanese_single" }),
      album("ds", "2025-03-01", { albumType: "digital_single" }),
      album("ost", "2025-11-04", { albumType: "collab_ost" }),
      album("promo", "2025-12-01", { albumType: "promo_single" }),
    ];
    const slugs = (tab: Parameters<typeof filterByTab>[1]) =>
      filterByTab(mixed, tab).map((a) => a.slug);
    expect(slugs("all")).toHaveLength(6);
    expect(slugs("album")).toEqual(["ep", "sa"]);
    expect(slugs("single")).toEqual(["jp", "ds"]);
    expect(slugs("other")).toEqual(["ost", "promo"]);
  });

  it("finds the newest dated release, or none when no release has a date", () => {
    expect(latestRelease(list)?.slug).toBe("new");
    expect(latestRelease([album("x", null), album("y", null)])).toBeNull();
    expect(latestRelease([])).toBeNull();
  });

  it("lists the era timeline oldest first and leaves out undated albums", () => {
    expect(eraEntries(list).map((a) => a.slug)).toEqual([
      "old",
      "a-same-day",
      "b-same-day",
      "new",
    ]);
  });

  it("describes a release by year and type, without a year when undated", () => {
    expect(releaseLine(album("x", "2024-03-25"))).toBe("2024 · Mini album");
    expect(releaseLine(album("y", null, { albumType: "collab_ost" }))).toBe(
      "Collab / OST",
    );
  });
});

describe("embed resolution", () => {
  const a = album("a", "2025-01-01", { spotifyUrl: SP_ALBUM });

  it("prefers the track's own embeddable link", () => {
    expect(resolveSpotify(track({ spotifyUrl: SP_TRACK }), a).embed).toEqual({
      kind: "track",
      url: "https://open.spotify.com/embed/track/0000000000000000000001",
    });
  });

  it("falls back to the album when the track has no embeddable link", () => {
    const expected = {
      kind: "album",
      url: "https://open.spotify.com/embed/album/0000000000000000000002",
    };
    expect(resolveSpotify(track(), a).embed).toEqual(expected);
    expect(
      resolveSpotify(
        track({ spotifyUrl: "https://open.spotify.com/artist/abc" }),
        a,
      ).embed,
    ).toEqual(expected);
    expect(resolveSpotify(null, a).embed).toEqual(expected);
  });

  it("has no embed, but still a plain listen link, when only a non-embeddable link exists", () => {
    const r = resolveSpotify(
      track({ spotifyUrl: "https://open.spotify.com/artist/abc" }),
      album("b", null),
    );
    expect(r.embed).toBeNull();
    expect(r.listenUrl).toBe("https://open.spotify.com/artist/abc");
  });

  it("has neither embed nor link when nothing is known", () => {
    expect(resolveSpotify(track(), album("c", null))).toEqual({
      embed: null,
      listenUrl: null,
    });
  });

  it("never builds an embed from another host", () => {
    const r = resolveSpotify(
      track({
        spotifyUrl: "https://evil.example/track/0000000000000000000001",
      }),
      album("d", null),
    );
    expect(r.embed).toBeNull();
  });
});

describe("tracks and queue", () => {
  const newer = album("newer", "2025-06-16", {
    tracks: [
      track({ id: "n2", trackNo: 2, title: "N B-side" }),
      track({ id: "n1", trackNo: 1, title: "N opener" }),
      track({ id: "n3", trackNo: 3, title: "N Title", isTitleTrack: true }),
    ],
  });
  const older = album("older", "2024-03-25", {
    tracks: [
      track({ id: "o1", trackNo: 1, title: "O Title", isTitleTrack: true }),
      track({ id: "o2", trackNo: 2, title: "O B-side" }),
    ],
  });
  const bare = album("bare", "2025-12-01", { spotifyUrl: SP_ALBUM });

  it("puts title tracks first, then the rest, each newest release first", () => {
    expect(orderTracks([older, bare, newer]).map((r) => r.track.id)).toEqual([
      "n3",
      "o1",
      "n1",
      "n2",
      "o2",
    ]);
  });

  it("queues the ordered tracks, then releases without a tracklist", () => {
    expect(buildQueue([older, bare, newer]).map((i) => i.key)).toEqual([
      "track:n3",
      "track:o1",
      "track:n1",
      "track:n2",
      "track:o2",
      "album:bare",
    ]);
    const bareItem = buildQueue([bare])[0];
    expect(bareItem).toMatchObject({ title: "bare", trackId: null });
    expect(bareItem.embed?.kind).toBe("album");
  });

  it("gives every queue item the era gradient of its album", () => {
    const themed = album("t", "2025-01-01", {
      themeFrom: "#112233",
      themeTo: "#445566",
      tracks: [track({ id: "x1" })],
    });
    expect(buildQueue([themed])[0].gradient).toBe(albumGradient(themed));
  });

  it("picks the title track for a release card, else the first track, else the release", () => {
    expect(leadKey(newer)).toBe("track:n3");
    expect(
      leadKey(
        album("x", null, {
          tracks: [
            track({ id: "z2", trackNo: 2 }),
            track({ id: "z1", trackNo: 1 }),
          ],
        }),
      ),
    ).toBe("track:z1");
    expect(leadKey(bare)).toBe("album:bare");
  });

  it("steps through the queue and wraps at both ends", () => {
    expect(stepIndex(3, 0, 1)).toBe(1);
    expect(stepIndex(3, 2, 1)).toBe(0);
    expect(stepIndex(3, 0, -1)).toBe(2);
    expect(stepIndex(1, 0, 1)).toBe(0);
    expect(stepIndex(0, 0, 1)).toBe(0);
  });

  it("shows up to N items after the current one, wrapping, never the current item", () => {
    const q = buildQueue([older, bare, newer]);
    expect(upNext(q, 0, 2).map((i) => i.key)).toEqual(["track:o1", "track:n1"]);
    expect(upNext(q, 5, 2).map((i) => i.key)).toEqual(["track:n3", "track:o1"]);
    expect(upNext(q, 0, 99)).toHaveLength(q.length - 1);
    expect(upNext(q.slice(0, 1), 0, 4)).toEqual([]);
    expect(upNext([], 0, 4)).toEqual([]);
  });

  describe("add to queue", () => {
    const q = buildQueue([older, newer]); // n3 o1 n1 n2 o2
    const item = buildQueue([bare])[0];

    it("plays the new item right after the current one and keeps the current one playing", () => {
      const r = insertNext(q, 1, item);
      expect(r.queue.map((i) => i.key)).toEqual([
        "track:n3",
        "track:o1",
        "album:bare",
        "track:n1",
        "track:n2",
        "track:o2",
      ]);
      expect(r.queue[r.index].key).toBe("track:o1");
    });

    it("moves an already queued item instead of duplicating it, and keeps the current one current", () => {
      const o2 = q.find((i) => i.key === "track:o2")!;
      const r = insertNext(q, 3, o2); // current is n2
      expect(r.queue.map((i) => i.key)).toEqual([
        "track:n3",
        "track:o1",
        "track:n1",
        "track:n2",
        "track:o2",
      ]);
      expect(r.queue[r.index].key).toBe("track:n2");

      const n3 = q.find((i) => i.key === "track:n3")!; // before the current item
      const moved = insertNext(q, 2, n3); // current is n1
      expect(moved.queue.map((i) => i.key)).toEqual([
        "track:o1",
        "track:n1",
        "track:n3",
        "track:n2",
        "track:o2",
      ]);
      expect(moved.queue[moved.index].key).toBe("track:n1");
    });

    it("does nothing when the item is the current one", () => {
      const r = insertNext(q, 0, q[0]);
      expect(r.queue).toBe(q);
      expect(r.index).toBe(0);
    });

    it("starts a queue from nothing", () => {
      expect(insertNext([], 0, item)).toEqual({ queue: [item], index: 0 });
    });
  });
});

describe("music videos", () => {
  it("lists only tracks with a real YouTube video id, in track order", () => {
    const a = album("a", "2025-01-01", {
      tracks: [
        track({ id: "v1", trackNo: 1, title: "No MV" }),
        track({
          id: "v2",
          trackNo: 2,
          title: "Good MV",
          youtubeUrl: "https://youtu.be/SampleVid01",
        }),
        track({
          id: "v3",
          trackNo: 3,
          title: "Channel link",
          youtubeUrl: "https://www.youtube.com/@illit_official",
        }),
        track({
          id: "v4",
          trackNo: 4,
          title: "Other host",
          youtubeUrl: "https://vimeo.com/123456789",
        }),
        track({
          id: "v5",
          trackNo: 5,
          title: "Title MV",
          isTitleTrack: true,
          youtubeUrl: "https://www.youtube.com/watch?v=SampleVid02",
        }),
      ],
    });
    expect(musicVideos([a]).map((v) => [v.title, v.youtubeId])).toEqual([
      ["Title MV", "SampleVid02"],
      ["Good MV", "SampleVid01"],
    ]);
  });
});
