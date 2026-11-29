import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { FEED_PAGE } from "@/lib/fan/live-core";
import {
  cheer,
  getFeed,
  getLiveView,
  heartbeat,
  logAttendance,
  postMessage,
  toLiveError,
  LiveError,
} from "@/lib/fan/live-queries";
import { createMigratedDb } from "../db/helpers";
import {
  ALICE,
  BANNED,
  BOB,
  CARA,
  CD,
  resetLive,
  ROOM,
  seedProfiles,
  seedWorld,
  UNKNOWN,
  withUserOn,
} from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
  await seedProfiles(pg);
  await seedWorld(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await resetLive(pg);
});

/** What a call ends in: "ok" or the LiveError kind. */
const outcome = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e) => (e instanceof LiveError ? e.kind : `other:${String(e)}`),
  );

describe("toLiveError", () => {
  it("maps the SQLSTATEs of the fan migration, also through a wrapped cause", () => {
    const thrown = (e: unknown, slow?: number) => {
      try {
        toLiveError(e, slow);
      } catch (x) {
        return x as LiveError;
      }
    };
    expect(thrown({ code: "H2H01" }, 5)).toMatchObject({
      kind: "slow_mode",
      slowModeSec: 5,
    });
    expect(thrown({ code: "H2H03" })).toMatchObject({ kind: "closed" });
    expect(thrown({ code: "28000" })).toMatchObject({ kind: "sign_in" });
    expect(thrown({ code: "42501" })).toMatchObject({ kind: "not_allowed" });
    expect(thrown({ code: "23503" })).toMatchObject({ kind: "not_found" });
    expect(
      thrown({ message: "wrapped", cause: { code: "H2H01" } }),
    ).toMatchObject({ kind: "slow_mode" });
  });

  it("rethrows anything else untouched", () => {
    const boom = new Error("boom");
    expect(() => toLiveError(boom)).toThrow(boom);
  });
});

describe("getLiveView", () => {
  it("returns the published countdown with its room, for a guest", async () => {
    const v = await withUserOn(pg, null, (db) => getLiveView(db, CD.main));
    expect(v?.countdown).toMatchObject({
      id: CD.main,
      title: "Sample comeback",
      kind: "comeback",
    });
    expect(Date.parse(v!.countdown.targetAt)).toBeGreaterThan(Date.now());
    expect(v?.room).toMatchObject({
      id: ROOM.main,
      slowModeSec: 60,
      cheers: 0,
      online: 0,
    });
    expect(Date.parse(v!.room!.opensAt)).toBeLessThan(Date.now());
    expect(Date.parse(v!.room!.closesAt)).toBeGreaterThan(Date.now());
  });

  it("has a null room when no live room exists yet", async () => {
    const v = await withUserOn(pg, null, (db) => getLiveView(db, CD.noRoom));
    expect(v?.countdown.id).toBe(CD.noRoom);
    expect(v?.room).toBeNull();
  });

  it("does not show a draft or an unknown countdown", async () => {
    expect(
      await withUserOn(pg, null, (db) => getLiveView(db, CD.draft)),
    ).toBeNull();
    expect(
      await withUserOn(pg, null, (db) => getLiveView(db, UNKNOWN)),
    ).toBeNull();
  });
});

describe("presence and the online count", () => {
  it("counts signed-in fans and guests once each, however often they beat", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) =>
        heartbeat(db, ALICE, ROOM.main, null),
      ),
    ).toBe(1);
    expect(
      await withUserOn(pg, ALICE, (db) =>
        heartbeat(db, ALICE, ROOM.main, null),
      ),
    ).toBe(1);
    expect(
      await withUserOn(pg, null, (db) =>
        heartbeat(db, null, ROOM.main, "anon-guest-0001"),
      ),
    ).toBe(2);
    expect(
      await withUserOn(pg, null, (db) =>
        heartbeat(db, null, ROOM.main, "anon-guest-0001"),
      ),
    ).toBe(2);
    expect(
      await withUserOn(pg, BOB, (db) => heartbeat(db, BOB, ROOM.main, null)),
    ).toBe(3);
    const rows = await pg.query<{ n: number }>(
      "select count(*)::int as n from live_presence where room_id = $1",
      [ROOM.main],
    );
    expect(rows.rows[0].n).toBe(3);
  });

  it("needs a user or an anonymous id", async () => {
    await expect(
      withUserOn(pg, null, (db) => heartbeat(db, null, ROOM.main, null)),
    ).rejects.toThrow();
  });

  it("an unknown room is not_found", async () => {
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) => heartbeat(db, ALICE, UNKNOWN, null)),
      ),
    ).toBe("not_found");
  });

  it("counts only rows seen in the last 45 seconds", async () => {
    await withUserOn(pg, ALICE, (db) => heartbeat(db, ALICE, ROOM.main, null));
    await withUserOn(pg, BOB, (db) => heartbeat(db, BOB, ROOM.main, null));
    const online = async () =>
      (await withUserOn(pg, null, (db) => getFeed(db, null, ROOM.main, null)))
        ?.online;
    expect(await online()).toBe(2);

    await pg.query(
      "update live_presence set seen_at = now() - interval '44 seconds' where user_id = $1",
      [BOB],
    );
    expect(await online()).toBe(2);
    await pg.query(
      "update live_presence set seen_at = now() - interval '46 seconds' where user_id = $1",
      [BOB],
    );
    expect(await online()).toBe(1);

    await withUserOn(pg, BOB, (db) => heartbeat(db, BOB, ROOM.main, null)); // back online
    expect(await online()).toBe(2);
  });

  it("a guest cannot write presence as a user", async () => {
    await expect(
      withUserOn(pg, null, (db) => heartbeat(db, ALICE, ROOM.main, null)),
    ).rejects.toThrow();
  });
});

