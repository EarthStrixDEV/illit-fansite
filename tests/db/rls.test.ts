import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;

const RLS = /row-level security|permission denied/;

// Fixtures are inserted as the owner, which bypasses RLS.
beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(`
    insert into profiles (id, display_name, role, is_banned) values
      ('u-admin',  'Admin',  'admin',  false),
      ('u-editor', 'Editor', 'editor', false),
      ('u-fan',    'Fan',    'fan',    false),
      ('u-fan2',   'Fan Two','fan',    false),
      ('u-banned', 'Banned', 'fan',    true),
      ('u-promote','Promote','fan',    false),
      ('u-demote', 'Demote', 'editor', false);

    -- a: licensed and used by a published member. b: licensed, unused.
    -- c: used by a published member but its license is unknown, so it stays hidden.
    insert into media (id, path, url, mime_type, credit, license) values
      ('00000000-0000-0000-0000-00000000000a', 'a.jpg', 'https://blob/a.jpg', 'image/jpeg', 'Credit A', 'own'),
      ('00000000-0000-0000-0000-00000000000b', 'b.jpg', 'https://blob/b.jpg', 'image/jpeg', 'Credit B', 'own'),
      ('00000000-0000-0000-0000-00000000000c', 'c.jpg', 'https://blob/c.jpg', 'image/jpeg', 'Credit C', 'todo');

    insert into members (id, slug, stage_name, color_hex, status, avatar_id, cover_id) values
      ('10000000-0000-0000-0000-000000000001', 'pub-member',   'Pub',   '#FFFFFF', 'published', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000c'),
      ('10000000-0000-0000-0000-000000000002', 'draft-member', 'Draft', '#000000', 'draft',     null, null);
    -- A published member's facts must have a source; the draft member's may not.
    insert into member_facts (member_id, label, value, source_url) values
      ('10000000-0000-0000-0000-000000000001', 'Fact', 'public fact', 'https://example.com/source'),
      ('10000000-0000-0000-0000-000000000002', 'Fact', 'draft fact', null);

    insert into albums (id, slug, title, album_type, status) values
      ('20000000-0000-0000-0000-000000000001', 'pub-album',   'Pub Album',   'mini_album', 'published'),
      ('20000000-0000-0000-0000-000000000002', 'draft-album', 'Draft Album', 'mini_album', 'draft');
    insert into tracks (id, album_id, track_no, title) values
      ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 1, 'Pub Track'),
      ('30000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000002', 1, 'Draft Track');
    insert into track_members (track_id, member_id) values
      ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001'),
      ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001');

    insert into posts (id, slug, title, status, published_at) values
      ('40000000-0000-0000-0000-000000000001', 'live-post',     'Live',     'published', now() - interval '1 day'),
      ('40000000-0000-0000-0000-000000000002', 'future-post',   'Future',   'published', now() + interval '1 day'),
      ('40000000-0000-0000-0000-000000000003', 'draft-post',    'Draft',    'draft',     null);
    insert into tags (id, slug, name) values ('50000000-0000-0000-0000-000000000001', 'news', 'News');
    insert into post_tags (post_id, tag_id) values
      ('40000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001'),
      ('40000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001');

    insert into game_items (kind, payload, is_active) values ('quiz', '{"q":"active"}', true), ('quiz', '{"q":"off"}', false);
    insert into game_scores (user_id, score) values ('u-fan', 10), ('u-fan2', 20);

    insert into site_settings (key, value) values ('site_name', '"ILLIT"'), ('ai_prompt', '"secret prompt"');
    insert into ai_jobs (run_date, prompt, model) values (current_date, 'p', 'm');
  `);
});

afterAll(async () => {
  await db.close();
});

const slugs = (rows: { slug: string }[]) => rows.map((r) => r.slug).sort();

