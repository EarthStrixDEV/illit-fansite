import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { writeFailure } from "@/lib/members/admin-errors";
import {
  createMember,
  deleteMember,
  getMember,
  listMembers,
  reorderMembers,
  updateMember,
  type MembersDb,
} from "@/lib/members/admin-queries";
import {
  createMemberSchema,
  type CreateMember,
} from "@/lib/members/admin-schema";
import { createMigratedDb } from "../db/helpers";
import { AVATAR, COVER, EDITOR, seedBasics, withUserOn } from "./helpers";

let pg: PGlite;
const run = <T>(fn: (db: MembersDb) => Promise<T>) =>
  withUserOn(pg, EDITOR, fn);

beforeAll(async () => {
  pg = await createMigratedDb();
  await seedBasics(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate members cascade");
});

const SRC = "https://beliftlab.com/artist/profile/Illit";
const MISSING = "00000000-0000-4000-8000-000000000000";

function input(over: Partial<CreateMember> & { slug: string }): CreateMember {
  return createMemberSchema.parse({
    stageName: over.slug[0].toUpperCase() + over.slug.slice(1),
    colorHex: "#FFB3D1",
    ...over,
  });
}
const fact = (
  label: string,
  value: string,
  sourceUrl: string | null = null,
) => ({
  label,
  value,
  sourceUrl,
});
const sqlRows = async <T>(q: string) => (await pg.query<T>(q)).rows;

/** The friendly failure the editor would be shown (or the raw error when it is not a known rule). */
async function failureOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return writeFailure(e) ?? e;
  }
  return null;
}

describe("createMember and listMembers", () => {
  it("saves the member with its facts in order and reads them back", async () => {
    const created = await run((db) =>
      createMember(
        db,
        input({
          slug: "yunah",
          nameNative: "윤아",
          position: ["Vocal", "Dancer"],
          birthDate: "2004-01-15",
          avatarId: AVATAR,
          facts: [
            fact("Height", "165 cm", SRC),
            fact("MBTI", "INFP", SRC),
            fact("Hobby", "Piano"),
          ],
        }),
      ),
    );
    expect(created.slug).toBe("yunah");
    expect(created.position).toEqual(["Vocal", "Dancer"]);
    expect(created.avatarUrl).toBe("https://blob.test/media/a.webp");
    expect(created.coverUrl).toBeNull();
    expect(created.status).toBe("draft");
    expect(created.facts.map((f) => f.label)).toEqual([
      "Height",
      "MBTI",
      "Hobby",
    ]);

    const [listed] = await run((db) => listMembers(db));
    expect(listed.facts.map((f) => f.value)).toEqual([
      "165 cm",
      "INFP",
      "Piano",
    ]);
  });

  it("puts new members at the end and lists in that order", async () => {
    for (const slug of ["a", "b", "c"])
      await run((db) => createMember(db, input({ slug })));
    const list = await run((db) => listMembers(db));
    expect(list.map((m) => m.slug)).toEqual(["a", "b", "c"]);
    expect(list.map((m) => m.sortOrder)).toEqual([0, 1, 2]);
  });

  it("refuses a duplicate slug and says so in plain words", async () => {
    await run((db) => createMember(db, input({ slug: "minju" })));
    const failure = await failureOf(
      run((db) => createMember(db, input({ slug: "minju" }))),
    );
    expect(failure).toEqual({
      status: 409,
      error: "That slug is already used by another member.",
    });
    expect(await sqlRows("select 1 from members")).toHaveLength(1);
  });

  it("reports a picked image that does not exist", async () => {
    const failure = await failureOf(
      run((db) => createMember(db, input({ slug: "x", avatarId: MISSING }))),
    );
    expect(failure).toMatchObject({ status: 400 });
  });
});

