import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMigratedDb } from "./helpers";

let db: PGlite;

beforeAll(async () => {
  db = await createMigratedDb();
});
afterAll(async () => {
  await db.close();
});

const ID = (n: number) =>
  `10000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const SOURCE_RULE = /source URL/;

async function member(n: number, status: "draft" | "published" = "draft") {
  await db.exec(
    `insert into members (id, slug, stage_name, color_hex, status) values ('${ID(n)}', 'm${n}', 'M${n}', '#fff', '${status}')`,
  );
}

describe("fact sources", () => {
  it("lets a draft member keep facts without a source", async () => {
    await member(1);
    await db.exec(
      `insert into member_facts (member_id, label, value) values ('${ID(1)}', 'Height', '165 cm')`,
    );
    await db.exec(
      `insert into member_facts (member_id, label, value, source_url) values ('${ID(1)}', 'MBTI', 'INFP', '  ')`,
    );
  });

  it("refuses to publish a member while a fact has no source", async () => {
    await expect(
      db.exec(`update members set status = 'published' where id = '${ID(1)}'`),
    ).rejects.toThrow(SOURCE_RULE);
    const { rows } = await db.query<{ status: string }>(
      `select status from members where id = '${ID(1)}'`,
    );
    expect(rows[0].status).toBe("draft");
  });

  it("publishes once every fact has a source", async () => {
    await db.exec(
      `update member_facts set source_url = 'https://beliftlab.com/artist/profile/Illit' where member_id = '${ID(1)}'`,
    );
    await db.exec(
      `update members set status = 'published' where id = '${ID(1)}'`,
    );
  });

  it("refuses a fact without a source on a published member", async () => {
    await expect(
      db.exec(
        `insert into member_facts (member_id, label, value) values ('${ID(1)}', 'Blood type', 'A')`,
      ),
    ).rejects.toThrow(SOURCE_RULE);
    await expect(
      db.exec(
        `update member_facts set source_url = null where member_id = '${ID(1)}'`,
      ),
    ).rejects.toThrow(SOURCE_RULE);
  });

  it("allows a sourced fact on a published member", async () => {
    await db.exec(
      `insert into member_facts (member_id, label, value, source_url) values ('${ID(1)}', 'Blood type', 'A', 'https://example.com/profile')`,
    );
  });

  it("publishes a member that has no facts at all", async () => {
    await member(2);
    await db.exec(
      `update members set status = 'published' where id = '${ID(2)}'`,
    );
  });

  it("does not block archiving or other edits of a published member", async () => {
    await db.exec(`update members set bio = 'edited' where id = '${ID(1)}'`);
    await db.exec(
      `update members set status = 'archived' where id = '${ID(1)}'`,
    );
  });
});
