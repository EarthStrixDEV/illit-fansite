import type { PGlite } from "@electric-sql/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { AdminAlbum } from "@/lib/music/admin-view";
import { createMigratedDb } from "../db/helpers";
import { COVER, MINJU, seedBasics, YUNAH } from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
}));

vi.mock("@/lib/auth", async () => {
  const { hasRole } = await import("@/lib/roles");
  // Same contract as lib/auth.ts checkRole.
  return {
    checkRole: async (min: "admin" | "editor") => {
      const u = world.user;
      if (!u)
        return {
          ok: false,
          response: Response.json({ error: "Unauthorized" }, { status: 401 }),
        };
      if (!hasRole(u, min))
        return {
          ok: false,
          response: Response.json({ error: "Forbidden" }, { status: 403 }),
        };
      return { ok: true, user: u };
    },
  };
});

vi.mock("@/lib/db/client", async () => {
  const { withUserOn } = await import("./helpers");
  return {
    withUser: (
      id: string | null,
      fn: Parameters<typeof import("./helpers").withUserOn>[2],
    ) => withUserOn(world.pg as PGlite, id, fn),
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { revalidate } from "@/lib/cache";

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/releases/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/releases/[id]/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate albums cascade");
  world.user = { id: "u-editor", role: "editor", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const TAGS = ["music", "home", "members"];
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test/api/admin/releases", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const base = { title: "bomb", albumType: "mini_album" };

async function add(over: Record<string, unknown> = { slug: "bomb" }) {
  const res = await create(json("POST", { ...base, ...over }));
  expect(res.status).toBe(201);
  return (await res.json()) as AdminAlbum;
}

describe("who may call", () => {
  const someId = ctx(MISSING);
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => list()],
    ["POST create", () => create(json("POST", { ...base, slug: "x" }))],
    ["GET one", () => detail(new Request("http://test"), someId)],
    ["PATCH", () => patch(json("PATCH", { description: "x" }), someId)],
    ["DELETE", () => remove(new Request("http://test"), someId)],
  ];

  it.each(calls)(
    "%s answers 401 to a guest and writes nothing",
    async (_n, call) => {
      world.user = null;
      const res = await call();
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
      expect(revalidate).not.toHaveBeenCalled();
      expect((await pg.query("select 1 from albums")).rows).toHaveLength(0);
    },
  );

  it.each(calls)("%s answers 403 to a fan", async (_n, call) => {
    world.user = { id: "u-fan", role: "fan", isBanned: false };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "Forbidden" });
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("lets an admin in", async () => {
    world.user = { id: "u-editor", role: "admin", isBanned: false };
    expect((await list()).status).toBe(200);
  });
});

describe("POST /api/admin/releases", () => {
  it("creates a release with tracks and members and revalidates the music tags", async () => {
    const res = await create(
      json("POST", {
        ...base,
        slug: "bomb",
        releaseDate: "2025-06-16",
        coverId: COVER,
        spotifyUrl: "https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy",
        themeFrom: "#FFE66D",
        themeTo: "#FF8CC0",
        tracks: [
          {
            title: "Do the Dance",
            duration: "2:45",
            isTitleTrack: true,
            youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
            memberIds: [YUNAH, MINJU],
          },
          { title: "Jellyfish" },
        ],
      }),
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as AdminAlbum;
    expect(body).toMatchObject({
      slug: "bomb",
      status: "draft",
      coverUrl: "https://blob.test/media/cover.webp",
      trackCount: 2,
    });
    expect(body.tracks[0]).toMatchObject({
      trackNo: 1,
      durationSec: 165,
      isTitleTrack: true,
      youtubeUrl: "https://youtu.be/dQw4w9WgXcQ",
    });
    expect(body.tracks[1]).toMatchObject({ trackNo: 2, durationSec: null });
    expect(vi.mocked(revalidate).mock.calls).toEqual([[TAGS]]);

    const listed = (await (await list()).json()) as {
      items: { slug: string; trackCount: number }[];
    };
    expect(listed.items.map((i) => [i.slug, i.trackCount])).toEqual([
      ["bomb", 2],
    ]);
  });

  it.each([
    ["a bad slug", { slug: "Bomb!" }],
    ["a missing title", { slug: "x", title: "  " }],
    ["an unknown type", { slug: "x", albumType: "ep" }],
    ["an impossible date", { slug: "x", releaseDate: "2025-02-31" }],
    ["a bad theme color", { slug: "x", themeFrom: "pink" }],
    ["an unknown status", { slug: "x", status: "live" }],
    ["a cover id that is not a uuid", { slug: "x", coverId: "nope" }],
    [
      "a Spotify URL that is not embeddable (playlist)",
      {
        slug: "x",
        spotifyUrl: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
      },
    ],
    [
      "a Spotify URL on another site",
      {
        slug: "x",
        spotifyUrl: "https://example.com/album/4aawyAB9vmqN3uQ7FjRGTy",
      },
    ],
    [
      "a YouTube URL that is not a video",
      {
        slug: "x",
        tracks: [{ title: "A", youtubeUrl: "https://vimeo.com/1" }],
      },
    ],
    [
      "a track Spotify URL that is not embeddable",
      {
        slug: "x",
        tracks: [{ title: "A", spotifyUrl: "https://spotify.link/abc" }],
      },
    ],
    ["a track with no title", { slug: "x", tracks: [{ title: " " }] }],
    [
      "a bad duration",
      { slug: "x", tracks: [{ title: "A", duration: "3.5" }] },
    ],
    [
      "a duration with seconds over 59",
      { slug: "x", tracks: [{ title: "A", duration: "3:75" }] },
    ],
    [
      "two lead singles",
      {
        slug: "x",
        tracks: [
          { title: "A", isTitleTrack: true },
          { title: "B", isTitleTrack: true },
        ],
      },
    ],
    [
      "a member id that is not a uuid",
      { slug: "x", tracks: [{ title: "A", memberIds: ["yunah"] }] },
    ],
  ])("answers 400 for %s", async (_name, over) => {
    const res = await create(json("POST", { ...base, ...over }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(typeof body.error).toBe("string");
    expect(body.issues.length).toBeGreaterThan(0);
    expect(revalidate).not.toHaveBeenCalled();
    expect((await pg.query("select 1 from albums")).rows).toHaveLength(0);
  });

  it("names the Spotify problem in the 400 message", async () => {
    const res = await create(
      json("POST", {
        ...base,
        slug: "x",
        spotifyUrl: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
      }),
    );
    expect((await res.json()).error).toMatch(/spotify/i);
  });

  it("answers 400 for a body that is not JSON", async () => {
    const res = await create(
      new Request("http://test", { method: "POST", body: "not json" }),
    );
    expect(res.status).toBe(400);
  });

  it("answers 400 for a cover or member that does not exist, and saves nothing", async () => {
    const cover = await create(
      json("POST", { ...base, slug: "a", coverId: MISSING }),
    );
    expect(cover.status).toBe(400);
    const member = await create(
      json("POST", {
        ...base,
        slug: "b",
        tracks: [{ title: "A", memberIds: [MISSING] }],
      }),
    );
    expect(member.status).toBe(400);
    expect((await pg.query("select 1 from albums")).rows).toHaveLength(0);
    expect((await pg.query("select 1 from tracks")).rows).toHaveLength(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 for a taken slug and does not revalidate", async () => {
    await add({ slug: "bomb" });
    vi.mocked(revalidate).mockReset();
    const res = await create(json("POST", { ...base, slug: "bomb" }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "That slug is already used by another release.",
    });
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/releases/[id]", () => {
  it("returns the release with its tracks and member ids", async () => {
    const r = await add({
      slug: "bomb",
      tracks: [{ title: "A", memberIds: [YUNAH] }],
    });
    const res = await detail(new Request("http://test"), ctx(r.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      id: r.id,
      slug: "bomb",
      tracks: [{ title: "A", memberIds: [YUNAH] }],
    });
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    expect((await detail(new Request("http://test"), ctx(id))).status).toBe(
      404,
    );
  });
});

describe("PATCH /api/admin/releases/[id]", () => {
  it("updates fields and the tracklist, and revalidates the music tags once", async () => {
    const r = await add({
      slug: "bomb",
      tracks: [{ title: "A" }, { title: "B" }],
    });
    vi.mocked(revalidate).mockReset();
    const res = await patch(
      json("PATCH", {
        description: "Hello",
        status: "published",
        tracks: [
          { id: r.tracks[1].id, title: "B", duration: "3:05" },
          { id: r.tracks[0].id, title: "A", isTitleTrack: true },
          { title: "C", memberIds: [MINJU] },
        ],
      }),
      ctx(r.id),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as AdminAlbum;
    expect(body).toMatchObject({ description: "Hello", status: "published" });
    expect(body.tracks.map((t) => [t.trackNo, t.title])).toEqual([
      [1, "B"],
      [2, "A"],
      [3, "C"],
    ]);
    expect(body.tracks[0].durationSec).toBe(185);
    expect(vi.mocked(revalidate).mock.calls).toEqual([[TAGS]]);
  });

  it("answers 409 for a taken slug and changes nothing", async () => {
    await add({ slug: "a" });
    const b = await add({ slug: "b", title: "B" });
    vi.mocked(revalidate).mockReset();
    const res = await patch(
      json("PATCH", { slug: "a", title: "Renamed" }),
      ctx(b.id),
    );
    expect(res.status).toBe(409);
    expect(revalidate).not.toHaveBeenCalled();
    const after = (await (
      await detail(new Request("http://test"), ctx(b.id))
    ).json()) as AdminAlbum;
    expect(after).toMatchObject({ slug: "b", title: "B" });
  });

  it("answers 409 when a track id is no longer on the release", async () => {
    const r = await add({ slug: "bomb", tracks: [{ title: "A" }] });
    vi.mocked(revalidate).mockReset();
    const res = await patch(
      json("PATCH", { tracks: [{ id: MISSING, title: "Ghost" }] }),
      ctx(r.id),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/tracklist changed/i);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it.each([
    ["an empty body", {}],
    ["a bad slug", { slug: "Bad Slug" }],
    ["a null title", { title: null }],
    ["a bad theme color", { themeTo: "#12345" }],
    [
      "a playlist as the Spotify URL",
      {
        spotifyUrl: "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
      },
    ],
    [
      "two lead singles",
      {
        tracks: [
          { title: "A", isTitleTrack: true },
          { title: "B", isTitleTrack: true },
        ],
      },
    ],
    [
      "the same track twice",
      {
        tracks: [
          { id: MISSING, title: "A" },
          { id: MISSING, title: "B" },
        ],
      },
    ],
    ["a bad duration", { tracks: [{ title: "A", duration: "abc" }] }],
  ])("answers 400 for %s", async (_name, body) => {
    const r = await add({ slug: "bomb" });
    vi.mocked(revalidate).mockReset();
    const res = await patch(json("PATCH", body), ctx(r.id));
    expect(res.status).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    const res = await patch(json("PATCH", { description: "x" }), ctx(id));
    expect(res.status).toBe(404);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/releases/[id]", () => {
  it("deletes a draft release with its tracks and revalidates the music tags", async () => {
    const r = await add({
      slug: "gone",
      tracks: [{ title: "A", memberIds: [YUNAH] }],
    });
    vi.mocked(revalidate).mockReset();
    const res = await remove(new Request("http://test"), ctx(r.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(vi.mocked(revalidate).mock.calls).toEqual([[TAGS]]);
    expect((await pg.query("select 1 from tracks")).rows).toHaveLength(0);
    expect((await pg.query("select 1 from track_members")).rows).toHaveLength(
      0,
    );
  });

  it("answers 409 for a published release until it is archived", async () => {
    const r = await add({ slug: "live", status: "published" });
    vi.mocked(revalidate).mockReset();
    const res = await remove(new Request("http://test"), ctx(r.id));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: "Archive this release before deleting it.",
    });
    expect(revalidate).not.toHaveBeenCalled();

    await patch(json("PATCH", { status: "archived" }), ctx(r.id));
    expect((await remove(new Request("http://test"), ctx(r.id))).status).toBe(
      200,
    );
  });

  it.each([MISSING, "not-a-uuid"])("answers 404 for %s", async (id) => {
    expect((await remove(new Request("http://test"), ctx(id))).status).toBe(
      404,
    );
    expect(revalidate).not.toHaveBeenCalled();
  });
});