describe("guest", () => {
  it("sees only published members, albums and live posts", async () => {
    await as(db, null, async (tx) => {
      expect(
        slugs(
          (await tx.query<{ slug: string }>("select slug from members")).rows,
        ),
      ).toEqual(["pub-member"]);
      expect(
        slugs(
          (await tx.query<{ slug: string }>("select slug from albums")).rows,
        ),
      ).toEqual(["pub-album"]);
      expect(
        slugs(
          (await tx.query<{ slug: string }>("select slug from posts")).rows,
        ),
      ).toEqual(["live-post"]);
    });
  });

  it("sees child rows only when the parent is published", async () => {
    await as(db, null, async (tx) => {
      expect(
        (await tx.query<{ value: string }>("select value from member_facts"))
          .rows,
      ).toEqual([{ value: "public fact" }]);
      expect(
        (await tx.query<{ title: string }>("select title from tracks")).rows,
      ).toEqual([{ title: "Pub Track" }]);
      expect((await tx.query("select 1 from track_members")).rows).toHaveLength(
        1,
      );
      expect((await tx.query("select 1 from post_tags")).rows).toHaveLength(1);
      expect((await tx.query("select 1 from tags")).rows).toHaveLength(1);
    });
  });

  it("sees only licensed media used by published content", async () => {
    await as(db, null, async (tx) => {
      expect(
        (await tx.query<{ path: string }>("select path from media")).rows,
      ).toEqual([{ path: "a.jpg" }]);
    });
  });

  it("sees only active game items and all scores", async () => {
    await as(db, null, async (tx) => {
      expect((await tx.query("select 1 from game_items")).rows).toHaveLength(1);
      expect((await tx.query("select 1 from game_scores")).rows).toHaveLength(
        2,
      );
    });
  });

  it("reads public settings but not the AI prompt", async () => {
    await as(db, null, async (tx) => {
      expect(
        (await tx.query<{ key: string }>("select key from site_settings")).rows,
      ).toEqual([{ key: "site_name" }]);
    });
  });

  it("cannot read ai_jobs, activity_log or the profiles table", async () => {
    await as(db, null, async (tx) => {
      expect((await tx.query("select 1 from ai_jobs")).rows).toHaveLength(0);
      expect((await tx.query("select 1 from activity_log")).rows).toHaveLength(
        0,
      );
      expect((await tx.query("select 1 from profiles")).rows).toHaveLength(0);
    });
  });

  it("reads public profile fields for users who are not banned", async () => {
    await as(db, null, async (tx) => {
      const rows = (
        await tx.query<{ id: string }>("select id from public_profiles")
      ).rows;
      expect(rows.map((r) => r.id)).not.toContain("u-banned");
      expect(rows.map((r) => r.id)).toContain("u-fan");
    });
    await expect(
      as(db, null, (tx) => tx.query("select role from public_profiles")),
    ).rejects.toThrow(/role/);
  });
});

