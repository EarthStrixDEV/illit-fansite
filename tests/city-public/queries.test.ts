import type { PGlite, Transaction } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readCitySpots } from "@/lib/city/public-queries";
import { DEFAULT_SPOT_COLOR, MODEL_MIME } from "@/lib/city/types";
import * as schema from "@/lib/db/schema";
import { as, createMigratedDb } from "../db/helpers";

let pg: PGlite;

/** Runs `fn` as a signed-out visitor: the site_app role with RLS, like withUser(null). */
const asGuest = <T>(fn: (db: ReturnType<typeof guestDb>) => Promise<T>) =>
  as(pg, null, (tx) => fn(guestDb(tx)));
const guestDb = (tx: Transaction) =>
  drizzle(tx as unknown as PGlite, { schema });

const id = (kind: string, n: number) =>
  `${kind}0000000-0000-0000-0000-0000000000${String(n).padStart(2, "0")}`;

const MEMBER_OK = id("1", 1);
const MEMBER_DRAFT = id("1", 2);
const EVENT_OK = id("2", 1);
const EVENT_DRAFT = id("2", 2);
const POST_OK = id("3", 1);
const POST_DRAFT = id("3", 2);
const POST_LATER = id("3", 3);
const MEDIA_GLB = id("4", 1);
const MEDIA_GLB_TODO = id("4", 2);
const MEDIA_PNG = id("4", 3);

type SpotRow = {
  name: string;
  status?: string;
  x?: number;
  y?: number;
  z?: number;
  scale?: number;
  color?: string | null;
  model?: string | null;
  linkType?: string | null;
  linkId?: string | null;
  linkUrl?: string | null;
};

