import { describe, expect, it } from "vitest";
import {
  Placement,
  ROOM_HALF,
  ROOM_HEIGHT,
  UnlockRuleSchema,
  defaultPlacement,
  itemColor,
  itemSize,
  placedItems,
  restoreItem,
  ruleProgress,
  ruleText,
  splitInventory,
  togglePlacement,
  type RoomItem,
} from "@/lib/fan/room-rules";

const rule = { kind: "login", count: 1 } as const;
const item = (over: Partial<RoomItem> & { id: string }): RoomItem => ({
  slug: "x",
  name: "X",
  rule,
  modelUrl: null,
  unlocked: true,
  placed: false,
  placement: null,
  ...over,
});

describe("Placement", () => {
  it("accepts a spot inside the room, on the walls' edge included", () => {
    expect(
      Placement.safeParse({ x: -ROOM_HALF, y: 0, z: ROOM_HALF, rot: 360 })
        .success,
    ).toBe(true);
    expect(
      Placement.safeParse({ x: 0, y: ROOM_HEIGHT, z: 0, rot: -360 }).success,
    ).toBe(true);
  });

  it.each([
    { x: ROOM_HALF + 0.01, y: 0, z: 0, rot: 0 },
    { x: 0, y: -0.01, z: 0, rot: 0 },
    { x: 0, y: ROOM_HEIGHT + 1, z: 0, rot: 0 },
    { x: 0, y: 0, z: -ROOM_HALF - 1, rot: 0 },
    { x: 0, y: 0, z: 0, rot: 361 },
    { x: Number.NaN, y: 0, z: 0, rot: 0 },
    { x: Number.POSITIVE_INFINITY, y: 0, z: 0, rot: 0 },
    { x: "1", y: 0, z: 0, rot: 0 },
    { x: 0, y: 0, z: 0 },
    null,
  ])("rejects %j", (bad) => {
    expect(Placement.safeParse(bad).success).toBe(false);
  });

  it("every default spot is a valid placement", () => {
    for (const slug of [
      "welcome-rug",
      "desk-lamp",
      "card-shelf",
      "light-stick-stand",
      "poster-wall",
      "reading-nook",
      "something-new",
    ])
      for (let slot = 0; slot < 12; slot++)
        expect(Placement.safeParse(defaultPlacement(slug, slot)).success).toBe(
          true,
        );
  });
});

describe("unlock rules", () => {
  it("reads the rule as the database stores it, count as number or numeric string", () => {
    expect(UnlockRuleSchema.parse({ kind: "login", count: "3" })).toEqual({
      kind: "login",
      count: 3,
    });
    expect(
      UnlockRuleSchema.safeParse({ kind: "login", count: 0 }).success,
    ).toBe(false);
    expect(UnlockRuleSchema.safeParse({ kind: "nope", count: 1 }).success).toBe(
      false,
    );
  });

  it("says each rule in words, singular and plural", () => {
    expect(ruleText({ kind: "login", count: 1 })).toBe("Log in once");
    expect(ruleText({ kind: "login", count: 7 })).toBe(
      "Log in on 7 different days",
    );
    expect(ruleText({ kind: "card", count: 1 })).toBe(
      "Collect 1 photocard in your binder",
    );
    expect(ruleText({ kind: "card", count: 8 })).toBe(
      "Collect 8 photocards in your binder",
    );
    expect(ruleText({ kind: "live_attend", count: 1 })).toBe(
      "Join a live waiting room",
    );
    expect(ruleText({ kind: "live_attend", count: 3 })).toBe(
      "Join 3 live waiting rooms",
    );
    expect(ruleText({ kind: "mission", count: 2 })).toBe(
      "Complete 2 fandom missions",
    );
    expect(ruleText({ kind: "stream_log", count: 60 })).toBe(
      "Log 60 streaming minutes",
    );
  });

  it("counts progress against the same totals the database sums, never above the goal", () => {
    expect(ruleProgress({ kind: "login", count: 3 }, { login: 2 })).toEqual({
      have: 2,
      need: 3,
    });
    expect(ruleProgress({ kind: "login", count: 3 }, { login: 9 })).toEqual({
      have: 3,
      need: 3,
    });
    expect(ruleProgress({ kind: "card", count: 3 }, { login: 9 })).toEqual({
      have: 0,
      need: 3,
    });
  });
});

