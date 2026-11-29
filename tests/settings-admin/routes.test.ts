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
import type {
  AdminSettingsResponse,
  SettingIssue,
} from "@/lib/settings/admin-view";
import { SETTING_DEFAULTS } from "@/lib/settings/schema";
import { createMigratedDb } from "../db/helpers";
import { ADMIN, EDITOR, seedProfiles } from "./helpers";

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
import { revalidate, TAG } from "@/lib/cache";

// --- route under test ---

import { GET, PUT } from "@/app/api/admin/settings/route";

let pg: PGlite;

beforeAll(async () => {
  pg = await createMigratedDb();
  world.pg = pg;
  await seedProfiles(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate site_settings");
  world.user = { id: ADMIN, role: "admin", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

const put = (body: unknown) =>
  PUT(
    new Request("http://test/api/admin/settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const stored = async (key: string) =>
  (
    await pg.query<{ value: unknown }>(
      "select value from site_settings where key = $1",
      [key],
    )
  ).rows[0]?.value;

describe("access", () => {
  it("answers 401 when signed out and 403 for an editor, on both methods", async () => {
    world.user = null;
    expect((await GET()).status).toBe(401);
    expect((await put({ key: "site_name", value: "X" })).status).toBe(401);

    world.user = { id: EDITOR, role: "editor", isBanned: false };
    expect((await GET()).status).toBe(403);
    const res = await put({ key: "site_name", value: "X" });
    expect(res.status).toBe(403);
    expect(await stored("site_name")).toBeUndefined();
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("GET", () => {
  it("returns every setting with its default and stored flag", async () => {
    await put({ key: "site_name", value: "My Hub" });
    const res = await GET();
    expect(res.status).toBe(200);
    const { settings } = (await res.json()) as AdminSettingsResponse;
    expect(settings.site_name).toEqual({ value: "My Hub", stored: true });
    expect(settings.nav).toEqual({
      value: SETTING_DEFAULTS.nav,
      stored: false,
    });
    expect(Object.keys(settings)).toHaveLength(10);
  });
});

describe("PUT", () => {
  it("saves one key, returns the parsed value and revalidates the settings tag", async () => {
    const res = await put({ key: "site_name", value: "  ILLIT Hub " });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      key: "site_name",
      value: "ILLIT Hub",
      stored: true,
    });
    expect(await stored("site_name")).toBe("ILLIT Hub");
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith([TAG.settings]);
  });

  it("saves structured values (nav, fandom without a native name, topics)", async () => {
    const nav = [
      { label: "Home", href: "/" },
      { label: "Spotify", href: "https://open.spotify.com/artist/x" },
    ];
    expect((await put({ key: "nav", value: nav })).status).toBe(200);
    const fandom = {
      name: "GLLIT",
      color: "#ff8cc0",
      debut_date: "2024-03-25",
    };
    expect((await put({ key: "fandom", value: fandom })).status).toBe(200);
    expect((await put({ key: "ai_topics", value: ["schedule"] })).status).toBe(
      200,
    );
    expect(await stored("nav")).toEqual(nav);
    expect(await stored("fandom")).toEqual(fandom);
    expect(await stored("ai_topics")).toEqual(["schedule"]);
  });

  const rejects: [string, unknown][] = [
    ["an unknown key", { key: "maintenance_mode", value: true }],
    ["a missing key", { value: "x" }],
    ["a body that is not JSON", "not json"],
    [
      "a footer that does not name BELIFT LAB",
      { key: "footer", value: { text: "Unofficial fan site." } },
    ],
    [
      "a footer that does not say unofficial",
      { key: "footer", value: { text: "Made for BELIFT LAB fans." } },
    ],
    [
      "a javascript: nav link",
      { key: "nav", value: [{ label: "Hi", href: "javascript:alert(1)" }] },
    ],
    [
      "a protocol-relative nav link",
      { key: "nav", value: [{ label: "Hi", href: "//evil.example" }] },
    ],
    ["an empty nav", { key: "nav", value: [] }],
    [
      "a non-http social link",
      { key: "social_links", value: [{ label: "x", url: "ftp://x.example" }] },
    ],
    ["a bad layout", { key: "photo_layout", value: "carousel" }],
    ["an empty site name", { key: "site_name", value: "   " }],
    [
      "a bad fandom color",
      {
        key: "fandom",
        value: { name: "G", color: "pink", debut_date: "2024-03-25" },
      },
    ],
    ["an unknown ai topic", { key: "ai_topics", value: ["gossip"] }],
    ["a short prompt", { key: "ai_prompt", value: "short" }],
  ];
  it.each(rejects)(
    "answers 400 with issues for %s and writes nothing",
    async (_, body) => {
      const res = await put(body);
      expect(res.status).toBe(400);
      const json = (await res.json()) as {
        error: string;
        issues: SettingIssue[];
      };
      expect(json.error).toBeTruthy();
      expect(json.issues.length).toBeGreaterThan(0);
      expect((await pg.query("select 1 from site_settings")).rows).toHaveLength(
        0,
      );
      expect(revalidate).not.toHaveBeenCalled();
    },
  );

  it("points an issue at the field that failed", async () => {
    const res = await put({
      key: "nav",
      value: [
        { label: "Home", href: "/" },
        { label: "Bad", href: "javascript:alert(1)" },
      ],
    });
    const { issues } = (await res.json()) as { issues: SettingIssue[] };
    expect(issues[0].path).toEqual([1, "href"]);
    expect(issues[0].message).toMatch(/path like \/music/);
  });

  it("does not revalidate when the database write fails", async () => {
    // A fan-level connection cannot write: the policy refuses it.
    world.user = { id: ADMIN, role: "admin", isBanned: false };
    await pg.exec("update profiles set role = 'fan' where id = 'u-admin'");
    try {
      await expect(put({ key: "site_name", value: "X" })).rejects.toThrow();
      expect(revalidate).not.toHaveBeenCalled();
    } finally {
      await pg.exec("update profiles set role = 'admin' where id = 'u-admin'");
    }
  });
});
