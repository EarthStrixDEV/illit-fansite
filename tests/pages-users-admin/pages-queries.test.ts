import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { writeFailure } from "@/lib/pages/admin-http";
import {
  createPage,
  deletePage,
  getPage,
  listPages,
  updatePage,
  type PagesDb,
} from "@/lib/pages/admin-queries";
import type { PageBody } from "@/lib/pages/admin-view";
import { createMigratedDb } from "../db/helpers";
import { EDITOR, FAN, seedUsers, withUserOn } from "./helpers";

let pg: PGlite;
beforeAll(async () => {
  pg = await createMigratedDb();
  await seedUsers(pg);
}, 60_000);
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  await pg.exec("truncate pages");
});

const asEditor = <T>(fn: (db: PagesDb) => Promise<T>) =>
  withUserOn<T, PagesDb>(pg, EDITOR, fn);

const body = (over: Partial<PageBody> = {}): PageBody => ({
  slug: "about",
  title: "About",
  bodyMd: "",
  status: "draft",
  ...over,
});

const MISSING = "00000000-0000-4000-8000-000000000000";

describe("pages CRUD as an editor", () => {
  it("creates a draft and reads it back", async () => {
    const page = await asEditor((db) => createPage(db, body()));
    expect(page).toMatchObject({
      slug: "about",
      title: "About",
      bodyMd: "",
      status: "draft",
    });
    expect(await asEditor((db) => getPage(db, page.id))).toEqual(page);
  });

  it("lists pages by title", async () => {
    await asEditor(async (db) => {
      await createPage(db, body({ slug: "zed", title: "Zed" }));
      await createPage(db, body({ slug: "abc", title: "Abc" }));
    });
    const items = await asEditor((db) => listPages(db));
    expect(items.map((p) => p.slug)).toEqual(["abc", "zed"]);
  });

  it("updates only the fields given and moves updatedAt forward", async () => {
    const page = await asEditor((db) =>
      createPage(db, body({ bodyMd: "hello" })),
    );
    const result = await asEditor((db) =>
      updatePage(db, page.id, { title: "About us", status: "published" }),
    );
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.page).toMatchObject({
      slug: "about",
      title: "About us",
      bodyMd: "hello",
      status: "published",
    });
    expect(Date.parse(result.page.updatedAt)).toBeGreaterThanOrEqual(
      Date.parse(page.updatedAt),
    );
  });

  it("reports not_found for an unknown id on update and delete", async () => {
    expect(
      await asEditor((db) => updatePage(db, MISSING, { title: "x" })),
    ).toEqual({ status: "not_found" });
    expect(await asEditor((db) => deletePage(db, MISSING))).toEqual({
      status: "not_found",
    });
    expect(await asEditor((db) => getPage(db, MISSING))).toBeNull();
  });
});

describe("duplicate slugs", () => {
  it("fail on create with the unique violation that writeFailure maps to 409", async () => {
    await asEditor((db) => createPage(db, body()));
    const error = await asEditor((db) =>
      createPage(db, body({ title: "Again" })),
    ).catch((e: unknown) => e);
    expect(writeFailure(error)).toEqual({
      status: 409,
      error: "That slug is already used by another page.",
    });
  });

  it("fail on update when the new slug belongs to another page", async () => {
    const other = await asEditor(async (db) => {
      await createPage(db, body());
      return createPage(db, body({ slug: "faq", title: "FAQ" }));
    });
    const error = await asEditor((db) =>
      updatePage(db, other.id, { slug: "about" }),
    ).catch((e: unknown) => e);
    expect(writeFailure(error)?.status).toBe(409);
    expect((await asEditor((db) => getPage(db, other.id)))?.slug).toBe("faq");
  });

  it("are not confused with other errors", () => {
    expect(writeFailure(new Error("boom"))).toBeNull();
  });
});

describe("deleting", () => {
  it("removes a draft and an archived page", async () => {
    const draft = await asEditor((db) => createPage(db, body({ slug: "a" })));
    const archived = await asEditor((db) =>
      createPage(db, body({ slug: "b", status: "archived" })),
    );
    expect(await asEditor((db) => deletePage(db, draft.id))).toEqual({
      status: "deleted",
    });
    expect(await asEditor((db) => deletePage(db, archived.id))).toEqual({
      status: "deleted",
    });
    expect(await asEditor((db) => listPages(db))).toEqual([]);
  });

  it("refuses a published page, which stays, until it is archived", async () => {
    const page = await asEditor((db) =>
      createPage(db, body({ status: "published" })),
    );
    expect(await asEditor((db) => deletePage(db, page.id))).toEqual({
      status: "published",
    });
    expect(await asEditor((db) => getPage(db, page.id))).not.toBeNull();

    await asEditor((db) => updatePage(db, page.id, { status: "archived" }));
    expect(await asEditor((db) => deletePage(db, page.id))).toEqual({
      status: "deleted",
    });
  });
});

describe("who the database lets in", () => {
  it("lets a fan read published pages only and write nothing", async () => {
    await asEditor(async (db) => {
      await createPage(db, body({ slug: "live", status: "published" }));
      await createPage(db, body({ slug: "wip" }));
    });
    const seen = await withUserOn<string[], PagesDb>(pg, FAN, async (db) =>
      (await listPages(db)).map((p) => p.slug),
    );
    expect(seen).toEqual(["live"]);
    await expect(
      withUserOn<unknown, PagesDb>(pg, FAN, (db) =>
        createPage(db, body({ slug: "x" })),
      ),
    ).rejects.toThrow();
  });
});
