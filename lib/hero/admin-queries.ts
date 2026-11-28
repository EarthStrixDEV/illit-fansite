// Admin Hero slides queries. They take any Drizzle Postgres database, so the same code runs on Neon
// (inside withUser, RLS applies) and on PGlite in tests.
//
// Writes never open their own transaction: withUser() already wraps the whole callback in one, and a
// nested db.transaction() on that connection would COMMIT it early. Every function checks what it needs
// BEFORE its first write and returns a failure result, so a result that is not "ok" leaves nothing behind.
import { asc, eq, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { heroSlides, media } from "../db/schema";
import type * as schema from "../db/schema";
import type { CreateSlide, PatchSlide } from "./admin-schema";
import {
  MAX_SLIDES,
  imageProblem,
  slideIssues,
  type AdminSlide,
  type HeroStatus,
  type SlideFields,
} from "./admin-view";

export type HeroDb = PgDatabase<PgQueryResultHKT, typeof schema>;

type SlideRow = {
  s: typeof heroSlides.$inferSelect;
  m: typeof media.$inferSelect;
};

const toAdmin = ({ s, m }: SlideRow): AdminSlide => ({
  id: s.id,
  imageId: s.imageId,
  imageUrl: m.url,
  imageAlt: m.alt,
  imageCredit: m.credit,
  imageLicense: m.license,
  headline: s.headline,
  subline: s.subline,
  ctaLabel: s.ctaLabel,
  ctaUrl: s.ctaUrl,
  showFrom: s.showFrom?.toISOString() ?? null,
  showUntil: s.showUntil?.toISOString() ?? null,
  sortOrder: s.sortOrder,
  // 'archived' exists in the enum but nothing here writes it; the screen treats it as a draft.
  status: s.status === "published" ? "published" : "draft",
});

/** Slides in carousel order (or just `id`). */
async function load(db: HeroDb, id?: string): Promise<AdminSlide[]> {
  const rows = await db
    .select({ s: heroSlides, m: media })
    .from(heroSlides)
    .innerJoin(media, eq(media.id, heroSlides.imageId))
    .where(id ? eq(heroSlides.id, id) : undefined)
    .orderBy(asc(heroSlides.sortOrder), asc(heroSlides.id));
  return rows.map(toAdmin);
}

export const listSlides = (db: HeroDb) => load(db);

export async function getSlide(
  db: HeroDb,
  id: string,
): Promise<AdminSlide | null> {
  return (await load(db, id))[0] ?? null;
}

/** Serializes writes that depend on the whole list (the cap, the next sort order, reordering) until commit. */
async function lockList(db: HeroDb) {
  await db.execute(sql`select pg_advisory_xact_lock(hashtext('hero_slides'))`);
}

/** Why the chosen media file cannot be a slide image, or null. */
async function checkImage(
  db: HeroDb,
  imageId: string,
  status: HeroStatus,
): Promise<string | null> {
  const [file] = await db
    .select({
      mimeType: media.mimeType,
      license: media.license,
      alt: media.alt,
    })
    .from(media)
    .where(eq(media.id, imageId));
  if (!file) return "The chosen image no longer exists. Pick another.";
  return imageProblem(file, status);
}

const toDate = (iso: string | null | undefined) =>
  iso === undefined || iso === null ? iso : new Date(iso);

export type CreateResult =
  | { status: "ok"; slide: AdminSlide }
  /** 400: the image does not qualify. */
  | { status: "invalid"; error: string }
  /** 409: the carousel already has MAX_SLIDES slides. */
  | { status: "full" };

/** New slides go to the end of the carousel. */
export async function createSlide(
  db: HeroDb,
  input: CreateSlide,
): Promise<CreateResult> {
  await lockList(db);
  const [{ count, next }] = await db
    .select({
      count: sql<number>`count(*)::int`,
      next: sql<number>`coalesce(max(${heroSlides.sortOrder}), -1) + 1`,
    })
    .from(heroSlides);
  if (count >= MAX_SLIDES) return { status: "full" };

  const error = await checkImage(db, input.imageId, input.status);
  if (error) return { status: "invalid", error };

  const [row] = await db
    .insert(heroSlides)
    .values({
      ...input,
      showFrom: toDate(input.showFrom),
      showUntil: toDate(input.showUntil),
      sortOrder: next,
    })
    .returning({ id: heroSlides.id });
  return { status: "ok", slide: (await getSlide(db, row.id))! };
}

export type UpdateResult =
  | { status: "ok"; slide: AdminSlide }
  | { status: "not_found" }
  /** 400: the saved result would break a rule (the button, the time window, the image). */
  | { status: "invalid"; error: string };

/**
 * Change fields of one slide. The rules that span fields run on the saved result, so a PATCH that sends only
 * the button text still needs a link. The image is checked when it changes or the slide is being published,
 * so a slide whose image lost its license can still be unpublished or deleted.
 */
export async function updateSlide(
  db: HeroDb,
  id: string,
  patch: PatchSlide,
): Promise<UpdateResult> {
  const [current] = await db
    .select()
    .from(heroSlides)
    .where(eq(heroSlides.id, id))
    .for("update");
  if (!current) return { status: "not_found" };

  const merged: SlideFields = {
    headline: patch.headline === undefined ? current.headline : patch.headline,
    subline: patch.subline === undefined ? current.subline : patch.subline,
    ctaLabel: patch.ctaLabel === undefined ? current.ctaLabel : patch.ctaLabel,
    ctaUrl: patch.ctaUrl === undefined ? current.ctaUrl : patch.ctaUrl,
    showFrom:
      patch.showFrom === undefined
        ? (current.showFrom?.toISOString() ?? null)
        : patch.showFrom,
    showUntil:
      patch.showUntil === undefined
        ? (current.showUntil?.toISOString() ?? null)
        : patch.showUntil,
  };
  const [issue] = slideIssues(merged);
  if (issue) return { status: "invalid", error: issue.message };

  if (patch.imageId !== undefined || patch.status === "published") {
    const error = await checkImage(
      db,
      patch.imageId ?? current.imageId,
      patch.status ?? (current.status === "published" ? "published" : "draft"),
    );
    if (error) return { status: "invalid", error };
  }

  await db
    .update(heroSlides)
    .set({
      ...patch,
      showFrom: toDate(patch.showFrom),
      showUntil: toDate(patch.showUntil),
    })
    .where(eq(heroSlides.id, id));
  return { status: "ok", slide: (await getSlide(db, id))! };
}

export type DeleteResult = { status: "deleted" } | { status: "not_found" };

/** A slide can be deleted in any status: it only points at its image, nothing points at it. */
export async function deleteSlide(
  db: HeroDb,
  id: string,
): Promise<DeleteResult> {
  const rows = await db
    .delete(heroSlides)
    .where(eq(heroSlides.id, id))
    .returning({ id: heroSlides.id });
  return { status: rows.length > 0 ? "deleted" : "not_found" };
}

export type ReorderResult = { status: "ok" } | { status: "mismatch" };

/**
 * Set `sort_order` for the whole list in one statement. `ids` must be every slide, so a stale list
 * (a slide added or deleted meanwhile) is refused instead of silently half-applied.
 */
export async function reorderSlides(
  db: HeroDb,
  ids: string[],
): Promise<ReorderResult> {
  await lockList(db);
  const existing = await db
    .select({ id: heroSlides.id })
    .from(heroSlides)
    .for("update");
  const known = new Set(existing.map((r) => r.id));
  if (known.size !== ids.length || !ids.every((id) => known.has(id)))
    return { status: "mismatch" };

  const values = sql.join(
    ids.map((id, i) => sql`(${id}::uuid, ${i}::int)`),
    sql`, `,
  );
  await db.execute(
    sql`update hero_slides h set sort_order = v.ord from (values ${values}) as v(id, ord) where h.id = v.id`,
  );
  return { status: "ok" };
}
