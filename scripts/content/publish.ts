// Publishes the reviewed content (members, releases, events, the About page, imported photos) after
// `npm run db:import`. Only DRAFT rows change; anything an editor archived stays archived. Events listed in
// data/content/hold.json stay draft (see the note in that file).
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { albums, events, members, pages, photos } from "../../lib/db/schema";
import { dayKeyInZone } from "../../lib/time";
import { readContent, type ContentDb } from "./shared";

const holdSchema = z.object({
  note: z.string().optional(),
  events: z.array(z.object({ title: z.string().min(1), date: z.iso.date() })),
});

export type PublishResult = {
  members: number;
  albums: number;
  events: number;
  heldEvents: number;
  pages: number;
  photos: number;
};

/** Key an event by its title and its first show's local date, the same pair the events importer matches on. */
const eventKey = (title: string, startsAt: Date, timezone: string) =>
  `${title}|${dayKeyInZone(startsAt, timezone)}`;

export async function publishReviewed(
  db: ContentDb,
  dir?: string,
): Promise<PublishResult> {
  const hold = (await readContent("hold", holdSchema, dir)) ?? { events: [] };
  const held = new Set(hold.events.map((e) => `${e.title}|${e.date}`));

  const draftEvents = await db
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      timezone: events.timezone,
    })
    .from(events)
    .where(eq(events.status, "draft"));
  const known = new Set(
    (
      await db
        .select({ t: events.title, s: events.startsAt, z: events.timezone })
        .from(events)
    ).map((e) => eventKey(e.t, e.s, e.z)),
  );
  const unknown = [...held].filter((k) => !known.has(k));
  if (unknown.length) {
    throw new Error(
      `hold.json lists events that do not exist (fix the title or date):\n  ${unknown.join("\n  ")}`,
    );
  }

  return db.transaction(async (tx) => {
    const publishable = draftEvents
      .filter((e) => !held.has(eventKey(e.title, e.startsAt, e.timezone)))
      .map((e) => e.id);

    const count = async <T extends { id: unknown }>(rows: T[]) => rows.length;
    const m = await tx
      .update(members)
      .set({ status: "published" })
      .where(eq(members.status, "draft"))
      .returning({ id: members.id });
    const a = await tx
      .update(albums)
      .set({ status: "published" })
      .where(eq(albums.status, "draft"))
      .returning({ id: albums.id });
    const e = publishable.length
      ? await tx
          .update(events)
          .set({ status: "published" })
          .where(
            and(eq(events.status, "draft"), inArray(events.id, publishable)),
          )
          .returning({ id: events.id })
      : [];
    const p = await tx
      .update(pages)
      .set({ status: "published" })
      .where(and(eq(pages.slug, "about"), eq(pages.status, "draft")))
      .returning({ id: pages.id });
    const ph = await tx
      .update(photos)
      .set({ status: "published" })
      .where(eq(photos.status, "draft"))
      .returning({ id: photos.id });

    return {
      members: await count(m),
      albums: await count(a),
      events: await count(e),
      heldEvents: draftEvents.length - publishable.length,
      pages: await count(p),
      photos: await count(ph),
    };
  });
}
