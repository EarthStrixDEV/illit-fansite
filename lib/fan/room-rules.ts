// Pure rules for "my room" (/fan/room): placement validation, unlock-rule wording and progress, the place / remove toggle
// and the inventory split. No React and no database, so the server route, the page and the client UI share it and it is
// unit-testable.
import { z } from "zod";
import type { ActivityKind } from "./activity";

/** The floor spans x and z in [-ROOM_HALF, ROOM_HALF]; y is the height of the item's base. Walls are ROOM_HEIGHT tall. */
export const ROOM_HALF = 3;
export const ROOM_HEIGHT = 4;

const range = (min: number, max: number) => z.number().min(min).max(max);

/** `fan_room_items.placement`. `rot` is degrees around the vertical axis. z.number() already rejects NaN and Infinity. */
export const Placement = z.object({
  x: range(-ROOM_HALF, ROOM_HALF),
  y: range(0, ROOM_HEIGHT),
  z: range(-ROOM_HALF, ROOM_HALF),
  rot: range(-360, 360),
});
export type Placement = z.infer<typeof Placement>;

const KINDS = [
  "stream_log",
  "mission",
  "card",
  "live_attend",
  "login",
] as const satisfies readonly ActivityKind[];

/** `room_items.unlock_rule`. The DB check allows `count` to be a JSON number or a numeric string, hence the coercion. */
export const UnlockRuleSchema = z.object({
  kind: z.enum(KINDS),
  count: z.coerce.number().int().min(1),
});
export type UnlockRule = z.infer<typeof UnlockRuleSchema>;

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

const RULE_TEXT: Record<ActivityKind, (n: number) => string> = {
  login: (n) => (n === 1 ? "Log in once" : `Log in on ${n} different days`),
  mission: (n) =>
    n === 1 ? "Complete a fandom mission" : `Complete ${n} fandom missions`,
  card: (n) =>
    `Collect ${n} ${plural(n, "photocard", "photocards")} in your binder`,
  live_attend: (n) =>
    n === 1 ? "Join a live waiting room" : `Join ${n} live waiting rooms`,
  stream_log: (n) => `Log ${n} streaming ${plural(n, "minute", "minutes")}`,
};

/** The unlock rule in words ("Join a live waiting room"). */
export const ruleText = (rule: UnlockRule): string =>
  RULE_TEXT[rule.kind](rule.count);

/** `totals` = sum of fan_activity.amount per kind, the same sum `app.log_fan_activity()` compares with `count`. */
export function ruleProgress(
  rule: UnlockRule,
  totals: Partial<Record<ActivityKind, number>>,
): { have: number; need: number } {
  return {
    have: Math.min(Math.max(totals[rule.kind] ?? 0, 0), rule.count),
    need: rule.count,
  };
}

// Where each seeded item goes the first time it is placed. Left wall is x = -ROOM_HALF, right wall is z = -ROOM_HALF
// (seen from the isometric camera); wall items sit just inside the room, turned to face it.
const SPOTS: Record<string, Placement> = {
  "welcome-rug": { x: 0, y: 0, z: 0.3, rot: 0 },
  "desk-lamp": { x: -2.3, y: 0, z: -2.3, rot: 0 },
  "card-shelf": { x: 0.8, y: 1, z: -2.7, rot: 0 },
  "light-stick-stand": { x: -1.5, y: 0, z: 1.3, rot: 0 },
  "poster-wall": { x: -2.93, y: 1.4, z: -0.4, rot: 90 },
  "reading-nook": { x: 1.8, y: 0, z: 1.2, rot: 0 },
};

/** First placement of an item: its own spot, or a free-standing grid slot for slugs the design does not know. */
export function defaultPlacement(slug: string, slot: number): Placement {
  const known = SPOTS[slug];
  if (known) return { ...known };
  const n = Math.max(0, Math.trunc(slot));
  return {
    x: -2 + (n % 3) * 2,
    y: 0,
    z: -2 + (Math.floor(n / 3) % 3) * 2,
    rot: 0,
  };
}

export type RoomItem = {
  id: string;
  slug: string;
  name: string;
  rule: UnlockRule;
  /** A licensed .glb for the scene, or null (the scene draws a plain box). Only set for unlocked items. */
  modelUrl: string | null;
  unlocked: boolean;
  /** Always false while locked. */
  placed: boolean;
  /** The last placement, kept while the item is in the inventory so placing it again returns it to the same spot. */
  placement: Placement | null;
};

/**
 * Flips one item between "in room" and "in inventory". Placing reuses the stored placement or the default spot; removing
 * keeps the stored placement. `null` for an unknown or locked item. `change` is what the server is asked to save.
 */
export function togglePlacement<
  T extends Pick<RoomItem, "id" | "slug" | "placed" | "placement" | "unlocked">,
>(
  items: readonly T[],
  id: string,
): {
  items: T[];
  change: { placed: boolean; placement: Placement | null };
} | null {
  const item = items.find((i) => i.id === id);
  if (!item || !item.unlocked) return null;
  const placed = !item.placed;
  const placement = placed
    ? (item.placement ??
      defaultPlacement(item.slug, items.filter((i) => i.placed).length))
    : item.placement;
  return {
    items: items.map((i) => (i.id === id ? { ...i, placed, placement } : i)),
    change: { placed, placement: placed ? placement : null },
  };
}

/** Puts one item back to how it was before an optimistic change the server refused. Other items keep their new state. */
export function restoreItem<T extends { id: string }>(
  items: readonly T[],
  before: T,
): T[] {
  return items.map((i) => (i.id === before.id ? before : i));
}

/** Unlocked items (yours to place) and locked ones (shown with their rule), in the order given. */
export function splitInventory<T extends Pick<RoomItem, "unlocked" | "placed">>(
  items: readonly T[],
): { owned: T[]; locked: T[]; placedCount: number } {
  const owned = items.filter((i) => i.unlocked);
  return {
    owned,
    locked: items.filter((i) => !i.unlocked),
    placedCount: owned.filter((i) => i.placed).length,
  };
}

/** The items that are drawn in the room: unlocked, placed, with a valid placement. */
export function placedItems<
  T extends Pick<RoomItem, "unlocked" | "placed" | "placement">,
>(items: readonly T[]): (T & { placement: Placement })[] {
  return items.filter(
    (i): i is T & { placement: Placement } =>
      i.unlocked && i.placed && i.placement !== null,
  );
}

/** Size [width, height, depth] of an item's placeholder box, in room units (a licensed model is fitted into it). */
const SIZES: Record<string, readonly [number, number, number]> = {
  "welcome-rug": [2.4, 0.06, 1.8],
  "desk-lamp": [0.5, 1.1, 0.5],
  "card-shelf": [1.6, 0.9, 0.5],
  "light-stick-stand": [0.4, 1.2, 0.4],
  "poster-wall": [1.2, 1.6, 0.06],
  "reading-nook": [1.3, 0.8, 1.3],
};
const DEFAULT_SIZE = [0.9, 0.9, 0.9] as const;

export const itemSize = (slug: string): readonly [number, number, number] =>
  SIZES[slug] ?? DEFAULT_SIZE;

const PALETTE = [
  "#ff8cc0",
  "#8be8d4",
  "#b8c8ff",
  "#ffe66d",
  "#c9b6ff",
  "#ffb6d5",
  "#a8d8ff",
  "#e2c8b0",
] as const;

/** A stable pastel for an item's placeholder, from its slug (the same in the scene, the 2D plan and the PNG). */
export function itemColor(slug: string): string {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