describe("updateMember", () => {
  it("changes fields and replaces facts, keeping the order given", async () => {
    const m = await run((db) =>
      createMember(db, input({ slug: "moka", facts: [fact("Height", "160")] })),
    );
    const result = await run((db) =>
      updateMember(db, m.id, {
        stageName: "Moka!",
        bio: "Hello",
        coverId: COVER,
        facts: [
          fact("MBTI", "ENFP"),
          fact("Height", "161"),
          fact("Hobby", "Dance"),
        ],
      }),
    );
    if (result.status !== "ok") throw new Error("expected ok");
    expect(result.previousSlug).toBe("moka");
    expect(result.member.stageName).toBe("Moka!");
    expect(result.member.coverUrl).toBe("https://blob.test/media/b.webp");
    expect(result.member.facts.map((f) => f.label)).toEqual([
      "MBTI",
      "Height",
      "Hobby",
    ]);
    expect(await sqlRows("select 1 from member_facts")).toHaveLength(3);
  });

  it("keeps facts when the patch has none, and clears them when it sends an empty list", async () => {
    const m = await run((db) =>
      createMember(
        db,
        input({ slug: "iroha", facts: [fact("Height", "157")] }),
      ),
    );
    await run((db) => updateMember(db, m.id, { bio: "Bio" }));
    expect((await run((db) => getMember(db, m.id)))!.facts).toHaveLength(1);
    await run((db) => updateMember(db, m.id, { facts: [] }));
    expect((await run((db) => getMember(db, m.id)))!.facts).toHaveLength(0);
  });

  it("is atomic: a refused publish leaves the member fields and the facts as they were", async () => {
    const m = await run((db) =>
      createMember(
        db,
        input({ slug: "wonhee", facts: [fact("Height", "170", SRC)] }),
      ),
    );
    const failure = await failureOf(
      run((db) =>
        updateMember(db, m.id, {
          stageName: "Changed",
          status: "published",
          facts: [fact("Height", "171", SRC), fact("MBTI", "INFJ")],
        }),
      ),
    );
    expect(failure).toMatchObject({ status: 409 });
    const after = (await run((db) => getMember(db, m.id)))!;
    expect(after.stageName).toBe("Wonhee");
    expect(after.status).toBe("draft");
    expect(after.facts.map((f) => f.value)).toEqual(["170"]);
  });

  it("blocks publishing while a fact has no source, and allows it once every fact has one", async () => {
    const m = await run((db) =>
      createMember(
        db,
        input({ slug: "yunah", facts: [fact("Height", "165")] }),
      ),
    );
    const blocked = await failureOf(
      run((db) => updateMember(db, m.id, { status: "published" })),
    );
    expect(blocked).toEqual({
      status: 409,
      error:
        "Every fact needs a source URL before this member can be published.",
    });
    expect((await run((db) => getMember(db, m.id)))!.status).toBe("draft");

    // The sources and the publish arrive together in one save.
    const ok = await run((db) =>
      updateMember(db, m.id, {
        status: "published",
        facts: [fact("Height", "165", SRC)],
      }),
    );
    expect(ok.status === "ok" && ok.member.status).toBe("published");
  });

  it("refuses to save an unsourced fact on a published member", async () => {
    const m = await run((db) =>
      createMember(
        db,
        input({
          slug: "minju",
          status: "published",
          facts: [fact("Height", "164", SRC)],
        }),
      ),
    );
    const failure = await failureOf(
      run((db) =>
        updateMember(db, m.id, {
          facts: [fact("Height", "164", SRC), fact("MBTI", "ISTP")],
        }),
      ),
    );
    expect(failure).toMatchObject({ status: 409 });
    expect((await run((db) => getMember(db, m.id)))!.facts).toHaveLength(1);
  });

  it("archives a published member and drops a fact's source in the same save", async () => {
    const m = await run((db) =>
      createMember(
        db,
        input({
          slug: "iroha",
          status: "published",
          facts: [fact("Height", "157", SRC)],
        }),
      ),
    );
    const result = await run((db) =>
      updateMember(db, m.id, {
        status: "archived",
        facts: [fact("Height", "157")],
      }),
    );
    expect(result.status === "ok" && result.member.status).toBe("archived");
  });

  it("reports the previous slug when the slug changes, and refuses a taken slug", async () => {
    const a = await run((db) => createMember(db, input({ slug: "a" })));
    await run((db) => createMember(db, input({ slug: "b" })));
    const renamed = await run((db) => updateMember(db, a.id, { slug: "a2" }));
    expect(renamed.status === "ok" && renamed.previousSlug).toBe("a");
    expect(renamed.status === "ok" && renamed.member.slug).toBe("a2");
    expect(
      await failureOf(run((db) => updateMember(db, a.id, { slug: "b" }))),
    ).toMatchObject({ status: 409 });
  });

  it("is not_found for an unknown id", async () => {
    const r = await run((db) => updateMember(db, MISSING, { bio: "x" }));
    expect(r.status).toBe("not_found");
  });

  it("records who changed it and logs the change", async () => {
    const m = await run((db) => createMember(db, input({ slug: "yunah" })));
    await run((db) => updateMember(db, m.id, { bio: "New bio" }));
    const [row] = await sqlRows<{ updated_by: string }>(
      `select updated_by from members where id = '${m.id}'`,
    );
    expect(row.updated_by).toBe(EDITOR);
    expect(
      await sqlRows(
        `select 1 from activity_log where entity = 'members' and entity_id = '${m.id}' and action = 'update'`,
      ),
    ).toHaveLength(1);
  });
});

