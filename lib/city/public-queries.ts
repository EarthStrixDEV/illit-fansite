// Public City read. `readCitySpots` takes any Drizzle Postgres database, so tests run it on PGlite as `site_app`
// (RLS applies). On the site it runs through `cachedRead`, which is a tagged guest read.
// The explicit `published` filters repeat what RLS already guarantees, so the query is right on any connection.
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { TAG } from "../cache";
import { cachedRead } from "../db/public";
import { citySpots, events, media, members, posts } from "../db/schema";
import type { ReadDb } from "../members/public-queries";
import { safeHttpUrl } from "../members/public-view";
import {
  CITY_SIZE,
  MODEL_MIME,
  spotColor,
  spotLink,
  type CitySpot,
  type SpotLinkType,
} from "./types";

const LINK_TYPE_SET: readonly string[] = ["member", "event", "post", "url"];
const isLinkType = (value: string | null): value is SpotLinkType =>
  value !== null && LINK_TYPE_SET.includes(value);

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

/** The database allows a scale up to 10; a bad value falls back to 1 so the row still shows. */
const MAX_SCALE = 10;
const safeScale = (n: number) =>
  Number.isFinite(n) && n > 0 ? Math.min(n, MAX_SCALE) : 1;

/**
 * Published spots, each with its resolved link, color and model URL.
 *
 * - A link to a member, event or post only resolves while that target is published (a hidden target gives `link: null`
 *   and the spot is still drawn). A post must also be past its publish time.
 * - `modelUrl` is set only when the media row is visible to guests (RLS hides unlicensed media, which a left join
 *   returns as nulls) and is a `.glb` (`model/gltf-binary`).
 */
export async function readCitySpots(db: ReadDb): Promise<CitySpot[]> {
  const rows = await db
    .select({
      id: citySpots.id,
      name: citySpots.name,
      description: citySpots.description,
      posX: citySpots.posX,
      posY: citySpots.posY,
      posZ: citySpots.posZ,
      scale: citySpots.scale,
      colorHex: citySpots.colorHex,
      linkType: citySpots.linkType,
      linkUrl: citySpots.linkUrl,
      modelUrl: media.url,
      modelMime: media.mimeType,
      memberSlug: members.slug,
      memberName: members.stageName,
      memberColor: members.colorHex,
      eventTitle: events.title,
      postSlug: posts.slug,
      postTitle: posts.title,
    })
    .from(citySpots)
    .leftJoin(media, eq(media.id, citySpots.modelId))
    .leftJoin(
      members,
      and(
        eq(citySpots.linkType, "member"),
        eq(members.id, citySpots.linkId),
        eq(members.status, "published"),
      ),
    )
    .leftJoin(
      events,
      and(
        eq(citySpots.linkType, "event"),
        eq(events.id, citySpots.linkId),
        eq(events.status, "published"),
      ),
    )
    .leftJoin(
      posts,
      and(
        eq(citySpots.linkType, "post"),
        eq(posts.id, citySpots.linkId),
        eq(posts.status, "published"),
        lte(posts.publishedAt, sql`now()`),
      ),
    )
    .where(eq(citySpots.status, "published"))
    .orderBy(asc(citySpots.name), asc(citySpots.id));

  return rows.map((row) => {
    const modelUrl =
      row.modelMime === MODEL_MIME ? safeHttpUrl(row.modelUrl) : null;
    return {
      id: row.id,
      name: row.name,
      description: row.description?.trim() || null,
      position: [
        clamp(row.posX, 0, CITY_SIZE),
        clamp(row.posY, 0, CITY_SIZE),
        clamp(row.posZ, 0, CITY_SIZE),
      ],
      scale: safeScale(row.scale),
      color: spotColor(row.colorHex, row.memberColor),
      modelUrl,
      link: spotLink({
        type: isLinkType(row.linkType) ? row.linkType : null,
        url: row.linkUrl,
        member: row.memberSlug
          ? { slug: row.memberSlug, name: row.memberName ?? row.memberSlug }
          : null,
        event: row.eventTitle ? { title: row.eventTitle } : null,
        post: row.postSlug
          ? { slug: row.postSlug, title: row.postTitle ?? row.postSlug }
          : null,
      }),
    };
  });
}

/**
 * The /city page. Refreshes when a spot, a member, an event or a post is saved (the CMS revalidates those tags).
 * A post scheduled for later turns public with the clock, not with a save, so the entry also expires after 15 minutes.
 */
export const getCitySpots = cachedRead(
  "city:spots",
  [TAG.city, TAG.members, TAG.events, TAG.posts],
  readCitySpots,
  [] as CitySpot[],
  { revalidate: 900 },
);