/** Inserts one spot as the owner. */
async function addSpot(row: SpotRow): Promise<void> {
  await pg.query(
    `insert into city_spots
       (name, description, pos_x, pos_y, pos_z, scale, color_hex, model_id, link_type, link_id, link_url, status)
     values ($1, '  A note  ', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      row.name,
      row.x ?? 5,
      row.y ?? 5,
      row.z ?? 0,
      row.scale ?? 1,
      row.color ?? null,
      row.model ?? null,
      row.linkType ?? null,
      row.linkId ?? null,
      row.linkUrl ?? null,
      row.status ?? "published",
    ],
  );
}

const clearSpots = () => pg.exec("delete from city_spots");
const byName = <T extends { name: string }>(spots: T[], name: string) =>
  spots.find((s) => s.name === name);

beforeAll(async () => {
  pg = await createMigratedDb();
  await pg.exec(`
    insert into members (id, slug, stage_name, color_hex, status) values
      ('${MEMBER_OK}', 'yunah', 'Yunah', '#ffb3d1', 'published'),
      ('${MEMBER_DRAFT}', 'hidden', 'Hidden', '#a8ebd9', 'draft');

    insert into events (id, title, event_type, starts_at, source_url, status) values
      ('${EVENT_OK}', 'Fan meeting', 'other', '2026-07-23T09:00Z', 'https://example.com/notice', 'published'),
      ('${EVENT_DRAFT}', 'Secret show', 'concert', '2026-09-01T09:00Z', null, 'draft');

    insert into posts (id, slug, title, status, published_at) values
      ('${POST_OK}', 'hello', 'Hello city', 'published', now() - interval '1 day'),
      ('${POST_DRAFT}', 'draft-post', 'Draft post', 'draft', null),
      ('${POST_LATER}', 'later-post', 'Later post', 'published', now() + interval '30 days');

    insert into media (id, path, url, mime_type, credit, kind, license) values
      ('${MEDIA_GLB}', 'models/town.glb', 'https://cdn.example.com/models/town.glb', '${MODEL_MIME}', 'Fan artist', 'models', 'own'),
      ('${MEDIA_GLB_TODO}', 'models/todo.glb', 'https://cdn.example.com/models/todo.glb', '${MODEL_MIME}', 'Fan artist', 'models', 'todo'),
      ('${MEDIA_PNG}', 'photos/not-a-model.png', 'https://cdn.example.com/photos/not-a-model.png', 'image/png', 'Fan artist', 'photos', 'own');
  `);
});
afterAll(async () => {
  await pg.close();
});

describe("readCitySpots", () => {
  it("gives an empty list for an empty database", async () => {
    await clearSpots();
    expect(await asGuest((db) => readCitySpots(db))).toEqual([]);
  });

  it("returns only published spots, sorted by name, in the public shape", async () => {
    await clearSpots();
    await addSpot({ name: "Zebra Hall", scale: 2, x: 2, y: 3, z: 1.5 });
    await addSpot({ name: "Arena", color: "#4D7CFF" });
    await addSpot({ name: "Draft Hall", status: "draft" });
    await addSpot({ name: "Old Hall", status: "archived" });
    const spots = await asGuest((db) => readCitySpots(db));
    expect(spots.map((s) => s.name)).toEqual(["Arena", "Zebra Hall"]);
    expect(spots[1]).toMatchObject({
      description: "A note",
      position: [2, 3, 1.5],
      scale: 2,
      color: DEFAULT_SPOT_COLOR,
      modelUrl: null,
      link: null,
    });
    expect(spots[0].id).toMatch(/^[0-9a-f-]{36}$/);
    // JSON-safe: it crosses from the server page to the client scene.
    expect(JSON.parse(JSON.stringify(spots))).toEqual(spots);
  });

  it("colors a building: its own color, else the linked member's, else the default", async () => {
    await clearSpots();
    await addSpot({
      name: "Own",
      color: "#4D7CFF",
      linkType: "member",
      linkId: MEMBER_OK,
    });
    await addSpot({ name: "Member", linkType: "member", linkId: MEMBER_OK });
    await addSpot({ name: "Plain" });
    // The member is a draft: RLS hides the row, so there is no color to borrow.
    await addSpot({
      name: "Hidden member",
      linkType: "member",
      linkId: MEMBER_DRAFT,
    });
    const spots = await asGuest((db) => readCitySpots(db));
    expect(byName(spots, "Own")?.color).toBe("#4D7CFF");
    expect(byName(spots, "Member")?.color).toBe("#ffb3d1");
    expect(byName(spots, "Plain")?.color).toBe(DEFAULT_SPOT_COLOR);
    expect(byName(spots, "Hidden member")?.color).toBe(DEFAULT_SPOT_COLOR);
  });

  it("links only to published targets, and still returns the spot when the target is hidden", async () => {
    await clearSpots();
    await addSpot({ name: "M ok", linkType: "member", linkId: MEMBER_OK });
    await addSpot({
      name: "M draft",
      linkType: "member",
      linkId: MEMBER_DRAFT,
    });
    await addSpot({ name: "E ok", linkType: "event", linkId: EVENT_OK });
    await addSpot({ name: "E draft", linkType: "event", linkId: EVENT_DRAFT });
    await addSpot({ name: "P ok", linkType: "post", linkId: POST_OK });
    await addSpot({ name: "P draft", linkType: "post", linkId: POST_DRAFT });
    await addSpot({ name: "P later", linkType: "post", linkId: POST_LATER });
    await addSpot({ name: "Missing", linkType: "member", linkId: id("9", 9) });
    const spots = await asGuest((db) => readCitySpots(db));
    expect(spots).toHaveLength(8);
    expect(byName(spots, "M ok")?.link).toEqual({
      href: "/members/yunah",
      label: "Meet Yunah",
      external: false,
    });
    expect(byName(spots, "E ok")?.link).toEqual({
      href: "/schedule",
      label: "Fan meeting",
      external: false,
    });
    expect(byName(spots, "P ok")?.link).toEqual({
      href: "/blog/hello",
      label: "Hello city",
      external: false,
    });
    for (const name of ["M draft", "E draft", "P draft", "P later", "Missing"])
      expect(byName(spots, name)?.link, name).toBeNull();
  });

  it("links to a URL only when it is an http(s) address or a site path", async () => {
    await clearSpots();
    await addSpot({
      name: "Outside",
      linkType: "url",
      linkUrl: "https://example.com/page",
    });
    await addSpot({ name: "Inside", linkType: "url", linkUrl: "/music" });
    await addSpot({
      name: "Script",
      linkType: "url",
      linkUrl: "javascript:alert(1)",
    });
    await addSpot({ name: "Empty", linkType: "url", linkUrl: null });
    const spots = await asGuest((db) => readCitySpots(db));
    expect(byName(spots, "Outside")?.link).toEqual({
      href: "https://example.com/page",
      label: "Open",
      external: true,
    });
    expect(byName(spots, "Inside")?.link).toEqual({
      href: "/music",
      label: "Open",
      external: false,
    });
    expect(byName(spots, "Script")?.link).toBeNull();
    expect(byName(spots, "Empty")?.link).toBeNull();
  });

  it("uses a model only when its media is licensed (visible to guests) and a .glb", async () => {
    await clearSpots();
    await addSpot({ name: "Good", model: MEDIA_GLB });
    await addSpot({ name: "Unlicensed", model: MEDIA_GLB_TODO });
    await addSpot({ name: "Not a model", model: MEDIA_PNG });
    await addSpot({ name: "None" });
    const spots = await asGuest((db) => readCitySpots(db));
    expect(byName(spots, "Good")?.modelUrl).toBe(
      "https://cdn.example.com/models/town.glb",
    );
    expect(byName(spots, "Unlicensed")?.modelUrl).toBeNull();
    expect(byName(spots, "Not a model")?.modelUrl).toBeNull();
    expect(byName(spots, "None")?.modelUrl).toBeNull();
    // The plain building is still drawn for the spots that lost their model.
    expect(spots).toHaveLength(4);
  });

  it("keeps a spot with odd numbers on the grid", async () => {
    await clearSpots();
    await addSpot({ name: "Far", x: 14, y: -3, z: -2, scale: 1 });
    const [spot] = await asGuest((db) => readCitySpots(db));
    expect(spot.position).toEqual([10, 0, 0]);
  });
});
