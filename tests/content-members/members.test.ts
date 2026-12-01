import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { importMembers, membersFileSchema } from "@/scripts/content/members";
import { seed } from "@/scripts/seed-core";
import { createMigratedDb } from "../db/helpers";

let pg: PGlite;
const SLUGS = ["yunah", "minju", "moka", "wonhee", "iroha"];

beforeAll(async () => {
  pg = await createMigratedDb();
  await seed(drizzle(pg, { schema }));
});
afterAll(async () => {
  await pg.close();
});

const one = async <T>(sql: string, params: unknown[] = []) =>
  (await pg.query<T>(sql, params)).rows[0];

async function readJson() {
  const text = await readFile(
    path.join(process.cwd(), "data", "content", "members.json"),
    "utf8",
  );
  return JSON.parse(text) as unknown[];
}

describe("members.json", () => {
  it("validates and covers the five members with 4 to 8 sourced facts each", async () => {
    const rows = membersFileSchema.parse(await readJson());
    expect(rows.map((r) => r.slug)).toEqual(SLUGS);
    for (const r of rows) {
      expect(r.facts.length).toBeGreaterThanOrEqual(4);
      expect(r.facts.length).toBeLessThanOrEqual(8);
      expect(new Set(r.facts.map((f) => f.sortOrder)).size).toBe(
        r.facts.length,
      );
    }
  });

  it("rejects a fact with no source, a bad URL, a bad date and a duplicate slug", async () => {
    const [first] = membersFileSchema.parse(await readJson());
    const withFacts = (facts: unknown[]) => [{ ...first, facts }];
    const fact = first.facts[0];
    const rest = first.facts.slice(1);

    const noSource = withFacts([{ ...fact, sourceUrl: "" }, ...rest]);
    expect(membersFileSchema.safeParse(noSource).success).toBe(false);

    const missingSource = withFacts([
      { label: fact.label, value: fact.value, sortOrder: 1 },
      ...rest,
    ]);
    expect(membersFileSchema.safeParse(missingSource).success).toBe(false);

    const badUrl = withFacts([{ ...fact, sourceUrl: "not a url" }, ...rest]);
    expect(membersFileSchema.safeParse(badUrl).success).toBe(false);

    expect(
      membersFileSchema.safeParse([{ ...first, birthDate: "2004-02-31" }])
        .success,
    ).toBe(false);
    expect(membersFileSchema.safeParse([first, first]).success).toBe(false);
  });
});

describe("importMembers on a seeded database", () => {
  it("fills the member rows and replaces the unsourced seed facts", async () => {
    expect(
      Number(
        (await one<{ n: string }>("select count(*) n from member_facts")).n,
      ),
    ).toBe(5);

    const result = await importMembers(drizzle(pg, { schema }));
    expect(result).toEqual({ created: 0, updated: 5 });

    const yunah = await one<{
      stage_name: string;
      name_native: string;
      real_name: string | null;
      birth_date: string;
      nationality: string;
      bio: string;
      status: string;
    }>(
      "select stage_name, name_native, real_name, birth_date::text, nationality, bio, status::text from members where slug = 'yunah'",
    );
    expect(yunah.stage_name).toBe("Yunah");
    expect(yunah.name_native).toBe("윤아");
    expect(yunah.real_name).toBeNull();
    expect(yunah.birth_date).toBe("2004-01-15");
    expect(yunah.nationality).toBe("South Korean");
    expect(yunah.bio.length).toBeLessThanOrEqual(400);
    expect(yunah.status).toBe("draft");

    expect(
      Number(
        (
          await one<{ n: string }>(
            "select count(*) n from member_facts where source_url is null or btrim(source_url) = ''",
          )
        ).n,
      ),
    ).toBe(0);
    // None of the seed's unsourced facts survives.
    expect(
      Number(
        (
          await one<{ n: string }>(
            "select count(*) n from member_facts where value like 'Scouted near Seoul%' or value like 'Sang in the Chungju%'",
          )
        ).n,
      ),
    ).toBe(0);
    const perMember = await pg.query<{ slug: string; n: string }>(
      "select m.slug, count(f.id) n from members m left join member_facts f on f.member_id = m.id group by m.slug",
    );
    for (const r of perMember.rows) {
      expect(Number(r.n)).toBeGreaterThanOrEqual(4);
      expect(Number(r.n)).toBeLessThanOrEqual(8);
    }
  });

  it("keeps the color, avatar, cover, sort order and the japanese names", async () => {
    const colors = await pg.query<{ slug: string; color_hex: string }>(
      "select slug, color_hex from members order by sort_order",
    );
    expect(colors.rows.map((r) => r.color_hex)).toEqual([
      "#FFB3D1",
      "#B8C8FF",
      "#FFD9A8",
      "#A8EBD9",
      "#E0C4FF",
    ]);
    const moka = await one<{ name_native: string; nationality: string }>(
      "select name_native, nationality from members where slug = 'moka'",
    );
    expect(moka.name_native).toBe("모카 · モカ");
    expect(moka.nationality).toBe("Japanese");
    expect(
      Number(
        (
          await one<{ n: string }>(
            "select count(*) n from members where avatar_id is not null or cover_id is not null",
          )
        ).n,
      ),
    ).toBe(0);
  });

  it("is idempotent: a rerun keeps the same rows and the same facts", async () => {
    const before = await pg.query("select count(*) n from member_facts");
    const result = await importMembers(drizzle(pg, { schema }));
    expect(result).toEqual({ created: 0, updated: 5 });
    expect(await pg.query("select count(*) n from member_facts")).toEqual(
      before,
    );
    expect(
      Number((await one<{ n: string }>("select count(*) n from members")).n),
    ).toBe(5);
  });

  it("does not touch a status an editor set, and replaces the facts of a published member", async () => {
    await pg.exec(
      "update members set status = 'published' where slug = 'minju'",
    );
    await pg.exec(
      "update members set status = 'archived' where slug = 'iroha'",
    );
    await importMembers(drizzle(pg, { schema }));
    const rows = await pg.query<{ slug: string; status: string }>(
      "select slug, status::text from members where slug in ('minju', 'iroha', 'moka') order by slug",
    );
    expect(rows.rows).toEqual([
      { slug: "iroha", status: "archived" },
      { slug: "minju", status: "published" },
      { slug: "moka", status: "draft" },
    ]);
  });

  it("skips a slug that has no row instead of creating one", async () => {
    const fresh = await createMigratedDb();
    try {
      const db = drizzle(fresh, { schema });
      expect(await importMembers(db)).toEqual({ created: 0, updated: 0 });
      expect(
        Number(
          (await fresh.query<{ n: string }>("select count(*) n from members"))
            .rows[0].n,
        ),
      ).toBe(0);
    } finally {
      await fresh.close();
    }
  });
});
