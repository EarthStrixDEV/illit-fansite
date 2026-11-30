import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import * as schema from "@/lib/db/schema";
import { DEFAULT_FOOTER_TEXT, DEFAULT_NAV } from "@/lib/site";
import { SETTING_SCHEMAS } from "@/lib/settings/schema";
import { createMigratedDb } from "../db/helpers";

// importAbout reads data/content/about.json. The rejection tests point it at a temp folder through the `dir`
// argument of readContent; with `override.dir` unset it reads the real file.
const override = vi.hoisted(() => ({ dir: null as string | null }));
vi.mock("@/scripts/content/shared", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/scripts/content/shared")>();
  return {
    ...actual,
    readContent: ((name, schemaOf, dir) =>
      actual.readContent(
        name,
        schemaOf,
        dir ?? override.dir ?? undefined,
      )) as typeof actual.readContent,
  };
});

import {
  buildAboutBody,
  buildSocialLinks,
  formatMilestoneDate,
  importAbout,
  type AboutContent,
} from "@/scripts/content/about";

const REAL_FILE = path.join(process.cwd(), "data", "content", "about.json");

let pg: PGlite;
let db: ReturnType<typeof makeDb>;
const makeDb = (p: PGlite) => drizzle(p, { schema });

beforeAll(async () => {
  pg = await createMigratedDb();
  db = makeDb(pg);
});
afterAll(async () => {
  await pg.close();
});
beforeEach(async () => {
  override.dir = null;
  await pg.exec("delete from pages; delete from site_settings;");
});

const loadReal = async () =>
  JSON.parse(await readFile(REAL_FILE, "utf8")) as AboutContent;

/** Writes a copy of the real file, changed by `edit`, into a temp folder and points the importer at it. */
async function useEdited(edit: (c: AboutContent) => void): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "about-"));
  await mkdir(dir, { recursive: true });
  const content = await loadReal();
  edit(content);
  await writeFile(path.join(dir, "about.json"), JSON.stringify(content));
  override.dir = dir;
  return dir;
}

const setting = async (key: string) => {
  const r = await pg.query<{ value: unknown }>(
    "select value from site_settings where key = $1",
    [key],
  );
  return r.rows[0]?.value;
};
const aboutRows = async () =>
  (
    await pg.query<{ title: string; body_md: string; status: string }>(
      "select title, body_md, status from pages where slug = 'about'",
    )
  ).rows;