describe("fan", () => {
  it("cannot insert, update or delete content", async () => {
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query(
          "insert into members (slug, stage_name, color_hex) values ('x', 'X', '#fff')",
        ),
      ),
    ).rejects.toThrow(RLS);
    await as(db, "u-fan", async (tx) => {
      expect(
        (
          await tx.query(
            "update members set stage_name = 'hacked' returning id",
          )
        ).rows,
      ).toHaveLength(0);
      expect(
        (await tx.query("delete from members returning id")).rows,
      ).toHaveLength(0);
      expect(
        (await tx.query("update posts set title = 'hacked' returning id")).rows,
      ).toHaveLength(0);
    });
  });

  it("cannot change their own role or ban flag", async () => {
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query("update profiles set role = 'admin' where id = 'u-fan'"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query("update profiles set is_banned = false where id = 'u-fan'"),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query("select app.set_user_role('u-fan', 'admin')"),
      ),
    ).rejects.toThrow(/admin only/);
  });

  it("can update their own display name and no one else's", async () => {
    await as(db, "u-fan", async (tx) => {
      expect(
        (
          await tx.query(
            "update profiles set display_name = 'New' where id = 'u-fan' returning id",
          )
        ).rows,
      ).toHaveLength(1);
      expect(
        (
          await tx.query(
            "update profiles set display_name = 'New' where id = 'u-fan2' returning id",
          )
        ).rows,
      ).toHaveLength(0);
    });
  });

  it("sees only their own profile row", async () => {
    await as(db, "u-fan", async (tx) => {
      expect(
        (await tx.query<{ id: string }>("select id from profiles")).rows,
      ).toEqual([{ id: "u-fan" }]);
    });
  });

  it("can create their own profile as a fan but not someone else's", async () => {
    await as(db, "u-new", async (tx) => {
      await tx.query(
        "insert into profiles (id, display_name) values ('u-new', 'New')",
      );
      expect(
        (await tx.query<{ role: string }>("select role from profiles")).rows,
      ).toEqual([{ role: "fan" }]);
    });
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query("insert into profiles (id) values ('u-other')"),
      ),
    ).rejects.toThrow(RLS);
    await expect(
      as(db, "u-evil", (tx) =>
        tx.query("insert into profiles (id, role) values ('u-evil', 'admin')"),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot insert game scores or write settings", async () => {
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query(
          "insert into game_scores (user_id, score) values ('u-fan', 999)",
        ),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      as(db, "u-fan", (tx) =>
        tx.query("insert into site_settings (key, value) values ('x', '1')"),
      ),
    ).rejects.toThrow(RLS);
  });

  it("cannot delete scores", async () => {
    await as(db, "u-fan", async (tx) => {
      expect(
        (await tx.query("delete from game_scores returning id")).rows,
      ).toHaveLength(0);
    });
  });
});

describe("editor", () => {
  it("sees drafts and the full media and profile lists", async () => {
    await as(db, "u-editor", async (tx) => {
      expect(
        slugs(
          (await tx.query<{ slug: string }>("select slug from members")).rows,
        ),
      ).toEqual(["draft-member", "pub-member"]);
      expect((await tx.query("select 1 from media")).rows).toHaveLength(3);
      expect(
        (await tx.query("select 1 from profiles")).rows.length,
      ).toBeGreaterThanOrEqual(7);
      expect((await tx.query("select 1 from game_items")).rows).toHaveLength(2);
    });
  });

  it("can create, update and delete a member, and the row records who edited it", async () => {
    await as(db, "u-editor", async (tx) => {
      await tx.query(
        "insert into members (slug, stage_name, color_hex) values ('crud-member', 'Crud', '#123456')",
      );
      const updated = await tx.query<{ updated_by: string }>(
        "update members set stage_name = 'Crud2' where slug = 'crud-member' returning updated_by",
      );
      expect(updated.rows).toEqual([{ updated_by: "u-editor" }]);
      expect(
        (
          await tx.query(
            "delete from members where slug = 'crud-member' returning id",
          )
        ).rows,
      ).toHaveLength(1);
    });
  });

  it("can read the AI prompt, ai_jobs and activity_log but not write settings or ai_jobs", async () => {
    await as(db, "u-editor", async (tx) => {
      expect(
        (await tx.query("select 1 from site_settings where key = 'ai_prompt'"))
          .rows,
      ).toHaveLength(1);
      expect((await tx.query("select 1 from ai_jobs")).rows).toHaveLength(1);
      expect(
        (await tx.query("update site_settings set value = '1' returning key"))
          .rows,
      ).toHaveLength(0);
    });
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query("insert into site_settings (key, value) values ('x', '1')"),
      ),
    ).rejects.toThrow(RLS);
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query(
          "insert into ai_jobs (run_date, prompt, model) values ('2030-01-01', 'p', 'm')",
        ),
      ),
    ).rejects.toThrow(RLS);
  });

  it("cannot change roles or bans", async () => {
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query("select app.set_user_role('u-fan', 'editor')"),
      ),
    ).rejects.toThrow(/admin only/);
    await expect(
      as(db, "u-editor", (tx) =>
        tx.query("select app.set_user_banned('u-fan', true)"),
      ),
    ).rejects.toThrow(/admin only/);
  });

  it("can delete game scores", async () => {
    await db.exec(
      "insert into game_scores (user_id, score) values ('u-fan2', 1)",
    );
    await as(db, "u-editor", async (tx) => {
      expect(
        (await tx.query("delete from game_scores where score = 1 returning id"))
          .rows,
      ).toHaveLength(1);
    });
  });
});

