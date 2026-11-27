import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, createMigratedDb } from "./helpers";

let db: PGlite;
beforeAll(async () => {
  db = await createMigratedDb();
  await db.exec(
    `insert into profiles (id, role) values ('a1', 'admin'), ('e1', 'editor'), ('f1', 'fan')`,
  );
});
afterAll(async () => {
  await db.close();
});

const LAST = /last admin/;
const setRole = (actor: string, target: string, role: string) =>
  as(db, actor, (tx) =>
    tx.query(`select app.set_user_role('${target}', '${role}')`),
  );
const setBan = (actor: string, target: string, banned: boolean) =>
  as(db, actor, (tx) =>
    tx.query(`select app.set_user_banned('${target}', ${banned})`),
  );
const roleOf = async (id: string) =>
  (
    await db.query<{ role: string }>(
      `select role from profiles where id = '${id}'`,
    )
  ).rows[0].role;

describe("the last admin", () => {
  it("cannot demote or ban themselves while they are the only admin", async () => {
    await expect(setRole("a1", "a1", "editor")).rejects.toThrow(LAST);
    await expect(setBan("a1", "a1", true)).rejects.toThrow(LAST);
    expect(await roleOf("a1")).toBe("admin");
  });

  it("can still promote others and change non-admins freely", async () => {
    await setRole("a1", "f1", "editor");
    await setRole("a1", "e1", "fan");
    await setBan("a1", "e1", true);
    await setBan("a1", "e1", false);
  });

  it("can be demoted once another admin exists, and then that one is protected", async () => {
    await setRole("a1", "e1", "admin");
    await setRole("e1", "a1", "editor"); // e1 is admin now and demotes a1
    expect(await roleOf("a1")).toBe("editor");
    await expect(setRole("e1", "e1", "fan")).rejects.toThrow(LAST);
  });

  it("does not count a banned admin as another admin", async () => {
    await setRole("e1", "a1", "admin");
    await setBan("e1", "a1", true); // a1 banned; e1 is the only active admin
    await expect(setRole("e1", "e1", "editor")).rejects.toThrow(LAST);
    await setBan("e1", "a1", false);
  });

  it("still refuses anyone who is not an admin", async () => {
    await expect(setRole("f1", "f1", "admin")).rejects.toThrow(/admin only/);
  });
});
