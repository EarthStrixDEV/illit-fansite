import { describe, expect, it } from "vitest";
import type { AboutEvent, AboutRelease } from "@/lib/about/public-types";
import {
  buildTimeline,
  dayRangeLabel,
  formatDay,
  groupInfoCards,
  linkHost,
  socialIconKey,
  splitTitle,
} from "@/lib/about/public-view";

const release = (over: Partial<AboutRelease> = {}): AboutRelease => ({
  slug: "super-real-me",
  title: "Super Real Me",
  albumType: "mini_album",
  releaseDate: "2024-03-25",
  leadTrack: null,
  ...over,
});
const event = (over: Partial<AboutEvent> = {}): AboutEvent => ({
  id: "e1",
  title: "Press Start",
  eventType: "concert",
  city: "Tokyo",
  sourceUrl: null,
  shows: ["2026-07-23T09:00:00.000Z"],
  timeUnknown: false,
  timeZone: "Asia/Tokyo",
  ...over,
});

describe("day labels", () => {
  it("formats a calendar date without moving it", () => {
    expect(formatDay("2024-03-25")).toBe("Mar 25, 2024");
    expect(formatDay("2024-01-01")).toBe("Jan 1, 2024");
  });

  it("returns null for something that is not a date", () => {
    expect(formatDay("soon")).toBeNull();
    expect(formatDay("2024-13-01")).toBeNull();
  });

  it("labels one day, a run in one month, across months and across years", () => {
    expect(dayRangeLabel("2026-07-25", "2026-07-25")).toBe("Jul 25, 2026");
    expect(dayRangeLabel("2026-07-23", "2026-07-26")).toBe("Jul 23–26, 2026");
    expect(dayRangeLabel("2026-07-30", "2026-08-02")).toBe(
      "Jul 30 – Aug 2, 2026",
    );
    expect(dayRangeLabel("2025-12-30", "2026-01-02")).toBe(
      "Dec 30, 2025 – Jan 2, 2026",
    );
  });
});

describe("timeline", () => {
  it("merges releases and events, oldest first", () => {
    const items = buildTimeline(
      [
        release({ slug: "b", title: "B", releaseDate: "2025-06-16" }),
        release({ slug: "a", title: "A", releaseDate: "2024-03-25" }),
      ],
      [event({ id: "mid", shows: ["2024-09-01T09:00:00.000Z"] })],
    );
    expect(items.map((i) => i.title)).toEqual(["A", "Press Start", "B"]);
    expect(items.map((i) => i.kind)).toEqual(["release", "event", "release"]);
  });

  it("leaves out items without a usable date", () => {
    const items = buildTimeline(
      [release({ releaseDate: "" }), release({ slug: "ok", title: "OK" })],
      [event({ shows: [] })],
    );
    expect(items.map((i) => i.title)).toEqual(["OK"]);
  });

  it("describes a release with its type and lead track, and links to Music", () => {
    const [item] = buildTimeline([release({ leadTrack: "Magnetic" })], []);
    expect(item).toMatchObject({
      when: "Mar 25, 2024",
      detail: "Mini album · Lead track “Magnetic”",
      links: [{ href: "/music", external: false }],
    });
    expect(buildTimeline([release()], [])[0].detail).toBe("Mini album");
  });

  it("gives an event its date range, place, a Schedule link and an external Source link", () => {
    const [item] = buildTimeline(
      [],
      [
        event({
          sourceUrl: "https://example.com/notice",
          shows: [
            "2026-07-26T09:00:00.000Z",
            "2026-07-23T09:00:00.000Z",
            "2026-07-25T09:00:00.000Z",
          ],
        }),
      ],
    );
    expect(item.when).toBe("Jul 23–26, 2026");
    expect(item.day).toBe("2026-07-23");
    expect(item.detail).toBe("Concert · Tokyo");
    expect(item.links).toEqual([
      { label: "Schedule page", href: "/schedule", external: false },
      { label: "Source", href: "https://example.com/notice", external: true },
    ]);
  });

  it("has no Source link and no place when the event has none", () => {
    const [item] = buildTimeline([], [event({ city: null })]);
    expect(item.detail).toBe("Concert");
    expect(item.links.map((l) => l.label)).toEqual(["Schedule page"]);
  });

  it("labels a run that crosses a month end", () => {
    const [item] = buildTimeline(
      [],
      [
        event({
          shows: ["2026-07-30T09:00:00.000Z", "2026-08-02T09:00:00.000Z"],
        }),
      ],
    );
    expect(item.when).toBe("Jul 30 – Aug 2, 2026");
  });

  it("uses the Korea day when it differs from the UTC day", () => {
    // 16:00 UTC on Mar 14 is 01:00 on Mar 15 in Korea.
    const [item] = buildTimeline(
      [],
      [event({ shows: ["2026-03-14T16:00:00.000Z"] })],
    );
    expect(item.day).toBe("2026-03-15");
    expect(item.when).toBe("Mar 15, 2026");
  });

  it("moves a run across a month or year end by Korea time", () => {
    const [month] = buildTimeline(
      [],
      [event({ shows: ["2026-06-30T15:30:00.000Z"] })],
    );
    expect(month.when).toBe("Jul 1, 2026");
    const [year] = buildTimeline(
      [],
      [
        event({
          shows: ["2025-12-31T14:59:00.000Z", "2025-12-31T15:00:00.000Z"],
        }),
      ],
    );
    expect(year.when).toBe("Dec 31, 2025 – Jan 1, 2026");
  });

  it("puts a release before an event on the same day, and orders ties by title", () => {
    const items = buildTimeline(
      [
        release({ slug: "z", title: "Zed", releaseDate: "2026-07-23" }),
        release({ slug: "a", title: "Alpha", releaseDate: "2026-07-23" }),
      ],
      [event({ title: "Aardvark live", shows: ["2026-07-23T09:00:00.000Z"] })],
    );
    expect(items.map((i) => i.title)).toEqual([
      "Alpha",
      "Zed",
      "Aardvark live",
    ]);
  });

  it("returns an empty list when there is nothing", () => {
    expect(buildTimeline([], [])).toEqual([]);
  });
});

