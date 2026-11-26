import { describe, expect, it } from "vitest";
import { musicTags, TAG } from "@/lib/cache";
import { formatDuration, parseDuration } from "@/lib/music/duration";
import {
  parseSpotifyUrl,
  parseYouTubeUrl,
  spotifyEmbedUrl,
  youtubeEmbedUrl,
} from "@/lib/music/embed";
import { ALBUM_TYPES, albumGroup } from "@/lib/music/types";

const ID = "4uLU6hMCjMI75M1A2tKUQC"; // 22 characters, the shape of a Spotify id

describe("parseSpotifyUrl", () => {
  it("accepts track and album links, with or without locale and tracking query", () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/album/${ID}`)).toEqual({
      kind: "album",
      id: ID,
    });
    expect(
      parseSpotifyUrl(`https://open.spotify.com/track/${ID}?si=abc123`),
    ).toEqual({ kind: "track", id: ID });
    expect(
      parseSpotifyUrl(`https://open.spotify.com/intl-th/album/${ID}`),
    ).toEqual({ kind: "album", id: ID });
    expect(
      parseSpotifyUrl(`  https://open.spotify.com/embed/track/${ID}  `),
    ).toEqual({ kind: "track", id: ID });
  });

  it("rejects everything that is not an embeddable Spotify link", () => {
    for (const bad of [
      "",
      "not a url",
      "https://open.spotify.com/search/ILLIT",
      `https://open.spotify.com/playlist/${ID}`,
      `http://open.spotify.com/album/${ID}`,
      `https://evil.example.com/album/${ID}`,
      `https://open.spotify.com.evil.example/album/${ID}`,
      "https://open.spotify.com/album/short",
      `javascript:alert(1)//open.spotify.com/album/${ID}`,
    ]) {
      expect(parseSpotifyUrl(bad), bad).toBeNull();
    }
  });

  it("builds the embed URL from the parsed ref, never from the input", () => {
    expect(spotifyEmbedUrl({ kind: "album", id: ID })).toBe(
      `https://open.spotify.com/embed/album/${ID}`,
    );
  });
});

describe("parseYouTubeUrl", () => {
  const vid = "dQw4w9WgXcQ";
  it("finds the video id in the common link shapes", () => {
    expect(parseYouTubeUrl(`https://www.youtube.com/watch?v=${vid}&t=10`)).toBe(
      vid,
    );
    expect(parseYouTubeUrl(`https://youtu.be/${vid}?si=x`)).toBe(vid);
    expect(parseYouTubeUrl(`https://youtube.com/embed/${vid}`)).toBe(vid);
    expect(parseYouTubeUrl(`https://m.youtube.com/shorts/${vid}`)).toBe(vid);
  });

  it("rejects other hosts, other schemes and malformed ids", () => {
    for (const bad of [
      "",
      `http://youtu.be/${vid}`,
      `https://evil.example.com/watch?v=${vid}`,
      `https://youtube.com.evil.example/watch?v=${vid}`,
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/watch?v=<script>alert(1)</script>",
      "https://www.youtube.com/channel/UC1234567890",
    ]) {
      expect(parseYouTubeUrl(bad), bad).toBeNull();
    }
  });

  it("embeds through the no-cookie domain, with autoplay only when asked", () => {
    expect(youtubeEmbedUrl("dQw4w9WgXcQ")).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    expect(youtubeEmbedUrl("dQw4w9WgXcQ", { autoplay: true })).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1",
    );
  });
});

describe("duration", () => {
  it("parses m:ss and h:mm:ss, treats empty as unknown and rejects the rest", () => {
    expect(parseDuration("3:05")).toBe(185);
    expect(parseDuration("0:59")).toBe(59);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("  ")).toBeNull();
    for (const bad of ["3", "3:5", "3:60", "1:60:00", "abc", "-1:00", "3:05:"])
      expect(parseDuration(bad), bad).toBeUndefined();
  });

  it("formats seconds and shows a placeholder when unknown", () => {
    expect(formatDuration(185)).toBe("3:05");
    expect(formatDuration(3723)).toBe("1:02:03");
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(null)).toBe("–:––");
  });
});

describe("album types", () => {
  it("groups the six types into the three public tabs", () => {
    expect(ALBUM_TYPES.map(albumGroup)).toEqual([
      "album",
      "album",
      "single",
      "single",
      "other",
      "other",
    ]);
  });

  it("a release save touches /music and the home page", () => {
    expect(musicTags()).toEqual([TAG.music, TAG.home]);
  });
});