describe("chat feed", () => {
  it("shows a message to another fan with the author's display name and no user id", async () => {
    const sent = await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "hello room"),
    );
    expect(sent).toMatchObject({ body: "hello room", name: "Alice Sample" });

    const feed = await withUserOn(pg, BOB, (db) =>
      getFeed(db, BOB, ROOM.main, null),
    );
    expect(feed?.canRead).toBe(true);
    expect(feed?.messages.map((m) => m.body)).toEqual(["hello room"]);
    expect(Object.keys(feed!.messages[0]).sort()).toEqual([
      "at",
      "body",
      "id",
      "name",
      "tone",
    ]);
    expect(Math.abs(feed!.serverNow - Date.now())).toBeLessThan(5_000);
  });

  it("gives guests the counts only", async () => {
    await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "hello"),
    );
    await withUserOn(pg, ALICE, (db) => cheer(db, ROOM.main));
    const guest = await withUserOn(pg, null, (db) =>
      getFeed(db, null, ROOM.main, null),
    );
    expect(guest).toMatchObject({ canRead: false, messages: [], cheers: 1 });
  });

  it("names an author without a display name, or banned since, with the fallback", async () => {
    await withUserOn(pg, CARA, (db) =>
      postMessage(db, CARA, ROOM.main, "no name"),
    );
    await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "soon banned"),
    );
    await pg.query("update profiles set is_banned = true where id = $1", [
      ALICE,
    ]);
    const feed = await withUserOn(pg, BOB, (db) =>
      getFeed(db, BOB, ROOM.main, null),
    );
    expect(feed?.messages.map((m) => [m.body, m.name])).toEqual([
      ["no name", "GLLIT fan"],
      ["soon banned", "GLLIT fan"],
    ]);
  });

  it("returns only newer messages after a cursor, in order", async () => {
    const first = await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "one"),
    );
    const second = await withUserOn(pg, BOB, (db) =>
      postMessage(db, BOB, ROOM.main, "two"),
    );
    const third = await withUserOn(pg, CARA, (db) =>
      postMessage(db, CARA, ROOM.main, "three"),
    );
    const after = await withUserOn(pg, ALICE, (db) =>
      getFeed(db, ALICE, ROOM.main, first.id),
    );
    expect(after?.messages.map((m) => m.id)).toEqual([second.id, third.id]);
    const none = await withUserOn(pg, ALICE, (db) =>
      getFeed(db, ALICE, ROOM.main, third.id),
    );
    expect(none?.messages).toEqual([]);
  });

  it("starts with the newest page, oldest first", async () => {
    // one author, 60 rows: slow mode is off for this fixture insert only
    await pg.exec(
      "alter table live_messages disable trigger live_messages_slow_mode",
    );
    try {
      await pg.query(
        `insert into live_messages (room_id, user_id, body, created_at)
         select $1, $2, 'm' || g, now() - make_interval(secs => 100 - g) from generate_series(1, 60) g`,
        [ROOM.main, ALICE],
      );
    } finally {
      await pg.exec(
        "alter table live_messages enable trigger live_messages_slow_mode",
      );
    }
    const feed = await withUserOn(pg, BOB, (db) =>
      getFeed(db, BOB, ROOM.main, null),
    );
    const bodies = feed!.messages.map((m) => m.body);
    expect(bodies).toHaveLength(FEED_PAGE);
    expect(bodies[0]).toBe("m11");
    expect(bodies.at(-1)).toBe("m60");
  });

  it("hides a hidden message from fans", async () => {
    const m = await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "to hide"),
    );
    await withUserOn(pg, BOB, (db) => postMessage(db, BOB, ROOM.main, "stays"));
    await pg.query("update live_messages set is_hidden = true where id = $1", [
      m.id,
    ]);
    const feed = await withUserOn(pg, CARA, (db) =>
      getFeed(db, CARA, ROOM.main, null),
    );
    expect(feed?.messages.map((x) => x.body)).toEqual(["stays"]);
  });

  it("an unknown room has no feed", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) => getFeed(db, ALICE, UNKNOWN, null)),
    ).toBeNull();
  });
});

