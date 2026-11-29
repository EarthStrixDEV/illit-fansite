import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  readFanProfile,
  readHubContent,
  readHubCountdown,
  saveFanProfile,
} from "@/lib/fan/hub-queries";
import { createMigratedDb } from "../db/helpers";
import { ALICE, BOB, ID, seedHub, withUserOn } from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
  await seedHub(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});

const guest = <T>(fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, null, fn);
const as = <T>(user: string, fn: Parameters<typeof withUserOn<T>>[2]) =>
  withUserOn(pg, user, fn);

describe("published hub content, read as a guest", () => {
  it("lists published members in order, with a licensed photo or none, and a safe color", async () => {
    const { members } = await guest((db) => readHubContent(db));
    expect(members.map((m) => m.name)).toEqual(["Member A", "Member B"]);
    expect(members[0]).toMatchObject({
      id: ID.memberA,
      nameNative: "A-native",
      color: "#FFB3D1",
      photo: {
        url: "https://example.test/avatar.jpg",
        alt: "Avatar alt",
        credit: "Credit A",
      },
    });
    expect(members[1]).toMatchObject({ color: "#B8C8FF", photo: null });
  });

  it("hides a member's photo whose license is unknown", async () => {
    await pg.exec(
      `update media set license = 'todo' where id = '${ID.mediaAvatar}'`,
    );
    try {
      const { members } = await guest((db) => readHubContent(db));
      expect(members[0].photo).toBeNull();
    } finally {
      await pg.exec(
        `update media set license = 'licensed' where id = '${ID.mediaAvatar}'`,
      );
    }
  });

  it("lists dated, published releases oldest first, with era colors that are always valid", async () => {
    const { eras } = await guest((db) => readHubContent(db));
    expect(eras.map((e) => e.title)).toEqual(["Release Old", "Release New"]);
    expect(eras[0]).toMatchObject({
      sub: "Mini album · Mar 25, 2024",
      from: "#FFE3EE",
      to: "#FF8CC0",
    });
    // 'bad' is not a color: that end falls back, the valid start stays
    expect(eras[1].from).toBe("#DCE6FF");
    expect(eras[1].to).toMatch(/^#[0-9a-f]{6}$/i);
    expect(eras[1].sub).toBe("Single album · Jun 16, 2025");
  });

  it("returns the next published countdown that has not passed, with a room flag", async () => {
    const c = await guest((db) => readHubCountdown(db));
    expect(c).toMatchObject({
      id: ID.cdSoon,
      title: "Soon",
      kind: "comeback",
      hasRoom: true,
    });
    expect(Date.parse(c!.targetAt)).toBeGreaterThan(Date.now());
  });

  it("moves on to the next countdown once the first has passed, which has no room", async () => {
    const later = new Date(Date.now() + 6 * 86_400_000);
    const c = await guest((db) => readHubCountdown(db, later));
    expect(c).toMatchObject({ id: ID.cdLater, hasRoom: false, teasers: [] });
    expect(
      await guest((db) =>
        readHubCountdown(db, new Date(Date.now() + 40 * 86_400_000)),
      ),
    ).toBeNull();
  });

  it("gives a teaser its image only after its unlock time, and only when licensed", async () => {
    const c = await guest((db) => readHubCountdown(db));
    const by = Object.fromEntries(c!.teasers.map((t) => [t.label, t]));
    expect(Object.keys(by)).toEqual([
      "Open",
      "Locked",
      "Unlicensed",
      "No time",
    ]);
    expect(by.Open.image).toEqual({
      url: "https://example.test/open.jpg",
      alt: "Teaser image",
      credit: "Credit T",
    });
    expect(by.Locked.image).toBeNull();
    expect(by.Locked.unlockAt).not.toBeNull();
    expect(by.Unlicensed.image).toBeNull();
    expect(by["No time"]).toEqual({
      label: "No time",
      unlockAt: null,
      image: null,
    });
    // a locked teaser must not leak its picture anywhere in the payload
    expect(JSON.stringify(c)).not.toContain("locked.jpg");
    expect(JSON.stringify(c)).not.toContain("todo.jpg");
  });

  it("reads everything in one call and is JSON-safe", async () => {
    const content = await guest((db) => readHubContent(db));
    expect(JSON.parse(JSON.stringify(content))).toEqual(content);
  });
});

describe("the fan's profile", () => {
  it("is null before the first save, and a save without a nickname creates nothing", async () => {
    expect(await as(ALICE, (db) => readFanProfile(db, ALICE))).toBeNull();
    const r = await as(ALICE, (db) =>
      saveFanProfile(db, ALICE, { themeMode: "bias" }),
    );
    expect(r).toEqual({ ok: false, code: "nickname_required" });
    expect(await as(ALICE, (db) => readFanProfile(db, ALICE))).toBeNull();
    const none = await as(ALICE, (db) => saveFanProfile(db, ALICE, {}));
    expect(none).toEqual({ ok: false, code: "nickname_required" });
  });

  it("creates the profile with the join day on the Thai calendar", async () => {
    // 2026-03-01 18:00 UTC is already Mar 2 in Thailand
    const r = await as(ALICE, (db) =>
      saveFanProfile(
        db,
        ALICE,
        { nickname: "Mina", themeMode: "bias", biasMemberId: ID.memberA },
        new Date("2026-03-01T18:00:00Z"),
      ),
    );
    expect(r).toEqual({
      ok: true,
      profile: {
        nickname: "Mina",
        theme: { mode: "bias", biasId: ID.memberA, eraId: null },
        joinedAt: "2026-03-02",
      },
    });
  });

  it("changes only what was sent, and never moves the join day", async () => {
    const era = await as(ALICE, (db) =>
      saveFanProfile(db, ALICE, { themeMode: "era", eraAlbumId: ID.albumOld }),
    );
    expect(era).toMatchObject({
      ok: true,
      profile: {
        nickname: "Mina",
        theme: { mode: "era", biasId: ID.memberA, eraId: ID.albumOld },
        joinedAt: "2026-03-02",
      },
    });
    const renamed = await as(ALICE, (db) =>
      saveFanProfile(
        db,
        ALICE,
        { nickname: "Mina2" },
        new Date("2030-01-01T00:00:00Z"),
      ),
    );
    expect(renamed).toMatchObject({
      ok: true,
      profile: {
        nickname: "Mina2",
        theme: { mode: "era", biasId: ID.memberA, eraId: ID.albumOld },
        joinedAt: "2026-03-02",
      },
    });
  });

  it("clears a bias with null", async () => {
    const r = await as(ALICE, (db) =>
      saveFanProfile(db, ALICE, { biasMemberId: null }),
    );
    expect(r).toMatchObject({
      ok: true,
      profile: { theme: { biasId: null } },
    });
  });

  it("accepts only published members and releases", async () => {
    expect(
      await as(ALICE, (db) =>
        saveFanProfile(db, ALICE, { biasMemberId: ID.memberDraft }),
      ),
    ).toEqual({ ok: false, code: "unknown_member" });
    expect(
      await as(ALICE, (db) =>
        saveFanProfile(db, ALICE, { eraAlbumId: ID.albumDraft }),
      ),
    ).toEqual({ ok: false, code: "unknown_album" });
    expect(
      await as(ALICE, (db) =>
        saveFanProfile(db, ALICE, {
          biasMemberId: "99999999-9999-4999-8999-999999999999",
        }),
      ),
    ).toEqual({ ok: false, code: "unknown_member" });
  });

  it("keeps each fan's profile to themselves", async () => {
    expect(await as(BOB, (db) => readFanProfile(db, ALICE))).toBeNull();
    const bob = await as(BOB, (db) =>
      saveFanProfile(db, BOB, { nickname: "Bobby" }),
    );
    expect(bob).toMatchObject({ ok: true, profile: { nickname: "Bobby" } });
    expect((await as(ALICE, (db) => readFanProfile(db, ALICE)))?.nickname).toBe(
      "Mina2",
    );
    // a guest sees no profile rows at all
    expect(await guest((db) => readFanProfile(db, ALICE))).toBeNull();
  });
});
