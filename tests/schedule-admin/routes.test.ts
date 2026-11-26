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
import type { AdminEvent } from "@/lib/schedule/admin-view";
import { createMigratedDb } from "../db/helpers";
import { POSTER, seedBasics } from "./helpers";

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
import { eventTags, revalidate } from "@/lib/cache";

// --- routes under test ---

import { GET as list, POST as create } from "@/app/api/admin/events/route";
import {
  DELETE as remove,
  GET as detail,
  PATCH as patch,
} from "@/app/api/admin/events/[id]/route";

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
  await pg.exec("truncate events cascade");
  world.user = { id: "u-editor", role: "editor", isBanned: false };
  vi.mocked(revalidate).mockReset();
});

// --- helpers ---

const MISSING = "00000000-0000-4000-8000-000000000000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (method: string, body: unknown) =>
  new Request("http://test/api/admin/events", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const base = {
  title: "Press Start 2026",
  eventType: "concert",
  city: "Tokyo",
  venue: "Toyota Arena Tokyo",
  showDates: ["2026-07-23", "2026-07-25"],
  startTime: "18:00",
  timezone: "Asia/Tokyo",
  sourceUrl: "https://example.com/notice/1",
};

async function add(over: Record<string, unknown> = {}) {
  const res = await create(json("POST", { ...base, ...over }));
  expect(res.status).toBe(201);
  return (await res.json()) as AdminEvent;
}

const count = async (table: string) =>
  (await pg.query<{ n: number }>(`select count(*)::int n from ${table}`))
    .rows[0].n;

describe("who may call", () => {
  const someId = ctx(MISSING);
  const calls: [string, () => Promise<Response>][] = [
    ["GET list", () => list()],
    ["POST create", () => create(json("POST", base))],
    ["GET one", () => detail(new Request("http://test"), someId)],
    ["PATCH", () => patch(json("PATCH", { title: "x" }), someId)],
    ["DELETE", () => remove(new Request("http://test"), someId)],
  ];

  it.each(calls)(
    "%s answers 401 to a guest and writes nothing",
    async (_n, call) => {
      world.user = null;
      expect((await call()).status).toBe(401);
      expect(await count("events")).toBe(0);
      expect(revalidate).not.toHaveBeenCalled();
    },
  );

  it.each(calls)("%s answers 403 to a fan", async (_n, call) => {
    world.user = { id: "u-fan", role: "fan", isBanned: false };
    expect((await call()).status).toBe(403);
    expect(await count("events")).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("POST /api/admin/events", () => {
  it("creates the event with its shows, answers 201 and revalidates the event tags", async () => {
    const res = await create(
      json("POST", { ...base, posterId: POSTER, status: "published" }),
    );
    expect(res.status).toBe(201);
    const event = (await res.json()) as AdminEvent;
    expect(event).toMatchObject({
      title: "Press Start 2026",
      showDates: ["2026-07-23", "2026-07-25"],
      startTime: "18:00",
      timezone: "Asia/Tokyo",
      status: "published",
      posterUrl: "https://blob.test/media/poster.webp",
    });
    expect(await count("event_shows")).toBe(2);
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith(eventTags());
  });

  it("answers 400 for a body that is not valid, naming the field, and writes nothing", async () => {
    const bad: [Record<string, unknown>, RegExp][] = [
      [{ title: "" }, /^title: /],
      [{ sourceUrl: "" }, /^sourceUrl: /],
      [{ sourceUrl: "javascript:alert(1)" }, /^sourceUrl: /],
      [{ ticketUrl: "not a link" }, /^ticketUrl: /],
      [{ showDates: [] }, /^showDates: /],
      [{ showDates: ["2026-07-23", "2026-07-23"] }, /^showDates: /],
      [{ startTime: "6pm" }, /^startTime: /],
      [{ timezone: "Mars/Olympus" }, /^timezone: /],
      [{ eventType: "tour" }, /^eventType: /],
      [{ posterId: "nope" }, /^posterId: /],
    ];
    for (const [over, message] of bad) {
      const res = await create(json("POST", { ...base, ...over }));
      expect(res.status, JSON.stringify(over)).toBe(400);
      expect((await res.json()).error).toMatch(message);
    }
    const notJson = await create(
      new Request("http://test", { method: "POST", body: "{" }),
    );
    expect(notJson.status).toBe(400);
    expect(await count("events")).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 400 with a clear message for a show time that does not exist in the zone", async () => {
    const res = await create(
      json("POST", {
        ...base,
        city: "New York",
        timezone: "America/New_York",
        startTime: "02:30",
        showDates: ["2026-03-08"],
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe(
      "startTime: 2026-03-08 02:30 does not exist in America/New_York (the clocks skip that hour). Pick another start time.",
    );
    expect(await count("events")).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 400 when the poster is not in the media library", async () => {
    const res = await create(
      json("POST", {
        ...base,
        posterId: "20000000-0000-4000-8000-0000000000ff",
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/poster no longer exists/);
    expect(await count("events")).toBe(0);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("GET", () => {
  it("lists the events newest first with their show dates", async () => {
    await add({ title: "Older", showDates: ["2026-01-10"] });
    await add({ title: "Newer", showDates: ["2026-07-23", "2026-07-24"] });

    const res = await list();
    expect(res.status).toBe(200);
    const { items } = (await res.json()) as { items: AdminEvent[] };
    expect(items.map((e) => e.title)).toEqual(["Newer", "Older"]);
    expect(items[0].showDates).toEqual(["2026-07-23", "2026-07-24"]);
  });

  it("returns one event, or 404 for an unknown or malformed id", async () => {
    const created = await add();
    const ok = await detail(new Request("http://test"), ctx(created.id));
    expect(ok.status).toBe(200);
    expect((await ok.json()).title).toBe("Press Start 2026");

    for (const id of [MISSING, "not-a-uuid"])
      expect((await detail(new Request("http://test"), ctx(id))).status).toBe(
        404,
      );
  });
});

describe("PATCH /api/admin/events/[id]", () => {
  it("changes fields and replaces the shows, then revalidates the event tags", async () => {
    const created = await add();
    vi.mocked(revalidate).mockReset();

    const res = await patch(
      json("PATCH", {
        title: "Renamed",
        showDates: ["2026-08-01"],
        startTime: "20:00",
        timezone: "Asia/Seoul",
      }),
      ctx(created.id),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      title: "Renamed",
      showDates: ["2026-08-01"],
      startTime: "20:00",
      timezone: "Asia/Seoul",
    });
    expect(await count("event_shows")).toBe(1);
    expect(revalidate).toHaveBeenCalledWith(eventTags());
  });

  it("answers 400 for an empty body, for show fields sent apart, and for a time that does not exist", async () => {
    const created = await add();
    vi.mocked(revalidate).mockReset();
    const bad: Record<string, unknown>[] = [
      {},
      { startTime: "19:00" },
      {
        showDates: ["2026-03-08"],
        startTime: "02:30",
        timezone: "America/New_York",
      },
    ];
    for (const body of bad) {
      const res = await patch(json("PATCH", body), ctx(created.id));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect(await count("event_shows")).toBe(2);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const id of [MISSING, "not-a-uuid"])
      expect((await patch(json("PATCH", { title: "x" }), ctx(id))).status).toBe(
        404,
      );
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 409 when publishing an event that has no source link", async () => {
    await pg.exec(`insert into events (id, title, event_type, starts_at, status)
      values ('40000000-0000-4000-8000-000000000001', 'No source', 'concert', now(), 'draft')`);
    const res = await patch(
      json("PATCH", { status: "published" }),
      ctx("40000000-0000-4000-8000-000000000001"),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/official source link/);
    expect(revalidate).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/admin/events/[id]", () => {
  it("deletes a draft with its shows and revalidates the event tags", async () => {
    const created = await add();
    vi.mocked(revalidate).mockReset();

    const res = await remove(new Request("http://test"), ctx(created.id));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ deleted: true });
    expect(await count("events")).toBe(0);
    expect(await count("event_shows")).toBe(0);
    expect(revalidate).toHaveBeenCalledWith(eventTags());
  });

  it("answers 409 for a published event and keeps it", async () => {
    const created = await add({ status: "published" });
    vi.mocked(revalidate).mockReset();

    const res = await remove(new Request("http://test"), ctx(created.id));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Archive this event/);
    expect(await count("events")).toBe(1);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown or malformed id", async () => {
    for (const id of [MISSING, "not-a-uuid"])
      expect((await remove(new Request("http://test"), ctx(id))).status).toBe(
        404,
      );
  });
});