describe("group info cards", () => {
  const fandom = {
    name: "GLLIT",
    name_native: "글릿",
    debut_date: "2024-03-25",
  };
  const releases = [
    release({ slug: "old", title: "Old", releaseDate: "2024-03-25" }),
    release({
      slug: "new",
      title: "New",
      albumType: "single_album",
      releaseDate: "2025-11-24",
    }),
    release({ slug: "future", title: "Future", releaseDate: "2027-01-01" }),
  ];

  it("builds debut, fandom, members and latest release from data", () => {
    const cards = groupInfoCards({
      fandom,
      memberCount: 5,
      releases,
      today: "2026-12-01",
    });
    expect(cards).toEqual([
      { key: "debut", label: "Debut", value: "Mar 25, 2024", sub: null },
      { key: "fandom", label: "Fandom", value: "GLLIT", sub: "글릿" },
      { key: "members", label: "Members", value: "5", sub: null },
      {
        key: "latest",
        label: "Latest release",
        value: "New",
        sub: "Nov 24, 2025 · Single album",
      },
    ]);
  });

  it("skips the members card at zero and the release card when nothing is out yet", () => {
    const cards = groupInfoCards({
      fandom,
      memberCount: 0,
      releases: [release({ releaseDate: "2027-01-01" })],
      today: "2026-12-01",
    });
    expect(cards.map((c) => c.key)).toEqual(["debut", "fandom"]);
  });

  it("counts a release dated today as out", () => {
    const cards = groupInfoCards({
      fandom,
      memberCount: 1,
      releases: [release({ releaseDate: "2026-12-01", title: "Today" })],
      today: "2026-12-01",
    });
    expect(cards.at(-1)).toMatchObject({ key: "latest", value: "Today" });
  });

  it("has no native name line when there is none", () => {
    const cards = groupInfoCards({
      fandom: { name: "GLLIT", debut_date: "2024-03-25" },
      memberCount: 0,
      releases: [],
      today: "2026-12-01",
    });
    expect(cards.find((c) => c.key === "fandom")!.sub).toBeNull();
  });
});

describe("links", () => {
  it("picks an icon by host, subdomains included", () => {
    expect(socialIconKey("https://www.instagram.com/illit_official")).toBe(
      "instagram",
    );
    expect(socialIconKey("https://twitter.com/x")).toBe("x");
    expect(socialIconKey("https://x.com/x")).toBe("x");
    expect(socialIconKey("https://m.youtube.com/@x")).toBe("youtube");
    expect(socialIconKey("https://youtu.be/abc")).toBe("youtube");
    expect(socialIconKey("https://open.spotify.com/artist/1")).toBe("spotify");
    expect(socialIconKey("https://weverse.io/illit")).toBe("weverse");
  });

  it("falls back to the generic icon, and does not match look-alike hosts", () => {
    expect(socialIconKey("https://beliftlab.com/artist/profile/Illit")).toBe(
      "link",
    );
    expect(socialIconKey("https://notinstagram.com/x")).toBe("link");
    expect(socialIconKey("https://instagram.com.evil.example/x")).toBe("link");
    expect(socialIconKey("not a url")).toBe("link");
  });

  it("shows the host without www", () => {
    expect(linkHost("https://www.instagram.com/illit")).toBe("instagram.com");
    expect(linkHost("nope")).toBe("");
  });
});

describe("title split", () => {
  it("highlights the last word", () => {
    expect(splitTitle("About ILLIT")).toEqual({
      lead: "About ",
      last: "ILLIT",
    });
    expect(splitTitle("  The story of ILLIT ")).toEqual({
      lead: "The story of ",
      last: "ILLIT",
    });
  });

  it("highlights a one-word title whole", () => {
    expect(splitTitle("About")).toEqual({ lead: "", last: "About" });
  });
});
