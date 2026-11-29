import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;
const RLS = /row-level security|permission denied/;

const ID = {
  album: "20000000-0000-4000-8000-000000000001",
  member: "10000000-0000-4000-8000-000000000001",
  cdPub: "c0000000-0000-4000-8000-000000000001",
  cdDraft: "c0000000-0000-4000-8000-000000000002",
  room: "d0000000-0000-4000-8000-000000000001",
  closedRoom: "d0000000-0000-4000-8000-000000000002",
  cardA: "e0000000-0000-4000-8000-00000000000a",
  cardB: "e0000000-0000-4000-8000-00000000000b",
  cardDraft: "e0000000-0000-4000-8000-00000000000c",
};

beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`
    insert into profiles (id, display_name, role, is_banned) values
      ('f-editor', 'Editor', 'editor', false),
      ('f-a', 'Fan A', 'fan', false),
      ('f-b', 'Fan B', 'fan', false),
      ('f-banned', 'Banned', 'fan', true);
    insert into members (id, slug, stage_name, color_hex) values ('${ID.member}', 'm1', 'M1', '#FFFFFF');
    insert into albums (id, slug, title, album_type) values ('${ID.album}', 'al', 'Album', 'mini_album');
    insert into countdowns (id, title, kind, target_at, status) values
      ('${ID.cdPub}', 'Open', 'comeback', now() + interval '1 day', 'published'),
      ('${ID.cdDraft}', 'Hidden', 'comeback', now() + interval '1 day', 'draft');
    insert into live_rooms (id, countdown_id, opens_at, closes_at, slow_mode_sec) values
      ('${ID.room}', '${ID.cdPub}', now() - interval '1 hour', now() + interval '1 hour', 30);
    insert into photocards (id, album_id, member_id, version, status) values
      ('${ID.cardA}', '${ID.album}', '${ID.member}', 'A', 'published'),
      ('${ID.cardB}', '${ID.album}', '${ID.member}', 'B', 'published'),
      ('${ID.cardDraft}', '${ID.album}', '${ID.member}', 'C', 'draft');
    insert into room_items (slug, name, unlock_rule, status) values
      ('rug', 'Rug', '{"kind":"login","count":1}', 'published'),
      ('lamp', 'Lamp', '{"kind":"login","count":3}', 'published');
  `);
});
afterAll(async () => {
  await db.close();
});

const q = (user: string | null, sql: string, params: unknown[] = []) =>
  as(db, user, (tx) => tx.query(sql, params));

describe("published fan content", () => {
  it("guests see published countdowns and cards only; editors see all and can write", async () => {
    expect((await q(null, "select id from countdowns")).rows).toEqual([
      { id: ID.cdPub },
    ]);
    expect((await q(null, "select 1 from photocards")).rows).toHaveLength(2);
    expect((await q("f-editor", "select 1 from photocards")).rows).toHaveLength(
      3,
    );
    await expect(
      q("f-a", "update countdowns set title = 'x' returning id"),
    ).resolves.toMatchObject({ rows: [] });
    await expect(
      q(
        "f-a",
        "insert into countdowns (title, kind, target_at) values ('x','comeback',now())",
      ),
    ).rejects.toThrow(RLS);
    await expect(
      q(
        "f-editor",
        "update countdowns set title = 'Edited' where id = $1 returning id",
        [ID.cdDraft],
      ),
    ).resolves.toMatchObject({ rows: [{ id: ID.cdDraft }] });
  });
});

describe("own data", () => {
  it("a fan sees and changes only their own cards and profile", async () => {
    await q(
      "f-a",
      "insert into fan_cards (user_id, photocard_id, state) values ('f-a', $1, 'have')",
      [ID.cardA],
    );
    expect((await q("f-b", "select 1 from fan_cards")).rows).toHaveLength(0);
    await expect(
      q(
        "f-b",
        "insert into fan_cards (user_id, photocard_id, state) values ('f-a', $1, 'want')",
        [ID.cardB],
      ),
    ).rejects.toThrow(RLS);
  });
});

describe("capsule", () => {
  it("is sealed until open_at, cannot be edited, and must open in the future", async () => {
    await q(
      "f-a",
      "insert into capsule_letters (id, user_id, to_kind, body, open_at) values (gen_random_uuid(), 'f-a', 'self', 'hello', now() + interval '1 day')",
    );
    expect((await q("f-a", "select 1 from capsule_letters")).rows).toHaveLength(
      0,
    );
    const mine = await q("f-a", "select * from app.my_capsules()");
    expect(mine.rows).toHaveLength(1);
    expect(JSON.stringify(mine.rows)).not.toContain("hello");
    await expect(
      q("f-a", "update capsule_letters set body = 'x'"),
    ).rejects.toThrow(RLS);
    await expect(
      q(
        "f-a",
        "insert into capsule_letters (user_id, to_kind, body, open_at) values ('f-a', 'self', 'old', now() - interval '1 day')",
      ),
    ).rejects.toThrow(RLS);
    await expect(
      q(
        "f-b",
        "insert into capsule_letters (user_id, to_kind, body, open_at) values ('f-a', 'self', 'x', now() + interval '1 day')",
      ),
    ).rejects.toThrow(RLS);
  });

  it("counts only opted-in letters to the group, as one number", async () => {
    await q(
      "f-a",
      "insert into capsule_letters (user_id, to_kind, body, open_at, fanbook_opt_in) values ('f-a', 'group', 'hi all', now() + interval '1 day', true)",
    );
    const r = await q("f-b", "select app.fandom_capsule_count() as n");
    expect(r.rows).toEqual([{ n: 1 }]);
  });
});

