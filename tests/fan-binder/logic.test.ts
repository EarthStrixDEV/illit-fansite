import { describe, expect, it } from "vitest";
import {
  RequestTradeInput,
  SetCardInput,
  TradeCommandInput,
  applySlot,
  nextSlotState,
  rollbackSlot,
  safeHex,
  tallyBinder,
  tradeActions,
  tradeErrorMessage,
  type SlotState,
  type TradeView,
} from "@/lib/fan/binder-logic";
import { pickAlbumId } from "@/lib/fan/binder-queries";

describe("binder slot state", () => {
  it("cycles missing -> have -> want -> missing", () => {
    expect(nextSlotState("missing")).toBe("have");
    expect(nextSlotState("have")).toBe("want");
    expect(nextSlotState("want")).toBe("missing");
    let s: SlotState = "missing";
    for (let i = 0; i < 6; i++) s = nextSlotState(s);
    expect(s).toBe("missing");
  });

  it("tallies have / want / percent complete", () => {
    expect(tallyBinder([])).toEqual({ have: 0, want: 0, total: 0, pct: 0 });
    // the artboard's ten sample slots: 4 have, 3 want -> 40%
    const init: SlotState[] = [
      "have",
      "want",
      "have",
      "missing",
      "have",
      "missing",
      "want",
      "have",
      "missing",
      "want",
    ];
    expect(tallyBinder(init)).toEqual({ have: 4, want: 3, total: 10, pct: 40 });
    expect(tallyBinder(["have", "have", "have"]).pct).toBe(100);
    expect(tallyBinder(["want", "missing"]).pct).toBe(0);
    expect(tallyBinder(["have", "missing", "missing"]).pct).toBe(33);
  });
});

describe("optimistic slot updates", () => {
  const start = { a: "missing", b: "have" } as const;

  it("shows the tap at once and leaves the other slots alone", () => {
    const next = applySlot(start, "a", "have");
    expect(next).toEqual({ a: "have", b: "have" });
    expect(start.a).toBe("missing"); // the old map is not mutated
  });

  it("rolls a failed save back to the previous value", () => {
    const tapped = applySlot(start, "a", "have");
    expect(rollbackSlot(tapped, "a", "have", "missing")).toEqual(start);
  });

  it("does not undo a newer tap on the same slot", () => {
    // tap 1: missing -> have (fails later), tap 2: have -> want before the answer arrives
    const afterTap1 = applySlot(start, "a", "have");
    const afterTap2 = applySlot(afterTap1, "a", "want");
    expect(rollbackSlot(afterTap2, "a", "have", "missing")).toBe(afterTap2);
  });
});

describe("trade next steps", () => {
  const v = (o: Partial<TradeView>): TradeView => ({
    state: "pending",
    outgoing: true,
    shippedByMe: false,
    myRating: null,
    ...o,
  });
  it("pending: only the recipient accepts, either side can cancel", () => {
    expect(tradeActions(v({ outgoing: true }))).toEqual(["cancel"]);
    expect(tradeActions(v({ outgoing: false }))).toEqual(["accept", "cancel"]);
  });
  it("accepted: ship or cancel; shipped: only the receiver confirms; done: rate once", () => {
    expect(tradeActions(v({ state: "accepted" }))).toEqual(["ship", "cancel"]);
    expect(tradeActions(v({ state: "shipped", shippedByMe: true }))).toEqual(
      [],
    );
    expect(tradeActions(v({ state: "shipped" }))).toEqual(["receive"]);
    expect(tradeActions(v({ state: "done" }))).toEqual(["rate"]);
    expect(tradeActions(v({ state: "done", myRating: 5 }))).toEqual([]);
    expect(tradeActions(v({ state: "cancelled" }))).toEqual([]);
  });
});

describe("input validation", () => {
  const id = "0b8c6f0e-2d8e-4f6e-9c43-0a1b2c3d4e5f";
  it("accepts well-formed card and trade inputs and rejects the rest", () => {
    expect(
      SetCardInput.safeParse({ photocardId: id, state: "have" }).success,
    ).toBe(true);
    expect(
      SetCardInput.safeParse({ photocardId: "x", state: "have" }).success,
    ).toBe(false);
    expect(
      SetCardInput.safeParse({ photocardId: id, state: "owned" }).success,
    ).toBe(false);
    expect(
      RequestTradeInput.safeParse({
        partnerId: "u-bob",
        giveCardId: id,
        getCardId: id,
      }).success,
    ).toBe(true);
    expect(
      RequestTradeInput.safeParse({ partnerId: "u-bob", giveCardId: id })
        .success,
    ).toBe(false);
    expect(
      RequestTradeInput.safeParse({
        partnerId: "",
        giveCardId: id,
        getCardId: id,
      }).success,
    ).toBe(false);
  });
  it("needs a tracking number to ship and a 1-5 integer rating", () => {
    expect(
      TradeCommandInput.safeParse({ kind: "ship", trackingNo: "  " }).success,
    ).toBe(false);
    expect(
      TradeCommandInput.parse({ kind: "ship", trackingNo: " TH1 " }),
    ).toMatchObject({ trackingNo: "TH1" });
    expect(
      TradeCommandInput.safeParse({ kind: "ship", trackingNo: "x".repeat(61) })
        .success,
    ).toBe(false);
    expect(
      TradeCommandInput.safeParse({ kind: "rate", rating: 0 }).success,
    ).toBe(false);
    expect(
      TradeCommandInput.safeParse({ kind: "rate", rating: 6 }).success,
    ).toBe(false);
    expect(
      TradeCommandInput.safeParse({ kind: "rate", rating: 2.5 }).success,
    ).toBe(false);
    expect(
      TradeCommandInput.safeParse({ kind: "rate", rating: 5 }).success,
    ).toBe(true);
    expect(TradeCommandInput.safeParse({ kind: "refund" }).success).toBe(false);
  });
  it("maps database rule codes to friendly text", () => {
    expect(tradeErrorMessage("42501")).toMatch(/can't do that/);
    expect(tradeErrorMessage("23514")).toMatch(/isn't allowed/);
    expect(tradeErrorMessage(undefined)).toMatch(/went wrong/);
  });
  it("only lets a plain hex colour into a style attribute", () => {
    expect(safeHex("#FFB3D1", "#000000")).toBe("#FFB3D1");
    expect(safeHex("red; background:url(x)", "#000000")).toBe("#000000");
    expect(safeHex(null, "#123456")).toBe("#123456");
  });
});

describe("album choice", () => {
  const albums = [
    { id: "new", title: "New", cards: 3 },
    { id: "old", title: "Old", cards: 1 },
  ];
  it("takes the requested album when it has cards, else the latest one, else none", () => {
    expect(pickAlbumId(albums, "old")).toBe("old");
    expect(pickAlbumId(albums, "missing")).toBe("new");
    expect(pickAlbumId(albums, null)).toBe("new");
    expect(pickAlbumId([], "old")).toBeNull();
  });
});
