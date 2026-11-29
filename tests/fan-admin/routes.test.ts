import type { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { FanDb } from "@/lib/fan/admin-queries";
import { setMessageHidden } from "@/lib/fan/admin-queries";
import { createMigratedDb } from "../db/helpers";
import {
  ADMIN,
  ALBUM_DRAFT,
  ALBUM_PUB,
  EDITOR,
  FAN,
  FAN2,
  IMG_MISSING,
  IMG_OK,
  IMG_OK2,
  IMG_TODO,
  MEMBER_DRAFT,
  MEMBER_PUB,
  MEMBER_PUB2,
  MISSING,
  MODEL_OK,
  MODEL_TODO,
  NOT_IMAGE,
  inDays,
  insertCountdown,
  insertMessage,
  insertRoom,
  seedBasics,
  seedMembers,
  withUserOn,
} from "./helpers";

// --- mocks: sign-in, the cache and the Neon connection are replaced; routes, queries and the database are real ---

const world = vi.hoisted(() => ({
  user: null as null | {
    id: string;
    role: "admin" | "editor" | "fan";
    isBanned: boolean;
  },
  pg: null as unknown,
  /** "commit" when a withUser transaction has finished, "revalidate" when the cache is told. */
  log: [] as string[],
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
    withUser: async (
      id: string | null,
      fn: (db: FanDb) => Promise<unknown>,
    ) => {
      const result = await withUserOn(world.pg as PGlite, id, fn);
      world.log.push("commit");
      return result;
    },
  };
});

vi.mock("@/lib/cache", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/cache")>()),
  revalidate: vi.fn(),
}));
import { revalidate, TAG } from "@/lib/cache";

// --- routes under test ---

import {
  GET as listCountdowns,
  POST as createCountdown,
} from "@/app/api/admin/fan/countdowns/route";
import {
  DELETE as removeCountdown,
  PATCH as patchCountdown,
} from "@/app/api/admin/fan/countdowns/[id]/route";
import {
  DELETE as removeRoom,
  PUT as putRoom,
} from "@/app/api/admin/fan/countdowns/[id]/room/route";
import {
  GET as listCards,
  POST as createCard,
} from "@/app/api/admin/fan/photocards/route";
import {
  DELETE as removeCard,
  PATCH as patchCard,
} from "@/app/api/admin/fan/photocards/[id]/route";
import { POST as createSet } from "@/app/api/admin/fan/photocards/set/route";
import {
  GET as listItems,
  POST as createItem,
} from "@/app/api/admin/fan/room-items/route";
import {
  DELETE as removeItem,
  PATCH as patchItem,
} from "@/app/api/admin/fan/room-items/[id]/route";
import { GET as listRooms } from "@/app/api/admin/fan/rooms/route";
import { GET as listMessages } from "@/app/api/admin/fan/messages/route";
import { PATCH as patchMessage } from "@/app/api/admin/fan/messages/[id]/route";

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
  await pg.exec(
    "truncate trade_requests, fan_cards, fan_activity, photocards, room_items, live_messages, live_rooms, countdowns restart identity cascade",
  );
  await pg.exec(
    `update media set license = 'own' where id in ('${IMG_OK}', '${IMG_OK2}', '${MODEL_OK}')`,
  );
  world.user = { id: EDITOR, role: "editor", isBanned: false };
  world.log = [];
  vi.mocked(revalidate)
    .mockReset()
    .mockImplementation(() => {
      world.log.push("revalidate");
    });
});

// --- helpers ---