describe("data/content/about.json", () => {
  it("has 8 to 15 sourced milestones, none in the future", async () => {
    const c = await loadReal();
    expect(c.timeline.length).toBeGreaterThanOrEqual(8);
    expect(c.timeline.length).toBeLessThanOrEqual(15);
    const today = new Date().toISOString().slice(0, 10);
    for (const t of c.timeline) {
      expect(t.sourceUrls.length).toBeGreaterThan(0);
      for (const u of t.sourceUrls) expect(u).toMatch(/^https:\/\//);
      expect(t.date.padEnd(10, "-31").slice(0, 10) <= today).toBe(true);
    }
  });

  it("sets no fandom colour: no official source states one", async () => {
    const c = await loadReal();
    expect(c.group.fandom.color).toBeNull();
  });

  it("keeps the debut date of the site default", async () => {
    const c = await loadReal();
    expect(c.group.debutDate).toBe("2024-03-25");
  });
});

describe("importAbout", () => {
  it("creates the about page as a draft and the two settings rows", async () => {
    const r = await importAbout(db);
    expect(r).toEqual({ created: 3, updated: 0 });

    const rows = await aboutRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("draft");
    expect(rows[0].title).toBe("About ILLIT");
    expect(rows[0].body_md).toContain("March 25, 2024");
    expect(rows[0].body_md).toContain("GLLIT");
    expect(rows[0].body_md).toContain("## Milestones");

    const links = SETTING_SCHEMAS.social_links.parse(
      await setting("social_links"),
    );
    expect(links.map((l) => l.label)).toContain("YouTube");
    expect(links[0].url).toBe("https://beliftlab.com/artist/profile/Illit");

    const fandom = SETTING_SCHEMAS.fandom.parse(await setting("fandom"));
    expect(fandom).toMatchObject({
      name: "GLLIT",
      name_native: "글릿",
      debut_date: "2024-03-25",
    });
  });

  it("is idempotent: a rerun creates and changes nothing", async () => {
    await importAbout(db);
    const before = {
      pages: await aboutRows(),
      links: await setting("social_links"),
      fandom: await setting("fandom"),
    };
    expect(await importAbout(db)).toEqual({ created: 0, updated: 0 });
    expect(await aboutRows()).toEqual(before.pages);
    expect(await setting("social_links")).toEqual(before.links);
    expect(await setting("fandom")).toEqual(before.fandom);
    const n = await pg.query<{ n: number }>(
      "select count(*)::int as n from pages",
    );
    expect(n.rows[0].n).toBe(1);
  });

  it("keeps fandom.color and does not touch nav, footer or site name", async () => {
    const nav = DEFAULT_NAV.slice(0, 3);
    const footer = { text: DEFAULT_FOOTER_TEXT };
    await db.insert(schema.siteSettings).values([
      { key: "site_name", value: "My Fan Site" },
      { key: "nav", value: nav },
      { key: "footer", value: footer },
      {
        key: "social_links",
        value: [{ label: "Old", url: "https://example.com/old" }],
      },
      {
        key: "fandom",
        value: {
          name: "GLLIT",
          name_native: "old",
          color: "#123456",
          debut_date: "2000-01-01",
        },
      },
    ]);

    const r = await importAbout(db);
    expect(r).toEqual({ created: 1, updated: 2 });

    expect(await setting("site_name")).toBe("My Fan Site");
    expect(await setting("nav")).toEqual(nav);
    expect(await setting("footer")).toEqual(footer);
    expect(await setting("fandom")).toEqual({
      name: "GLLIT",
      name_native: "글릿",
      color: "#123456",
      debut_date: "2024-03-25",
    });
    expect((await setting("social_links")) as unknown[]).toHaveLength(
      (await loadReal()).officialLinks.length,
    );
  });

  it("starts the fandom row from the site defaults, with their colour, when it does not exist", async () => {
    await importAbout(db);
    const fandom = SETTING_SCHEMAS.fandom.parse(await setting("fandom"));
    expect(fandom.color).toBe("#FF8CC0");
  });

  it("does not touch the status of a page an editor published, but refreshes its text", async () => {
    await db.insert(schema.pages).values({
      slug: "about",
      title: "Old title",
      bodyMd: "old",
      status: "published",
    });
    const r = await importAbout(db);
    expect(r.updated).toBeGreaterThanOrEqual(1);
    const rows = await aboutRows();
    expect(rows[0]).toMatchObject({
      status: "published",
      title: "About ILLIT",
    });
    expect(rows[0].body_md).not.toBe("old");
  });

  it("rejects a milestone with no source and writes nothing", async () => {
    const dir = await useEdited((c) => {
      c.timeline[0].sourceUrls = [];
    });
    await expect(importAbout(db)).rejects.toThrow(/sourceUrls/);
    expect(await aboutRows()).toHaveLength(0);
    expect(await setting("social_links")).toBeUndefined();
    await rm(dir, { recursive: true, force: true });
  });

  it("rejects a source that is not an http(s) URL", async () => {
    const dir = await useEdited((c) => {
      c.timeline[1].sourceUrls = ["javascript:alert(1)"];
    });
    await expect(importAbout(db)).rejects.toThrow(/http/);
    await rm(dir, { recursive: true, force: true });
  });

  it("rejects an official link that is not an http(s) URL", async () => {
    const dir = await useEdited((c) => {
      c.officialLinks[1].url = "ftp://example.com/x";
    });
    await expect(importAbout(db)).rejects.toThrow(/officialLinks/);
    await rm(dir, { recursive: true, force: true });
  });

  it("rejects an invented fandom colour", async () => {
    const dir = await useEdited((c) => {
      (c.group.fandom as { color: string | null }).color = "#FF8CC0";
    });
    await expect(importAbout(db)).rejects.toThrow(/color/);
    await rm(dir, { recursive: true, force: true });
  });

  it("rejects a timeline that is too short or has a bad date", async () => {
    const short = await useEdited((c) => {
      c.timeline = c.timeline.slice(0, 3);
    });
    await expect(importAbout(db)).rejects.toThrow(/timeline/);
    await rm(short, { recursive: true, force: true });

    const bad = await useEdited((c) => {
      c.timeline[0].date = "2024-02-31";
    });
    await expect(importAbout(db)).rejects.toThrow(/date/);
    await rm(bad, { recursive: true, force: true });
  });

  it("does nothing when the file is missing", async () => {
    override.dir = path.join(os.tmpdir(), "about-does-not-exist");
    expect(await importAbout(db)).toEqual({ created: 0, updated: 0 });
  });
});

describe("views of the content", () => {
  it("formats a day and a month-only date", () => {
    expect(formatMilestoneDate("2024-03-25")).toBe("Mar 25, 2024");
    expect(formatMilestoneDate("2023-09")).toBe("Sep 2023");
  });

  it("leaves releases and tours out of the body (the page timeline shows them) and lists the rest oldest first", async () => {
    const c = await loadReal();
    const body = buildAboutBody(c);
    expect(body).not.toContain("Fifth EP Break Even");
    expect(body).not.toContain("PRESS START begins");
    const first = body.indexOf("R U Next? premieres");
    const debut = body.indexOf("Debut with Super Real Me");
    const jra = body.indexOf("Japan Record Awards");
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeLessThan(debut);
    expect(debut).toBeLessThan(jra);
  });

  it("gives every body block its sources as links", async () => {
    const body = buildAboutBody(await loadReal());
    expect(body.match(/^Sources: /gm)?.length).toBe(2);
    expect(body).toMatch(/\]\(https:\/\//);
  });

  it("builds social links that pass the settings schema", async () => {
    const links = buildSocialLinks(await loadReal());
    expect(links.length).toBeGreaterThanOrEqual(5);
    expect(new Set(links.map((l) => l.url)).size).toBe(links.length);
  });
});