describe("live room", () => {
  it("guests hold a presence row but cannot read chat; fans chat under slow mode; a closed room refuses", async () => {
    await q(
      null,
      "insert into live_presence (room_id, anon_id) values ($1, 'anon-1')",
      [ID.room],
    );
    await q(
      "f-a",
      "insert into live_presence (room_id, user_id) values ($1, 'f-a')",
      [ID.room],
    );
    expect(
      (await q("f-a", "select app.online_count($1) as n", [ID.room])).rows,
    ).toEqual([{ n: 2 }]);

    await q(
      "f-a",
      "insert into live_messages (room_id, user_id, body) values ($1, 'f-a', 'first')",
      [ID.room],
    );
    await expect(
      q(
        "f-a",
        "insert into live_messages (room_id, user_id, body) values ($1, 'f-a', 'second')",
        [ID.room],
      ),
    ).rejects.toThrow(/slow mode/);
    expect((await q(null, "select 1 from live_messages")).rows).toHaveLength(0);
    expect((await q("f-b", "select 1 from live_messages")).rows).toHaveLength(
      1,
    );
    await expect(
      q(
        "f-banned",
        "insert into live_messages (room_id, user_id, body) values ($1, 'f-banned', 'hi')",
        [ID.room],
      ),
    ).rejects.toThrow(RLS);
  });

  it("cheers need a signed-in, allowed fan and an open room", async () => {
    expect(
      (await q("f-a", "select app.cheer($1) as n", [ID.room])).rows,
    ).toEqual([{ n: 1 }]);
    await expect(q(null, "select app.cheer($1)", [ID.room])).rejects.toThrow(
      /sign in/,
    );
    await expect(
      q("f-banned", "select app.cheer($1)", [ID.room]),
    ).rejects.toThrow(/not allowed/);
    await db.exec(`
      insert into countdowns (id, title, kind, target_at, status) values ('c0000000-0000-4000-8000-000000000009', 'Old', 'comeback', now(), 'published');
      insert into live_rooms (id, countdown_id, opens_at, closes_at) values ('${ID.closedRoom}', 'c0000000-0000-4000-8000-000000000009', now() - interval '2 hour', now() - interval '1 hour');`);
    await expect(
      q("f-a", "select app.cheer($1)", [ID.closedRoom]),
    ).rejects.toThrow(/not open/);
  });
});

describe("activity and room items", () => {
  it("logs only through the function, once a day for a login, and unlocks items by rule", async () => {
    await expect(
      q(
        "f-a",
        "insert into fan_activity (user_id, kind) values ('f-a', 'login')",
      ),
    ).rejects.toThrow(RLS);
    await q("f-a", "select app.log_fan_activity('login')");
    await q("f-a", "select app.log_fan_activity('login')");
    expect((await q("f-a", "select 1 from fan_activity")).rows).toHaveLength(1);
    const owned = await q(
      "f-a",
      "select i.slug from fan_room_items f join room_items i on i.id = f.item_id",
    );
    expect(owned.rows).toEqual([{ slug: "rug" }]);
    expect((await q("f-b", "select 1 from fan_room_items")).rows).toHaveLength(
      0,
    );
    await expect(
      q(null, "select app.log_fan_activity('login')"),
    ).rejects.toThrow(/sign in/);
    await expect(
      q("f-banned", "select app.log_fan_activity('login')"),
    ).rejects.toThrow(/not allowed/);
  });

  it("caps stream minutes per day", async () => {
    await q("f-b", "select app.log_fan_activity('stream_log', null, 600)");
    await expect(
      q("f-b", "select app.log_fan_activity('stream_log', null, 1)"),
    ).rejects.toThrow(/capped/);
  });
});

describe("logFanActivity helper", () => {
  it("writes through the SQL function inside a user's transaction", async () => {
    const { drizzle } = await import("drizzle-orm/pglite");
    const { logFanActivity } = await import("@/lib/fan/activity");
    await as(db, "f-b", async (tx) => {
      await logFanActivity(drizzle(tx as never), "card", ID.cardA);
      await logFanActivity(drizzle(tx as never), "card", ID.cardA);
    });
    const rows = await q(
      "f-b",
      "select count(*)::int as n from fan_activity where kind = 'card'",
    );
    expect(rows.rows).toEqual([{ n: 1 }]);
  });
});