const ctx = (id: string | number) => ({
  params: Promise.resolve({ id: String(id) }),
});
const json = (method: string, body: unknown) =>
  new Request("http://test.local/api/admin/fan", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const plain = (url = "http://test.local/api/admin/fan") => new Request(url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper: bodies differ per route
const read = async (res: Response): Promise<any> => res.json();

const countdownBody = (over: Record<string, unknown> = {}) => ({
  title: "Sample countdown",
  kind: "comeback",
  targetAt: inDays(10),
  ...over,
});
const roomBody = (over: Record<string, unknown> = {}) => ({
  opensAt: inDays(9),
  closesAt: inDays(11),
  slowModeSec: 5,
  ...over,
});
const cardBody = (over: Record<string, unknown> = {}) => ({
  albumId: ALBUM_PUB,
  memberId: MEMBER_PUB,
  version: "A",
  ...over,
});
const itemBody = (over: Record<string, unknown> = {}) => ({
  slug: "desk-lamp",
  name: "Desk lamp",
  ruleKind: "login",
  ruleCount: 3,
  ...over,
});

/** Rows as the database holds them (owner connection, no RLS). */
const rows = async <T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
) => (await pg.query<T>(sql, params)).rows;

// ---------------------------------------------------------------- who may call

describe("access", () => {
  const readers = [
    ["GET countdowns", () => listCountdowns()],
    ["GET photocards", () => listCards()],
    ["GET room-items", () => listItems()],
    ["GET rooms", () => listRooms()],
    ["GET messages", () => listMessages(plain(`http://t/x?roomId=${MISSING}`))],
  ] as const;
  const writers = [
    ["POST countdowns", () => createCountdown(json("POST", countdownBody()))],
    [
      "PATCH countdown",
      () => patchCountdown(json("PATCH", { title: "x" }), ctx(MISSING)),
    ],
    ["DELETE countdown", () => removeCountdown(plain(), ctx(MISSING))],
    ["PUT room", () => putRoom(json("PUT", roomBody()), ctx(MISSING))],
    ["DELETE room", () => removeRoom(plain(), ctx(MISSING))],
    ["POST photocards", () => createCard(json("POST", cardBody()))],
    [
      "PATCH photocard",
      () => patchCard(json("PATCH", { version: "B" }), ctx(MISSING)),
    ],
    ["DELETE photocard", () => removeCard(plain(), ctx(MISSING))],
    ["POST set", () => createSet(json("POST", { albumId: ALBUM_PUB }))],
    ["POST item", () => createItem(json("POST", itemBody()))],
    ["PATCH item", () => patchItem(json("PATCH", { name: "x" }), ctx(MISSING))],
    ["DELETE item", () => removeItem(plain(), ctx(MISSING))],
    [
      "PATCH message",
      () => patchMessage(json("PATCH", { isHidden: true }), ctx(1)),
    ],
  ] as const;

  it.each([...readers, ...writers])(
    "%s: 401 for a guest",
    async (_name, call) => {
      world.user = null;
      expect((await call()).status).toBe(401);
    },
  );

  it.each([...readers, ...writers])(
    "%s: 403 for a fan",
    async (_name, call) => {
      world.user = { id: FAN, role: "fan", isBanned: false };
      expect((await call()).status).toBe(403);
    },
  );

  it("403 for a banned editor", async () => {
    world.user = { id: EDITOR, role: "editor", isBanned: true };
    expect((await listCountdowns()).status).toBe(403);
  });

  it("lets an admin in and never touches the cache for a refused call", async () => {
    world.user = { id: ADMIN, role: "admin", isBanned: false };
    expect((await listCountdowns()).status).toBe(200);
    world.user = null;
    await createCountdown(json("POST", countdownBody()));
    expect(revalidate).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------- countdowns

describe("countdowns", () => {
  it("creates a draft with teasers stored in the shape the database function reads", async () => {
    const res = await createCountdown(
      json(
        "POST",
        countdownBody({
          albumId: ALBUM_PUB,
          teasers: [
            { label: "First look", unlockAt: inDays(5), mediaId: IMG_OK },
          ],
        }),
      ),
    );
    expect(res.status).toBe(201);
    const body = await read(res);
    expect(body).toMatchObject({
      title: "Sample countdown",
      kind: "comeback",
      status: "draft",
      albumId: ALBUM_PUB,
      room: null,
    });
    expect(body.teasers).toHaveLength(1);

    const [row] = await rows<{
      teasers: { label: string; unlock_at: string; media_id: string }[];
    }>("select teasers from countdowns");
    expect(row.teasers[0]).toMatchObject({
      label: "First look",
      media_id: IMG_OK,
    });
    expect(Object.keys(row.teasers[0]).sort()).toEqual([
      "label",
      "media_id",
      "unlock_at",
    ]);
  });

  it("tells the cache after the commit, never before", async () => {
    await createCountdown(json("POST", countdownBody()));
    expect(world.log).toEqual(["commit", "revalidate"]);
    expect(revalidate).toHaveBeenCalledWith([TAG.fan, TAG.home]);
  });

  it("lists every countdown, drafts included, latest target first, with its room and the pickers", async () => {
    const a = await insertCountdown(pg, {
      title: "Later",
      targetAt: inDays(20),
    });
    const b = await insertCountdown(pg, {
      title: "Sooner",
      targetAt: inDays(2),
      status: "published",
    });
    await insertRoom(pg, b);
    const body = await read(await listCountdowns());
    expect(body.items.map((c: { title: string }) => c.title)).toEqual([
      "Later",
      "Sooner",
    ]);
    expect(body.items[0].id).toBe(a);
    expect(body.items[1].room).toMatchObject({
      countdownId: b,
      slowModeSec: 0,
    });
    expect(body.options.albums.map((x: { id: string }) => x.id)).toContain(
      ALBUM_PUB,
    );
    // Only licensed images are offered.
    const ids = body.options.images.map((x: { id: string }) => x.id);
    expect(ids).toEqual(expect.arrayContaining([IMG_OK, IMG_OK2]));
    expect(ids).not.toContain(IMG_TODO);
    expect(ids).not.toContain(NOT_IMAGE);
  });

  it("validates the body", async () => {
    for (const bad of [
      null,
      {},
      countdownBody({ title: "  " }),
      countdownBody({ kind: "party" }),
      countdownBody({ targetAt: "tomorrow" }),
      countdownBody({ albumId: "not-a-uuid" }),
      countdownBody({ teasers: [{ label: "x", unlockAt: inDays(1) }] }),
      countdownBody({
        teasers: Array(9).fill({
          label: "x",
          unlockAt: inDays(1),
          mediaId: IMG_OK,
        }),
      }),
      countdownBody({ status: "archived" }),
    ]) {
      const res = await createCountdown(json("POST", bad));
      expect(res.status, JSON.stringify(bad)).toBe(400);
      expect((await read(res)).error).toBeTruthy();
    }
    expect(revalidate).not.toHaveBeenCalled();
    expect(await rows("select 1 from countdowns")).toHaveLength(0);
  });

  it("publishes with a future or recent target and refuses one more than 7 days in the past", async () => {
    expect(
      (
        await createCountdown(
          json(
            "POST",
            countdownBody({ status: "published", targetAt: inDays(1) }),
          ),
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await createCountdown(
          json(
            "POST",
            countdownBody({ status: "published", targetAt: inDays(-3) }),
          ),
        )
      ).status,
    ).toBe(201);
    const old = await createCountdown(
      json(
        "POST",
        countdownBody({ status: "published", targetAt: inDays(-8) }),
      ),
    );
    expect(old.status).toBe(400);
    expect((await read(old)).error).toMatch(/future/);
    // A draft may be in the past.
    expect(
      (
        await createCountdown(
          json("POST", countdownBody({ targetAt: inDays(-60) })),
        )
      ).status,
    ).toBe(201);
    expect(await rows("select 1 from countdowns")).toHaveLength(3);
  });

  it("refuses a teaser image that is gone, not an image or unlicensed, naming the teaser", async () => {
    const make = (mediaId: string) =>
      createCountdown(
        json(
          "POST",
          countdownBody({
            teasers: [
              { label: "a", unlockAt: inDays(2), mediaId: IMG_OK },
              { label: "b", unlockAt: inDays(3), mediaId },
            ],
          }),
        ),
      );
    for (const [id, text] of [
      [IMG_MISSING, /no longer exists/],
      [NOT_IMAGE, /not an image/],
      [IMG_TODO, /no license/],
    ] as const) {
      const res = await make(id);
      expect(res.status).toBe(400);
      expect((await read(res)).error).toMatch(/^Teaser 2: /);
      expect((await read(await make(id))).error).toMatch(text);
    }
    expect(await rows("select 1 from countdowns")).toHaveLength(0);
  });

  it("refuses an album that is gone", async () => {
    const res = await createCountdown(
      json("POST", countdownBody({ albumId: MISSING })),
    );
    expect(res.status).toBe(400);
  });

  it("patches fields and runs the publish rule on the saved result", async () => {
    const id = await insertCountdown(pg, { targetAt: inDays(-30) });
    // Renaming a draft in the past is fine.
    const renamed = await patchCountdown(
      json("PATCH", { title: "Renamed" }),
      ctx(id),
    );
    expect(renamed.status).toBe(200);
    expect((await read(renamed)).title).toBe("Renamed");
    // Publishing it is not.
    const publish = await patchCountdown(
      json("PATCH", { status: "published" }),
      ctx(id),
    );
    expect(publish.status).toBe(400);
    // Moving the target and publishing in one request is.
    const both = await patchCountdown(
      json("PATCH", { status: "published", targetAt: inDays(5) }),
      ctx(id),
    );
    expect(both.status).toBe(200);
    expect((await read(both)).status).toBe("published");
    // A published countdown cannot be moved into the distant past.
    const move = await patchCountdown(
      json("PATCH", { targetAt: inDays(-30) }),
      ctx(id),
    );
    expect(move.status).toBe(400);
    const [row] = await rows<{ status: string }>(
      "select status from countdowns",
    );
    expect(row.status).toBe("published");
  });

  it("lets a countdown whose teaser image lost its license be unpublished, but not published again", async () => {
    const created = await read(
      await createCountdown(
        json(
          "POST",
          countdownBody({
            status: "published",
            teasers: [{ label: "a", unlockAt: inDays(2), mediaId: IMG_OK2 }],
          }),
        ),
      ),
    );
    await pg.exec(`update media set license = 'todo' where id = '${IMG_OK2}'`);
    expect(
      (
        await patchCountdown(
          json("PATCH", { status: "draft" }),
          ctx(created.id),
        )
      ).status,
    ).toBe(200);
    const again = await patchCountdown(
      json("PATCH", { status: "published" }),
      ctx(created.id),
    );
    expect(again.status).toBe(400);
    expect((await read(again)).error).toMatch(/Teaser 1: .*no license/);
  });

  it("answers 404 for an unknown or malformed id and 400 for an empty patch", async () => {
    expect(
      (await patchCountdown(json("PATCH", { title: "x" }), ctx(MISSING)))
        .status,
    ).toBe(404);
    expect(
      (await patchCountdown(json("PATCH", { title: "x" }), ctx("nope"))).status,
    ).toBe(404);
    expect((await removeCountdown(plain(), ctx(MISSING))).status).toBe(404);
    const id = await insertCountdown(pg);
    expect((await patchCountdown(json("PATCH", {}), ctx(id))).status).toBe(400);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("deletes a countdown with its room and chat", async () => {
    const id = await insertCountdown(pg);
    const room = await insertRoom(pg, id);
    await insertMessage(pg, room, FAN, "hello");
    const res = await removeCountdown(plain(), ctx(id));
    expect(await read(res)).toEqual({ deleted: true });
    expect(await rows("select 1 from countdowns")).toHaveLength(0);
    expect(await rows("select 1 from live_rooms")).toHaveLength(0);
    expect(await rows("select 1 from live_messages")).toHaveLength(0);
    expect(revalidate).toHaveBeenCalledWith([TAG.fan, TAG.home]);
  });
});

// ---------------------------------------------------------------- live rooms

describe("live rooms", () => {
  it("creates a room, then changes it without resetting the cheers", async () => {
    const id = await insertCountdown(pg);
    const made = await putRoom(
      json("PUT", roomBody({ slowModeSec: 7 })),
      ctx(id),
    );
    expect(made.status).toBe(200);
    expect(await read(made)).toMatchObject({
      countdownId: id,
      slowModeSec: 7,
      cheers: 0,
    });

    await pg.exec("update live_rooms set cheers = 42");
    const changed = await putRoom(
      json("PUT", roomBody({ slowModeSec: 0 })),
      ctx(id),
    );
    expect(await read(changed)).toMatchObject({ slowModeSec: 0, cheers: 42 });
    expect(await rows("select 1 from live_rooms")).toHaveLength(1);
    expect(revalidate).toHaveBeenCalledWith([TAG.fan, TAG.home]);
  });

  it("shows the room in the countdown list", async () => {
    const id = await insertCountdown(pg);
    await putRoom(json("PUT", roomBody()), ctx(id));
    const body = await read(await listCountdowns());
    expect(body.items[0].room).toMatchObject({
      countdownId: id,
      slowModeSec: 5,
    });
  });

  it("refuses a room that closes before it opens, a bad slow mode and a missing countdown", async () => {
    const id = await insertCountdown(pg);
    for (const bad of [
      roomBody({ opensAt: inDays(2), closesAt: inDays(1) }),
      roomBody({ opensAt: inDays(2), closesAt: inDays(2) }),
      roomBody({ slowModeSec: 61 }),
      roomBody({ slowModeSec: -1 }),
      roomBody({ slowModeSec: 2.5 }),
      roomBody({ opensAt: "soon" }),
      {},
    ])
      expect(
        (await putRoom(json("PUT", bad), ctx(id))).status,
        JSON.stringify(bad),
      ).toBe(400);
    expect((await putRoom(json("PUT", roomBody()), ctx(MISSING))).status).toBe(
      404,
    );
    expect(await rows("select 1 from live_rooms")).toHaveLength(0);
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("deletes a room with its chat and answers 404 when there is none", async () => {
    const id = await insertCountdown(pg);
    expect((await removeRoom(plain(), ctx(id))).status).toBe(404);
    const room = await insertRoom(pg, id);
    await insertMessage(pg, room, FAN, "hello");
    expect(await read(await removeRoom(plain(), ctx(id)))).toEqual({
      deleted: true,
    });
    expect(await rows("select 1 from live_rooms")).toHaveLength(0);
    expect(await rows("select 1 from live_messages")).toHaveLength(0);
    expect(await rows("select 1 from countdowns")).toHaveLength(1);
  });
});

// ---------------------------------------------------------------- photocards

describe("photocards", () => {
  it("creates a draft card and lists it with the pickers", async () => {
    const res = await createCard(
      json("POST", cardBody({ imageId: IMG_OK, sortOrder: 3 })),
    );
    expect(res.status).toBe(201);
    const card = await read(res);
    expect(card).toMatchObject({
      version: "A",
      status: "draft",
      sortOrder: 3,
      imageId: IMG_OK,
    });
    expect(card.image).toMatchObject({ id: IMG_OK, license: "own" });

    const list = await read(await listCards());
    expect(list.items).toHaveLength(1);
    expect(list.options.members).toHaveLength(5);
    expect(list.options.albums).toHaveLength(2);
    expect(list.options.images.map((x: { id: string }) => x.id)).not.toContain(
      IMG_TODO,
    );
  });

  it("trims the version and refuses a duplicate album, member and version with 409", async () => {
    await createCard(json("POST", cardBody({ version: " A " })));
    const dup = await createCard(json("POST", cardBody({ version: "A" })));
    expect(dup.status).toBe(409);
    expect((await read(dup)).error).toMatch(/already exists/);
    expect(
      (await createCard(json("POST", cardBody({ version: "B" })))).status,
    ).toBe(201);
    expect(
      (await createCard(json("POST", cardBody({ memberId: MEMBER_PUB2 }))))
        .status,
    ).toBe(201);
    expect(await rows("select 1 from photocards")).toHaveLength(3);
  });

  it("validates the body", async () => {
    for (const bad of [
      null,
      {},
      cardBody({ albumId: "x" }),
      cardBody({ version: " " }),
      cardBody({ version: "A/B" }),
      cardBody({ sortOrder: -1 }),
      cardBody({ imageId: "x" }),
    ])
      expect(
        (await createCard(json("POST", bad))).status,
        JSON.stringify(bad),
      ).toBe(400);
  });

  it("refuses references that are gone and images that do not qualify", async () => {
    expect(
      (await createCard(json("POST", cardBody({ albumId: MISSING })))).status,
    ).toBe(400);
    expect(
      (await createCard(json("POST", cardBody({ memberId: MISSING })))).status,
    ).toBe(400);
    for (const imageId of [IMG_MISSING, NOT_IMAGE, IMG_TODO])
      expect(
        (await createCard(json("POST", cardBody({ imageId })))).status,
      ).toBe(400);
    expect(await rows("select 1 from photocards")).toHaveLength(0);
  });

  it("publishes only when its album and member are published", async () => {
    const draftAlbum = await createCard(
      json("POST", cardBody({ albumId: ALBUM_DRAFT, status: "published" })),
    );
    expect(draftAlbum.status).toBe(400);
    expect((await read(draftAlbum)).error).toMatch(/Publish the album/);
    const draftMember = await createCard(
      json("POST", cardBody({ memberId: MEMBER_DRAFT, status: "published" })),
    );
    expect(draftMember.status).toBe(400);
    expect((await read(draftMember)).error).toMatch(/Publish the member/);
    // As drafts they are fine.
    expect(
      (
        await createCard(
          json(
            "POST",
            cardBody({ albumId: ALBUM_DRAFT, memberId: MEMBER_DRAFT }),
          ),
        )
      ).status,
    ).toBe(201);

    const ok = await read(
      await createCard(json("POST", cardBody({ status: "published" }))),
    );
    expect(ok.status).toBe("published");
  });

  it("patches a card and runs the rules on the saved result", async () => {
    const card = await read(
      await createCard(json("POST", cardBody({ albumId: ALBUM_DRAFT }))),
    );
    // Publishing a card of a draft album is refused...
    expect(
      (await patchCard(json("PATCH", { status: "published" }), ctx(card.id)))
        .status,
    ).toBe(400);
    // ...moving it to a published album and publishing in one request works.
    const moved = await patchCard(
      json("PATCH", {
        albumId: ALBUM_PUB,
        status: "published",
        imageId: IMG_OK,
      }),
      ctx(card.id),
    );
    expect(moved.status).toBe(200);
    expect(await read(moved)).toMatchObject({
      albumId: ALBUM_PUB,
      status: "published",
      imageId: IMG_OK,
    });
    // The image can be removed again.
    expect(
      (
        await read(
          await patchCard(json("PATCH", { imageId: null }), ctx(card.id)),
        )
      ).image,
    ).toBeNull();
    // A card whose image lost its license can still be unpublished.
    await patchCard(json("PATCH", { imageId: IMG_OK }), ctx(card.id));
    await pg.exec(`update media set license = 'todo' where id = '${IMG_OK}'`);
    expect(
      (await patchCard(json("PATCH", { status: "draft" }), ctx(card.id)))
        .status,
    ).toBe(200);
    expect(
      (await patchCard(json("PATCH", { status: "published" }), ctx(card.id)))
        .status,
    ).toBe(400);
  });

  it("refuses a patch that would duplicate another card", async () => {
    await createCard(json("POST", cardBody({ version: "A" })));
    const b = await read(
      await createCard(json("POST", cardBody({ version: "B" }))),
    );
    const res = await patchCard(json("PATCH", { version: "A" }), ctx(b.id));
    expect(res.status).toBe(409);
    // Saving a card with its own key is not a duplicate.
    expect(
      (
        await patchCard(
          json("PATCH", { version: "B", sortOrder: 4 }),
          ctx(b.id),
        )
      ).status,
    ).toBe(200);
  });

  it("answers 404 for an unknown card", async () => {
    expect(
      (await patchCard(json("PATCH", { version: "B" }), ctx(MISSING))).status,
    ).toBe(404);
    expect((await removeCard(plain(), ctx(MISSING))).status).toBe(404);
  });

  it("deletes a card and the fans' marks on it, but refuses one that is part of a trade", async () => {
    const a = await read(
      await createCard(
        json("POST", cardBody({ version: "A", status: "published" })),
      ),
    );
    const b = await read(
      await createCard(
        json("POST", cardBody({ version: "B", status: "published" })),
      ),
    );
    await pg.exec(`
      insert into fan_cards (user_id, photocard_id, state) values ('${FAN}', '${a.id}', 'have'), ('${FAN2}', '${b.id}', 'have');
    `);
    const gone = await removeCard(plain(), ctx(b.id));
    expect(await read(gone)).toEqual({ deleted: true });
    expect(await rows("select 1 from fan_cards")).toHaveLength(1);

    const c = await read(
      await createCard(json("POST", cardBody({ version: "C" }))),
    );
    await pg.exec(
      `insert into trade_requests (from_user, to_user, give_card_id, get_card_id) values ('${FAN}', '${FAN2}', '${a.id}', '${c.id}')`,
    );
    const blocked = await removeCard(plain(), ctx(c.id));
    expect(blocked.status).toBe(409);
    expect((await read(blocked)).error).toMatch(/Draft/);
    expect(await rows("select 1 from photocards")).toHaveLength(2);
  });
});

describe("photocard set", () => {
  it("creates 5 members x versions A and B as drafts, covering a draft member too", async () => {
    const res = await createSet(json("POST", { albumId: ALBUM_PUB }));
    expect(res.status).toBe(201);
    expect(await read(res)).toEqual({ created: 10, skipped: 0 });
    const cards = await rows<{
      status: string;
      version: string;
      sort_order: number;
    }>(
      "select status, version, sort_order from photocards order by sort_order",
    );
    expect(cards).toHaveLength(10);
    expect(new Set(cards.map((c) => c.status))).toEqual(new Set(["draft"]));
    expect(cards.map((c) => c.version)).toEqual([
      "A",
      "B",
      "A",
      "B",
      "A",
      "B",
      "A",
      "B",
      "A",
      "B",
    ]);
    expect(cards.map((c) => c.sort_order)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(revalidate).toHaveBeenCalledWith([TAG.fan, TAG.home]);
  });

  it("skips the cards that exist and is safe to run twice", async () => {
    await createCard(
      json(
        "POST",
        cardBody({ version: "A", status: "published", sortOrder: 99 }),
      ),
    );
    expect(
      await read(await createSet(json("POST", { albumId: ALBUM_PUB }))),
    ).toEqual({ created: 9, skipped: 1 });
    expect(
      await read(await createSet(json("POST", { albumId: ALBUM_PUB }))),
    ).toEqual({ created: 0, skipped: 10 });
    expect(await rows("select 1 from photocards")).toHaveLength(10);
    // The existing card keeps its status and sort order.
    const [kept] = await rows<{ status: string; sort_order: number }>(
      `select status, sort_order from photocards where member_id = '${MEMBER_PUB}' and version = 'A'`,
    );
    expect(kept).toEqual({ status: "published", sort_order: 99 });
  });

  it("works for a draft album, another album does not collide, and a missing album is 404", async () => {
    await createSet(json("POST", { albumId: ALBUM_PUB }));
    expect(
      await read(await createSet(json("POST", { albumId: ALBUM_DRAFT }))),
    ).toEqual({ created: 10, skipped: 0 });
    expect((await createSet(json("POST", { albumId: MISSING }))).status).toBe(
      404,
    );
    expect((await createSet(json("POST", { albumId: "x" }))).status).toBe(400);
    expect(await rows("select 1 from photocards")).toHaveLength(20);
  });

  it("refuses to run with no members", async () => {
    await pg.exec("delete from members");
    try {
      const res = await createSet(json("POST", { albumId: ALBUM_PUB }));
      expect(res.status).toBe(400);
      expect((await read(res)).error).toMatch(/no members/);
    } finally {
      await seedMembers(pg);
    }
  });
});

// ---------------------------------------------------------------- room items

describe("room items", () => {
  it("creates an item whose rule the database accepts and lists it with the models", async () => {
    const res = await createItem(
      json(
        "POST",
        itemBody({ ruleKind: "card", ruleCount: 8, modelId: MODEL_OK }),
      ),
    );
    expect(res.status).toBe(201);
    expect(await read(res)).toMatchObject({
      slug: "desk-lamp",
      ruleKind: "card",
      ruleCount: 8,
      status: "draft",
      modelId: MODEL_OK,
    });
    const [row] = await rows<{ unlock_rule: unknown }>(
      "select unlock_rule from room_items",
    );
    expect(row.unlock_rule).toEqual({ kind: "card", count: 8 });

    const list = await read(await listItems());
    expect(list.items).toHaveLength(1);
    expect(list.items[0].model).toMatchObject({
      id: MODEL_OK,
      name: "lamp.glb",
    });
    expect(list.options.models.map((m: { id: string }) => m.id)).toEqual([
      MODEL_OK,
    ]);
  });

  it("validates the body, including a rule the database would reject", async () => {
    for (const bad of [
      null,
      {},
      itemBody({ slug: "Desk Lamp" }),
      itemBody({ slug: "" }),
      itemBody({ name: " " }),
      itemBody({ ruleKind: "gacha" }),
      itemBody({ ruleCount: 0 }),
      itemBody({ ruleCount: 1.5 }),
      itemBody({ ruleCount: "3" }),
      itemBody({ ruleCount: 1_000_000_000 }),
      itemBody({ modelId: "x" }),
    ])
      expect(
        (await createItem(json("POST", bad))).status,
        JSON.stringify(bad),
      ).toBe(400);
    expect(await rows("select 1 from room_items")).toHaveLength(0);
    for (const kind of [
      "login",
      "card",
      "live_attend",
      "mission",
      "stream_log",
    ])
      expect(
        (
          await createItem(
            json(
              "POST",
              itemBody({ slug: `k-${kind.replace("_", "-")}`, ruleKind: kind }),
            ),
          )
        ).status,
      ).toBe(201);
    expect(
      (
        await createItem(
          json("POST", itemBody({ slug: "big", ruleCount: 999_999_999 })),
        )
      ).status,
    ).toBe(201);
  });

  it("refuses a slug that is taken with 409", async () => {
    await createItem(json("POST", itemBody()));
    const dup = await createItem(json("POST", itemBody({ name: "Other" })));
    expect(dup.status).toBe(409);
    expect((await read(dup)).error).toMatch(/slug/);
    const other = await read(
      await createItem(json("POST", itemBody({ slug: "rug" }))),
    );
    expect(
      (await patchItem(json("PATCH", { slug: "desk-lamp" }), ctx(other.id)))
        .status,
    ).toBe(409);
    expect(
      (
        await patchItem(
          json("PATCH", { slug: "rug", name: "Rug" }),
          ctx(other.id),
        )
      ).status,
    ).toBe(200);
  });

  it("refuses a model that is gone, not a .glb, or unlicensed", async () => {
    for (const modelId of [MISSING, IMG_OK, MODEL_TODO]) {
      const res = await createItem(json("POST", itemBody({ modelId })));
      expect(res.status, modelId).toBe(400);
    }
    expect(await rows("select 1 from room_items")).toHaveLength(0);
  });

  it("patches the rule and the model, keeping the part that is not sent", async () => {
    const item = await read(
      await createItem(
        json("POST", itemBody({ ruleKind: "login", ruleCount: 3 })),
      ),
    );
    const count = await read(
      await patchItem(json("PATCH", { ruleCount: 5 }), ctx(item.id)),
    );
    expect(count).toMatchObject({ ruleKind: "login", ruleCount: 5 });
    const kind = await read(
      await patchItem(json("PATCH", { ruleKind: "live_attend" }), ctx(item.id)),
    );
    expect(kind).toMatchObject({ ruleKind: "live_attend", ruleCount: 5 });
    const model = await read(
      await patchItem(
        json("PATCH", { modelId: MODEL_OK, status: "published" }),
        ctx(item.id),
      ),
    );
    expect(model).toMatchObject({ modelId: MODEL_OK, status: "published" });
    expect(
      (
        await read(
          await patchItem(json("PATCH", { modelId: null }), ctx(item.id)),
        )
      ).model,
    ).toBeNull();
    expect((await patchItem(json("PATCH", {}), ctx(item.id))).status).toBe(400);
  });

  it("lets an item whose model lost its license be unpublished but not published again", async () => {
    const item = await read(
      await createItem(
        json("POST", itemBody({ modelId: MODEL_OK, status: "published" })),
      ),
    );
    await pg.exec(`update media set license = 'todo' where id = '${MODEL_OK}'`);
    expect(
      (await patchItem(json("PATCH", { status: "draft" }), ctx(item.id)))
        .status,
    ).toBe(200);
    expect(
      (await patchItem(json("PATCH", { status: "published" }), ctx(item.id)))
        .status,
    ).toBe(400);
    await pg.exec(`update media set license = 'own' where id = '${MODEL_OK}'`);
  });

  it("deletes an item and what fans unlocked of it", async () => {
    const item = await read(await createItem(json("POST", itemBody())));
    await pg.exec(
      `insert into fan_room_items (user_id, item_id) values ('${FAN}', '${item.id}')`,
    );
    expect(await read(await removeItem(plain(), ctx(item.id)))).toEqual({
      deleted: true,
    });
    expect(await rows("select 1 from room_items")).toHaveLength(0);
    expect(await rows("select 1 from fan_room_items")).toHaveLength(0);
    expect((await removeItem(plain(), ctx(item.id))).status).toBe(404);
    expect(
      (await patchItem(json("PATCH", { name: "x" }), ctx(MISSING))).status,
    ).toBe(404);
  });

  it("writes the same rule shape the activity function unlocks by", async () => {
    // A published item whose rule is met unlocks for a fan when they log activity.
    await createItem(
      json(
        "POST",
        itemBody({
          slug: "welcome-rug",
          ruleKind: "login",
          ruleCount: 1,
          status: "published",
        }),
      ),
    );
    await withUserOn(pg, FAN, (db) =>
      db.execute(sql`select app.log_fan_activity('login')`),
    );
    expect(
      await rows("select 1 from fan_room_items where user_id = $1", [FAN]),
    ).toHaveLength(1);
  });
});

// ---------------------------------------------------------------- live moderation

describe("live moderation", () => {
  async function roomWithMessages(count = 3) {
    const countdown = await insertCountdown(pg, {
      title: "Sample countdown",
      status: "published",
    });
    const room = await insertRoom(pg, countdown);
    const ids: number[] = [];
    for (let i = 1; i <= count; i++)
      ids.push(
        await insertMessage(
          pg,
          room,
          i % 2 ? FAN : FAN2,
          `Sample message ${i}`,
        ),
      );
    return { countdown, room, ids };
  }
  const messagesUrl = (room: string, extra = "") =>
    plain(`http://test.local/api/admin/fan/messages?roomId=${room}${extra}`);

  it("lists the rooms with their countdown's title", async () => {
    const { room, countdown } = await roomWithMessages(0);
    const body = await read(await listRooms());
    expect(body.items).toEqual([
      expect.objectContaining({
        id: room,
        countdownId: countdown,
        countdownTitle: "Sample countdown",
        cheers: 0,
      }),
    ]);
  });

  it("lists the newest messages first with the author's name, hidden ones included", async () => {
    const { room, ids } = await roomWithMessages(3);
    await pg.exec(
      `update live_messages set is_hidden = true where id = ${ids[1]}`,
    );
    const body = await read(await listMessages(messagesUrl(room)));
    expect(body.more).toBe(false);
    expect(body.items.map((m: { id: number }) => m.id)).toEqual([
      ids[2],
      ids[1],
      ids[0],
    ]);
    expect(body.items.map((m: { isHidden: boolean }) => m.isHidden)).toEqual([
      false,
      true,
      false,
    ]);
    // A fan without a display name gets a placeholder, never an empty string.
    expect(
      body.items.map((m: { displayName: string }) => m.displayName),
    ).toEqual(["Fan One", "Unnamed fan", "Fan One"]);
    expect(body.items[0]).toMatchObject({
      roomId: room,
      userId: FAN,
      body: "Sample message 3",
    });
  });

  it("pages back with `before` and says when there is more", async () => {
    const { room, ids } = await roomWithMessages(5);
    const first = await read(await listMessages(messagesUrl(room, "&limit=2")));
    expect(first.items.map((m: { id: number }) => m.id)).toEqual([
      ids[4],
      ids[3],
    ]);
    expect(first.more).toBe(true);
    const next = await read(
      await listMessages(messagesUrl(room, `&limit=2&before=${ids[3]}`)),
    );
    expect(next.items.map((m: { id: number }) => m.id)).toEqual([
      ids[2],
      ids[1],
    ]);
    expect(next.more).toBe(true);
    const last = await read(
      await listMessages(messagesUrl(room, `&limit=2&before=${ids[1]}`)),
    );
    expect(last.items.map((m: { id: number }) => m.id)).toEqual([ids[0]]);
    expect(last.more).toBe(false);
  });

  it("shows only the chosen room's messages and refuses a missing or bad room id", async () => {
    const a = await roomWithMessages(2);
    const second = await insertCountdown(pg, { title: "Other" });
    const otherRoom = await insertRoom(pg, second);
    await insertMessage(pg, otherRoom, FAN, "Elsewhere");
    expect(
      (await read(await listMessages(messagesUrl(a.room)))).items,
    ).toHaveLength(2);
    expect(
      (await read(await listMessages(messagesUrl(otherRoom)))).items,
    ).toHaveLength(1);
    expect(
      (await listMessages(plain("http://test.local/api/admin/fan/messages")))
        .status,
    ).toBe(400);
    expect((await listMessages(messagesUrl("nope"))).status).toBe(400);
    expect((await listMessages(messagesUrl(a.room, "&limit=0"))).status).toBe(
      400,
    );
    expect(
      (await read(await listMessages(messagesUrl(MISSING)))).items,
    ).toEqual([]);
  });

  it("hides and shows a message and changes nothing else", async () => {
    const { ids } = await roomWithMessages(2);
    const hide = await patchMessage(
      json("PATCH", { isHidden: true }),
      ctx(ids[0]),
    );
    expect(hide.status).toBe(200);
    expect(await read(hide)).toMatchObject({
      id: ids[0],
      isHidden: true,
      displayName: "Fan One",
      body: "Sample message 1",
    });
    const flags = await rows<{ id: string; is_hidden: boolean; body: string }>(
      "select id, is_hidden, body from live_messages order by id",
    );
    expect(flags.map((r) => r.is_hidden)).toEqual([true, false]);
    expect(flags.map((r) => r.body)).toEqual([
      "Sample message 1",
      "Sample message 2",
    ]);

    const show = await patchMessage(
      json("PATCH", { isHidden: false }),
      ctx(ids[0]),
    );
    expect((await read(show)).isHidden).toBe(false);
    // The chat is read per request and never cached: nothing to revalidate.
    expect(revalidate).not.toHaveBeenCalled();
  });

  it("validates the body and answers 404 for an unknown message", async () => {
    const { ids } = await roomWithMessages(1);
    expect((await patchMessage(json("PATCH", {}), ctx(ids[0]))).status).toBe(
      400,
    );
    expect(
      (await patchMessage(json("PATCH", { isHidden: "yes" }), ctx(ids[0])))
        .status,
    ).toBe(400);
    expect(
      (await patchMessage(json("PATCH", { isHidden: true }), ctx(999_999)))
        .status,
    ).toBe(404);
    expect(
      (await patchMessage(json("PATCH", { isHidden: true }), ctx("abc")))
        .status,
    ).toBe(404);
    expect(
      (await patchMessage(json("PATCH", { isHidden: true }), ctx(0))).status,
    ).toBe(404);
  });

  it("is enforced by the database: a fan cannot hide a message even through the same query", async () => {
    const { ids } = await roomWithMessages(1);
    const result = await withUserOn(pg, FAN, (db) =>
      setMessageHidden(db, ids[0], true),
    );
    expect(result.status).not.toBe("ok");
    const [row] = await rows<{ is_hidden: boolean }>(
      "select is_hidden from live_messages",
    );
    expect(row.is_hidden).toBe(false);
  });
});