describe("togglePlacement", () => {
  const rug = item({ id: "rug", slug: "welcome-rug" });

  it("places an unlocked item on its default spot and asks the server to save it", () => {
    const out = togglePlacement([rug], "rug");
    expect(out?.items[0].placed).toBe(true);
    expect(out?.change).toEqual({
      placed: true,
      placement: defaultPlacement("welcome-rug", 0),
    });
  });

  it("removing keeps the stored spot locally and sends none to the server", () => {
    const placed = item({
      id: "rug",
      placed: true,
      placement: { x: 1, y: 0, z: 2, rot: 90 },
    });
    const out = togglePlacement([placed], "rug");
    expect(out?.items[0]).toMatchObject({
      placed: false,
      placement: { x: 1, y: 0, z: 2, rot: 90 },
    });
    expect(out?.change).toEqual({ placed: false, placement: null });
  });

  it("placing again returns the item to the same spot", () => {
    const spot = { x: 1, y: 0, z: 2, rot: 90 };
    const removed = item({ id: "rug", placed: false, placement: spot });
    expect(togglePlacement([removed], "rug")?.change.placement).toEqual(spot);
  });

  it("gives items without a known spot free grid slots, by how many are already placed", () => {
    const a = item({
      id: "a",
      slug: "new-a",
      placed: true,
      placement: defaultPlacement("new-a", 0),
    });
    const b = item({ id: "b", slug: "new-b" });
    expect(togglePlacement([a, b], "b")?.change.placement).toEqual(
      defaultPlacement("new-b", 1),
    );
  });

  it("refuses a locked or unknown item and leaves the list alone", () => {
    const locked = item({ id: "l", unlocked: false });
    expect(togglePlacement([locked], "l")).toBeNull();
    expect(togglePlacement([rug], "missing")).toBeNull();
    expect(rug.placed).toBe(false);
  });

  it("a refused save is rolled back for that item only", () => {
    const a = item({ id: "a" });
    const b = item({ id: "b" });
    const toggled = togglePlacement([a, b], "a")!.items;
    const andB = togglePlacement(toggled, "b")!.items;
    const rolledBack = restoreItem(andB, a);
    expect(rolledBack.find((i) => i.id === "a")).toEqual(a);
    expect(rolledBack.find((i) => i.id === "b")?.placed).toBe(true);
  });
});

describe("inventory", () => {
  const list = [
    item({ id: "1", placed: true, placement: defaultPlacement("x", 0) }),
    item({ id: "2" }),
    item({ id: "3", unlocked: false }),
  ];

  it("splits owned from locked and counts what is in the room", () => {
    const s = splitInventory(list);
    expect(s.owned.map((i) => i.id)).toEqual(["1", "2"]);
    expect(s.locked.map((i) => i.id)).toEqual(["3"]);
    expect(s.placedCount).toBe(1);
  });

  it("draws only unlocked, placed items with a spot", () => {
    const stray = item({ id: "4", placed: true, placement: null });
    const lockedPlaced = item({
      id: "5",
      unlocked: false,
      placed: true,
      placement: defaultPlacement("x", 0),
    });
    expect(
      placedItems([...list, stray, lockedPlaced]).map((i) => i.id),
    ).toEqual(["1"]);
  });
});

describe("placeholders", () => {
  it("has a size for known and unknown slugs, and a stable color per slug", () => {
    expect(itemSize("welcome-rug")[1]).toBeLessThan(0.2);
    expect(itemSize("unknown")).toEqual([0.9, 0.9, 0.9]);
    expect(itemColor("desk-lamp")).toBe(itemColor("desk-lamp"));
    expect(itemColor("desk-lamp")).toMatch(/^#[0-9a-f]{6}$/);
  });
});
