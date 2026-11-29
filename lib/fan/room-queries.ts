// "My room" data. Every function takes a Drizzle database that is already inside `withUser(userId, ...)` (role site_app,
// RLS on): `fan_room_items` is own-rows-only, and the only way a row is created (an unlock) is `app.log_fan_activity()`.
// So this file reads the unlocks and flips `placed` / `placement`; it never inserts.
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { MODEL_MIME } from "../city/types";
import {
  fanActivity,
  fanProfiles,
  fanRoomItems,
  media,
  roomItems,
} from "../db/schema";
import { safeHttpUrl } from "../members/public-view";
import type { ActivityKind, FanDb } from "./activity";
import {
  Placement,
  UnlockRuleSchema,
  type RoomItem,
  type Placement as PlacementT,
} from "./room-rules";

export type MyRoom = {
  /** `fan_profiles.nickname`, or null when the fan has not picked one yet. */
  nickname: string | null;
  /** Published items: the ones the fan unlocked first (oldest unlock first), then the locked ones by name. */
  items: RoomItem[];
  /** Sum of fan_activity.amount per kind: what the unlock rules count against. */
  totals: Partial<Record<ActivityKind, number>>;
};

/**
 * The fan's room. A locked item never carries its model URL. An item whose rule cannot be read is skipped (the table check
 * keeps rules valid, so that only happens on a hand-edited row) and a stored placement that no longer fits the room is
 * treated as "no placement", so the item falls back to its default spot instead of being drawn outside the walls.
 */
export async function readMyRoom(db: FanDb, userId: string): Promise<MyRoom> {
  const [rows, activity, profile] = await Promise.all([
    db
      .select({
        id: roomItems.id,
        slug: roomItems.slug,
        name: roomItems.name,
        unlockRule: roomItems.unlockRule,
        modelUrl: media.url,
        modelMime: media.mimeType,
        unlockedAt: fanRoomItems.unlockedAt,
        placed: fanRoomItems.placed,
        placement: fanRoomItems.placement,
      })
      .from(roomItems)
      .leftJoin(
        fanRoomItems,
        and(
          eq(fanRoomItems.itemId, roomItems.id),
          eq(fanRoomItems.userId, userId),
        ),
      )
      .leftJoin(media, eq(media.id, roomItems.modelId))
      .where(eq(roomItems.status, "published"))
      .orderBy(asc(roomItems.name), asc(roomItems.id)),
    db
      .select({
        kind: fanActivity.kind,
        total: sql<number>`coalesce(sum(${fanActivity.amount}), 0)::int`,
      })
      .from(fanActivity)
      .where(eq(fanActivity.userId, userId))
      .groupBy(fanActivity.kind),
    db
      .select({ nickname: fanProfiles.nickname })
      .from(fanProfiles)
      .where(eq(fanProfiles.userId, userId))
      .limit(1),
  ]);

  const found: { item: RoomItem; at: number }[] = [];
  for (const r of rows) {
    const rule = UnlockRuleSchema.safeParse(r.unlockRule);
    if (!rule.success) continue;
    const unlocked = r.unlockedAt !== null;
    const placement = Placement.safeParse(r.placement);
    found.push({
      item: {
        id: r.id,
        slug: r.slug,
        name: r.name,
        rule: rule.data,
        modelUrl:
          unlocked && r.modelMime === MODEL_MIME
            ? safeHttpUrl(r.modelUrl)
            : null,
        unlocked,
        placed: unlocked && r.placed === true,
        placement: placement.success ? placement.data : null,
      },
      at: r.unlockedAt ? new Date(r.unlockedAt).getTime() : 0,
    });
  }
  // Unlocked first (oldest unlock first); the rows already come in name order, and sort is stable.
  found.sort((a, b) =>
    a.item.unlocked === b.item.unlocked
      ? a.item.unlocked
        ? a.at - b.at
        : 0
      : a.item.unlocked
        ? -1
        : 1,
  );

  return {
    nickname: profile[0]?.nickname ?? null,
    items: found.map((f) => f.item),
    totals: Object.fromEntries(
      activity
        .filter((a) => a.total > 0)
        .map((a) => [a.kind, a.total] as const),
    ),
  };
}

/**
 * Places or removes one of the fan's unlocked items. `false` when there is nothing to update: the fan has not unlocked it,
 * or it is no longer published. Removing keeps the stored placement; placing stores `placement` (validated by the caller).
 */
export async function setItemPlaced(
  db: FanDb,
  userId: string,
  itemId: string,
  placed: boolean,
  placement: PlacementT | null,
): Promise<boolean> {
  const rows = await db
    .update(fanRoomItems)
    .set(placed && placement ? { placed, placement } : { placed })
    .where(
      and(
        eq(fanRoomItems.userId, userId),
        eq(fanRoomItems.itemId, itemId),
        inArray(
          fanRoomItems.itemId,
          db
            .select({ id: roomItems.id })
            .from(roomItems)
            .where(eq(roomItems.status, "published")),
        ),
      ),
    )
    .returning({ itemId: fanRoomItems.itemId });
  return rows.length === 1;
}