describe("reorderMembers", () => {
  async function three() {
    const ids: string[] = [];
    for (const slug of ["a", "b", "c"])
      ids.push((await run((db) => createMember(db, input({ slug })))).id);
    return ids;
  }

  it("sets the order of the whole list", async () => {
    const [a, b, c] = await three();
    expect(await run((db) => reorderMembers(db, [c, a, b]))).toEqual({
      status: "ok",
    });
    const list = await run((db) => listMembers(db));
    expect(list.map((m) => m.slug)).toEqual(["c", "a", "b"]);
    expect(list.map((m) => m.sortOrder)).toEqual([0, 1, 2]);
  });

  it("refuses a list that misses a member or has an unknown id, and changes nothing", async () => {
    const [a, b, c] = await three();
    expect(await run((db) => reorderMembers(db, [c, a]))).toEqual({
      status: "mismatch",
    });
    expect(await run((db) => reorderMembers(db, [c, a, MISSING]))).toEqual({
      status: "mismatch",
    });
    expect((await run((db) => listMembers(db))).map((m) => m.id)).toEqual([
      a,
      b,
      c,
    ]);
  });
});

describe("deleteMember", () => {
  it("deletes a draft member together with its facts", async () => {
    const m = await run((db) =>
      createMember(db, input({ slug: "d", facts: [fact("Height", "1")] })),
    );
    expect(await run((db) => deleteMember(db, m.id))).toEqual({
      status: "deleted",
      slug: "d",
    });
    expect(await sqlRows("select 1 from members")).toHaveLength(0);
    expect(await sqlRows("select 1 from member_facts")).toHaveLength(0);
  });

  it("deletes an archived member", async () => {
    const m = await run((db) =>
      createMember(db, input({ slug: "z", status: "archived" })),
    );
    expect((await run((db) => deleteMember(db, m.id))).status).toBe("deleted");
  });

  it("refuses to delete a published member until it is archived", async () => {
    const m = await run((db) =>
      createMember(db, input({ slug: "p", status: "published" })),
    );
    expect(await run((db) => deleteMember(db, m.id))).toEqual({
      status: "published",
    });
    expect(await sqlRows("select 1 from members")).toHaveLength(1);
    await run((db) => updateMember(db, m.id, { status: "archived" }));
    expect((await run((db) => deleteMember(db, m.id))).status).toBe("deleted");
  });

  it("says not_found for an unknown id, and explains a member that a post still uses", async () => {
    expect((await run((db) => deleteMember(db, MISSING))).status).toBe(
      "not_found",
    );
    const m = await run((db) => createMember(db, input({ slug: "w" })));
    await pg.exec(
      `insert into posts (slug, title, member_id) values ('post', 'Post', '${m.id}')`,
    );
    expect(await failureOf(run((db) => deleteMember(db, m.id)))).toEqual({
      status: 409,
      error: "Other content still uses this member.",
    });
    await pg.exec("truncate posts cascade");
  });
});
