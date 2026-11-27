import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  listUsers,
  setBanned,
  setRole,
  type UsersDb,
} from "@/lib/users/admin-queries";
import { createMigratedDb } from "../db/helpers";
import { ADMIN, ADMIN2, EDITOR, FAN, seedUsers, withUserOn } from "./helpers";

const LAST_ADMIN = "The last admin cannot be demoted or banned";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("delete from activity_log; delete from profiles");
  await seedUsers(pg);
});

const as = <T>(user: string, fn: (db: UsersDb) => Promise<T>) =>
  withUserOn<T, UsersDb>(pg, user, fn);

const roleOf = async (id: string) =>
  (
    await pg.query<{ role: string }>(
      "select role from profiles where id = $1",
      [id],
    )
  ).rows[0].role;

describe("listUsers", () => {
  it("lists newest first", async () => {
    const { items, truncated } = await as(ADMIN, (db) => listUsers(db));
    expect(items.map((u) => u.id)).toEqual([ADMIN2, FAN, EDITOR, ADMIN]);
    expect(truncated).toBe(false);
    expect(items[1]).toMatchObject({
      displayName: "Fran Fan",
      role: "fan",
      isBanned: false,
    });
  });

  it("finds users by part of the name or of the id, ignoring case", async () => {
    const byName = await as(ADMIN, (db) => listUsers(db, { q: "ed" }));
    expect(byName.items.map((u) => u.id)).toEqual([EDITOR]);
    const byId = await as(ADMIN, (db) => listUsers(db, { q: "U-ADMIN" }));
    expect(byId.items.map((u) => u.id)).toEqual([ADMIN2, ADMIN]);
  });

  it("treats % and _ in the search as plain text", async () => {
    expect((await as(ADMIN, (db) => listUsers(db, { q: "%" }))).items).toEqual(
      [],
    );
    expect((await as(ADMIN, (db) => listUsers(db, { q: "u_" }))).items).toEqual(
      [],
    );
  });

  it("caps the list and says when more users match", async () => {
    const page = await as(ADMIN, (db) => listUsers(db, { limit: 3 }));
    expect(page.items).toHaveLength(3);
    expect(page.truncated).toBe(true);
    const all = await as(ADMIN, (db) => listUsers(db, { limit: 4 }));
    expect(all.truncated).toBe(false);
  });
});

describe("setRole", () => {
  it("changes a role and returns the updated user", async () => {
    const result = await as(ADMIN, (db) => setRole(db, FAN, "editor"));
    expect(result).toMatchObject({
      status: "ok",
      user: { id: FAN, role: "editor" },
    });
    expect(await roleOf(FAN)).toBe("editor");
  });

  it("answers not_found for an unknown user", async () => {
    expect(await as(ADMIN, (db) => setRole(db, "nobody", "fan"))).toEqual({
      status: "not_found",
    });
  });

  it("lets an admin demote themselves while another active admin exists", async () => {
    const result = await as(ADMIN, (db) => setRole(db, ADMIN, "editor"));
    expect(result).toMatchObject({ status: "ok", user: { role: "editor" } });
  });

  it("answers a conflict with the database message for the last active admin, and changes nothing", async () => {
    await pg.exec(`update profiles set role = 'editor' where id = '${ADMIN2}'`);
    const result = await as(ADMIN, (db) => setRole(db, ADMIN, "fan"));
    expect(result).toEqual({ status: "conflict", message: LAST_ADMIN });
    expect(await roleOf(ADMIN)).toBe("admin");
  });

  it("does not count a banned admin as another admin", async () => {
    await pg.exec(
      `update profiles set is_banned = true where id = '${ADMIN2}'`,
    );
    const result = await as(ADMIN, (db) => setRole(db, ADMIN, "editor"));
    expect(result.status).toBe("conflict");
  });

  it("is refused for an editor and a fan, and changes nothing", async () => {
    expect(await as(EDITOR, (db) => setRole(db, FAN, "admin"))).toEqual({
      status: "forbidden",
    });
    expect(await as(FAN, (db) => setRole(db, FAN, "admin"))).toEqual({
      status: "forbidden",
    });
    // A fan sees only their own row, so another user does not exist for them.
    expect(await as(FAN, (db) => setRole(db, EDITOR, "fan"))).toEqual({
      status: "not_found",
    });
    expect(await roleOf(FAN)).toBe("fan");
    expect(await roleOf(EDITOR)).toBe("editor");
  });
});

describe("setBanned", () => {
  it("bans and unbans a user", async () => {
    const banned = await as(ADMIN, (db) => setBanned(db, FAN, true));
    expect(banned).toMatchObject({
      status: "ok",
      user: { id: FAN, isBanned: true },
    });
    const unbanned = await as(ADMIN, (db) => setBanned(db, FAN, false));
    expect(unbanned).toMatchObject({ status: "ok", user: { isBanned: false } });
  });

  it("answers not_found for an unknown user", async () => {
    expect(await as(ADMIN, (db) => setBanned(db, "nobody", true))).toEqual({
      status: "not_found",
    });
  });

  it("answers a conflict for the last active admin", async () => {
    await pg.exec(`update profiles set role = 'fan' where id = '${ADMIN2}'`);
    const result = await as(ADMIN, (db) => setBanned(db, ADMIN, true));
    expect(result).toEqual({ status: "conflict", message: LAST_ADMIN });
  });

  it("is refused for an editor", async () => {
    expect(await as(EDITOR, (db) => setBanned(db, FAN, true))).toEqual({
      status: "forbidden",
    });
  });
});