describe("admin", () => {
  it("promotes a fan, who then gets editor powers", async () => {
    await expect(
      as(db, "u-promote", (tx) =>
        tx.query("insert into tags (slug, name) values ('t', 'T')"),
      ),
    ).rejects.toThrow(RLS);
    await as(db, "u-admin", (tx) =>
      tx.query("select app.set_user_role('u-promote', 'editor')"),
    );
    await as(db, "u-promote", async (tx) => {
      await tx.query("insert into tags (slug, name) values ('t', 'T')");
    });
  });

  it("demotes an editor, who then loses editor powers", async () => {
    await as(db, "u-demote", (tx) =>
      tx.query("insert into tags (slug, name) values ('d', 'D')"),
    );
    await as(db, "u-admin", (tx) =>
      tx.query("select app.set_user_role('u-demote', 'fan')"),
    );
    await expect(
      as(db, "u-demote", (tx) =>
        tx.query("insert into tags (slug, name) values ('d2', 'D')"),
      ),
    ).rejects.toThrow(RLS);
  });

  it("bans a user, which removes their editor powers", async () => {
    await db.exec(
      "insert into profiles (id, role) values ('u-ban-me', 'editor')",
    );
    await as(db, "u-ban-me", (tx) =>
      tx.query("insert into tags (slug, name) values ('b', 'B')"),
    );
    await as(db, "u-admin", (tx) =>
      tx.query("select app.set_user_banned('u-ban-me', true)"),
    );
    await expect(
      as(db, "u-ban-me", (tx) =>
        tx.query("insert into tags (slug, name) values ('b2', 'B')"),
      ),
    ).rejects.toThrow(RLS);
  });

  it("writes settings and ai_jobs", async () => {
    await as(db, "u-admin", async (tx) => {
      await tx.query(
        "insert into site_settings (key, value) values ('photo_layout', '\"mosaic\"')",
      );
      await tx.query(
        "update site_settings set value = '\"grid\"' where key = 'photo_layout'",
      );
      await tx.query(
        "insert into ai_jobs (run_date, prompt, model) values ('2031-01-01', 'p', 'm')",
      );
    });
  });
});

describe("activity log", () => {
  it("records inserts, updates and deletes with the actor, including tables keyed by `key`", async () => {
    await as(db, "u-admin", async (tx) => {
      await tx.query(
        "insert into site_settings (key, value) values ('log_probe', '1')",
      );
      await tx.query(
        "update site_settings set value = '2' where key = 'log_probe'",
      );
      await tx.query("delete from site_settings where key = 'log_probe'");
    });
    await as(db, "u-editor", async (tx) => {
      const rows = (
        await tx.query<{ action: string; entity_id: string; actor_id: string }>(
          "select action, entity_id, actor_id from activity_log where entity = 'site_settings' and entity_id = 'log_probe' order by id",
        )
      ).rows;
      expect(rows.map((r) => r.action)).toEqual(["insert", "update", "delete"]);
      expect(rows.every((r) => r.actor_id === "u-admin")).toBe(true);
    });
  });

  it("stores old and new values for updates", async () => {
    await as(db, "u-editor", async (tx) => {
      await tx.query(
        "insert into members (id, slug, stage_name, color_hex) values ('10000000-0000-0000-0000-0000000000ff', 'log-member', 'Before', '#fff')",
      );
      await tx.query(
        "update members set stage_name = 'After' where slug = 'log-member'",
      );
      const { rows } = await tx.query<{
        diff: { old: { stage_name: string }; new: { stage_name: string } };
      }>(
        "select diff from activity_log where entity = 'members' and action = 'update' and entity_id = '10000000-0000-0000-0000-0000000000ff'",
      );
      expect(rows[0].diff.old.stage_name).toBe("Before");
      expect(rows[0].diff.new.stage_name).toBe("After");
    });
  });
});