describe("trades", () => {
  it("matches two fans who each have what the other wants, and guards the lifecycle", async () => {
    await q(
      "f-a",
      "update fan_cards set state = 'have' where photocard_id = $1",
      [ID.cardA],
    );
    await q(
      "f-a",
      "insert into fan_cards (user_id, photocard_id, state) values ('f-a', $1, 'want')",
      [ID.cardB],
    );
    await q(
      "f-b",
      "insert into fan_cards (user_id, photocard_id, state) values ('f-b', $1, 'have'), ('f-b', $2, 'want')",
      [ID.cardB, ID.cardA],
    );

    const m = await q("f-a", "select * from app.my_trade_matches()");
    expect(m.rows).toHaveLength(1);
    expect(m.rows[0]).toMatchObject({
      partner_id: "f-b",
      partner_name: "Fan B",
      give_card_id: ID.cardA,
      get_card_id: ID.cardB,
    });
    expect(
      (
        await q("f-a", "select app.can_trade('f-b', $1, $2) as ok", [
          ID.cardA,
          ID.cardB,
        ])
      ).rows,
    ).toEqual([{ ok: true }]);
    expect(
      (
        await q("f-a", "select app.can_trade('f-b', $1, $2) as ok", [
          ID.cardB,
          ID.cardA,
        ])
      ).rows,
    ).toEqual([{ ok: false }]);
    // The matching core is owner-only.
    await expect(q("f-a", "select * from app.trade_pairs()")).rejects.toThrow(
      RLS,
    );

    const id = "70000000-0000-4000-8000-000000000001";
    await q(
      "f-a",
      "insert into trade_requests (id, from_user, to_user, give_card_id, get_card_id) values ($1, 'f-a', 'f-b', $2, $3)",
      [id, ID.cardA, ID.cardB],
    );
    await expect(
      q("f-a", "update trade_requests set state = 'accepted' where id = $1", [
        id,
      ]),
    ).rejects.toThrow(/only the recipient/);
    await q(
      "f-b",
      "update trade_requests set state = 'accepted' where id = $1",
      [id],
    );
    await expect(
      q("f-b", "update trade_requests set state = 'shipped' where id = $1", [
        id,
      ]),
    ).rejects.toThrow(/tracking_no/);
    await q(
      "f-b",
      "update trade_requests set state = 'shipped', tracking_no = 'TH123' where id = $1",
      [id],
    );
    await expect(
      q("f-b", "update trade_requests set state = 'done' where id = $1", [id]),
    ).rejects.toThrow(/receiver confirms/);
    await q("f-a", "update trade_requests set state = 'done' where id = $1", [
      id,
    ]);
    await expect(
      q("f-b", "update trade_requests set rating_from = 5 where id = $1", [id]),
    ).rejects.toThrow(/rating_from/);
    await q("f-a", "update trade_requests set rating_from = 5 where id = $1", [
      id,
    ]);
    expect(
      (await q("f-banned", "select 1 from trade_requests")).rows,
    ).toHaveLength(0);
  });
});

describe("notice photos", () => {
  it("a fan can store and read their own notice upload, and nobody else can", async () => {
    await q(
      "f-a",
      "insert into media (path, url, mime_type, credit, uploaded_by) values ('notices/a.png', 'https://blob/a.png', 'image/png', 'fan upload', 'f-a')",
    );
    expect((await q("f-a", "select 1 from media")).rows).toHaveLength(1);
    expect((await q("f-b", "select 1 from media")).rows).toHaveLength(0);
    await expect(
      q(
        "f-b",
        "insert into media (path, url, mime_type, credit, uploaded_by) values ('media/x.png', 'https://blob/x.png', 'image/png', 'c', 'f-b')",
      ),
    ).rejects.toThrow(RLS);
  });
});

describe("media visibility", () => {
  it("a photocard image goes public only with its published card", async () => {
    await db.exec(`
      insert into media (id, path, url, mime_type, credit, license) values
        ('00000000-0000-4000-8000-0000000000a1', 'media/pc.png', 'https://blob/pc.png', 'image/png', 'c', 'own');
      update photocards set image_id = '00000000-0000-4000-8000-0000000000a1' where id = '${ID.cardDraft}';`);
    expect(
      (
        await q(
          null,
          "select 1 from media where id = '00000000-0000-4000-8000-0000000000a1'",
        )
      ).rows,
    ).toHaveLength(0);
    await db.exec(
      `update photocards set status = 'published' where id = '${ID.cardDraft}'`,
    );
    expect(
      (
        await q(
          null,
          "select 1 from media where id = '00000000-0000-4000-8000-0000000000a1'",
        )
      ).rows,
    ).toHaveLength(1);
  });
});