describe("posting", () => {
  it("slow mode refuses a second message inside the window, with the room's seconds", async () => {
    await withUserOn(pg, ALICE, (db) =>
      postMessage(db, ALICE, ROOM.main, "first"),
    );
    await expect(
      withUserOn(pg, ALICE, (db) =>
        postMessage(db, ALICE, ROOM.main, "too soon"),
      ),
    ).rejects.toMatchObject({ kind: "slow_mode", slowModeSec: 60 });
    // another fan is not slowed down by Alice
    expect(
      await outcome(
        withUserOn(pg, BOB, (db) => postMessage(db, BOB, ROOM.main, "me too")),
      ),
    ).toBe("ok");
    // and once the window has passed Alice can talk again
    await pg.query(
      "update live_messages set created_at = now() - interval '61 seconds' where user_id = $1",
      [ALICE],
    );
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) =>
          postMessage(db, ALICE, ROOM.main, "later"),
        ),
      ),
    ).toBe("ok");
  });

  it("is closed before opens_at and after closes_at", async () => {
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) =>
          postMessage(db, ALICE, ROOM.before, "early"),
        ),
      ),
    ).toBe("closed");
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) =>
          postMessage(db, ALICE, ROOM.closed, "late"),
        ),
      ),
    ).toBe("closed");
  });

  it("refuses a banned fan and an unknown room", async () => {
    expect(
      await outcome(
        withUserOn(pg, BANNED, (db) =>
          postMessage(db, BANNED, ROOM.main, "hi"),
        ),
      ),
    ).toBe("not_allowed");
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) => postMessage(db, ALICE, UNKNOWN, "hi")),
      ),
    ).toBe("not_found");
  });

  it("cannot post as another user", async () => {
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) =>
          postMessage(db, BOB, ROOM.main, "forged"),
        ),
      ),
    ).toBe("not_allowed");
  });

  it("refuses an empty or over-long body (the table's check)", async () => {
    expect(
      await outcome(
        withUserOn(pg, ALICE, (db) => postMessage(db, ALICE, ROOM.main, "")),
      ),
    ).toMatch(/^other:/);
    expect(
      await outcome(
        withUserOn(pg, BOB, (db) =>
          postMessage(db, BOB, ROOM.main, "x".repeat(201)),
        ),
      ),
    ).toMatch(/^other:/);
  });
});

describe("cheers", () => {
  it("counts up in an open room and the feed shows the total", async () => {
    expect(await withUserOn(pg, ALICE, (db) => cheer(db, ROOM.main))).toBe(1);
    expect(await withUserOn(pg, BOB, (db) => cheer(db, ROOM.main))).toBe(2);
    expect(
      (await withUserOn(pg, null, (db) => getFeed(db, null, ROOM.main, null)))
        ?.cheers,
    ).toBe(2);
  });

  it("is refused in a closed or not yet open room, for a banned fan, and for a guest", async () => {
    expect(
      await outcome(withUserOn(pg, ALICE, (db) => cheer(db, ROOM.closed))),
    ).toBe("closed");
    expect(
      await outcome(withUserOn(pg, ALICE, (db) => cheer(db, ROOM.before))),
    ).toBe("closed");
    expect(
      await outcome(withUserOn(pg, BANNED, (db) => cheer(db, ROOM.main))),
    ).toBe("not_allowed");
    expect(
      await outcome(withUserOn(pg, null, (db) => cheer(db, ROOM.main))),
    ).toBe("sign_in");
  });
});

describe("attendance", () => {
  const activity = async (user: string) =>
    (
      await pg.query<{ kind: string; ref_id: string }>(
        "select kind, ref_id from fan_activity where user_id = $1",
        [user],
      )
    ).rows;

  it("is not logged before the countdown reached zero", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) => logAttendance(db, ROOM.main)),
    ).toBe(false);
    expect(await activity(ALICE)).toEqual([]);
  });

  it("is logged once for the countdown after zero, however often the client asks", async () => {
    expect(
      await withUserOn(pg, ALICE, (db) => logAttendance(db, ROOM.past)),
    ).toBe(true);
    expect(
      await withUserOn(pg, ALICE, (db) => logAttendance(db, ROOM.past)),
    ).toBe(true);
    expect(await activity(ALICE)).toEqual([
      { kind: "live_attend", ref_id: CD.past },
    ]);
  });

  it("is not logged when the room is closed, and is refused for a guest, a banned fan and an unknown room", async () => {
    await pg.query(
      "update countdowns set target_at = now() - interval '1 minute' where id = $1",
      [CD.closed],
    );
    expect(
      await withUserOn(pg, ALICE, (db) => logAttendance(db, ROOM.closed)),
    ).toBe(false);
    expect(
      await outcome(withUserOn(pg, null, (db) => logAttendance(db, ROOM.past))),
    ).toBe("sign_in");
    expect(
      await outcome(
        withUserOn(pg, BANNED, (db) => logAttendance(db, ROOM.past)),
      ),
    ).toBe("not_allowed");
    expect(
      await outcome(withUserOn(pg, ALICE, (db) => logAttendance(db, UNKNOWN))),
    ).toBe("not_found");
    expect(await activity(ALICE)).toEqual([]);
  });
});
