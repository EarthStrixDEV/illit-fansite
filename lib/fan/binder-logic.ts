import { z } from "zod";

// Pure binder / trade logic shared by the routes, the queries and the UI. No server-only imports, so it is unit-tested
// directly and the client components can use it.

export type SlotState = "missing" | "have" | "want";
export type TradeState =
  "pending" | "accepted" | "shipped" | "done" | "cancelled";

const NEXT: Record<SlotState, SlotState> = {
  missing: "have",
  have: "want",
  want: "missing",
};
/** Tap order from the artboard: missing -> have -> want -> missing. */
export const nextSlotState = (s: SlotState): SlotState => NEXT[s];

export interface BinderTally {
  have: number;
  want: number;
  total: number;
  pct: number;
}
/** Counters under the title. `pct` = share of the set that is `have`, a whole percent (0 for an empty set). */
export function tallyBinder(states: readonly SlotState[]): BinderTally {
  const have = states.filter((s) => s === "have").length;
  const want = states.filter((s) => s === "want").length;
  const total = states.length;
  return {
    have,
    want,
    total,
    pct: total === 0 ? 0 : Math.round((have / total) * 100),
  };
}

/** Slot states by photocard id. */
export type SlotMap = Readonly<Record<string, SlotState>>;

/** Optimistic tap: the slot shows `next` straight away. */
export function applySlot(
  states: SlotMap,
  id: string,
  next: SlotState,
): SlotMap {
  return { ...states, [id]: next };
}

/**
 * Rollback after a failed save. Only this slot is restored, and only if it still shows the value that failed:
 * a slot tapped again meanwhile keeps the newer tap (its own save decides what happens next).
 */
export function rollbackSlot(
  states: SlotMap,
  id: string,
  failed: SlotState,
  prev: SlotState,
): SlotMap {
  return states[id] === failed ? { ...states, [id]: prev } : states;
}

export type TradeActionKind = "accept" | "cancel" | "ship" | "receive" | "rate";
export interface TradeView {
  state: TradeState;
  /** the viewer sent the request */
  outgoing: boolean;
  /** the viewer is the one who marked it shipped */
  shippedByMe: boolean;
  myRating: number | null;
}

/**
 * What the viewer can do next on a trade. Mirrors app.trade_state_guard (the database is the authority; this only
 * decides which buttons to show): only the recipient accepts, either side cancels before shipping or ships with a
 * tracking number, the OTHER party confirms delivery, and each side rates once after `done`.
 */
export function tradeActions(t: TradeView): TradeActionKind[] {
  switch (t.state) {
    case "pending":
      return t.outgoing ? ["cancel"] : ["accept", "cancel"];
    case "accepted":
      return ["ship", "cancel"];
    case "shipped":
      return t.shippedByMe ? [] : ["receive"];
    case "done":
      return t.myRating === null ? ["rate"] : [];
    default:
      return [];
  }
}

export const TRADE_STATE_LABEL: Record<TradeState, string> = {
  pending: "Pending",
  accepted: "Accepted",
  shipped: "Shipped",
  done: "Done",
  cancelled: "Cancelled",
};

const Uuid = z.guid();
export const SetCardInput = z.object({
  photocardId: Uuid,
  state: z.enum(["missing", "have", "want"]),
});
export const RequestTradeInput = z.object({
  partnerId: z.string().min(1).max(200),
  giveCardId: Uuid,
  getCardId: Uuid,
});
export const TradeCommandInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("accept") }),
  z.object({ kind: z.literal("cancel") }),
  z.object({
    kind: z.literal("ship"),
    trackingNo: z.string().trim().min(1, "Enter the tracking number").max(60),
  }),
  z.object({ kind: z.literal("receive") }),
  z.object({
    kind: z.literal("rate"),
    rating: z.number().int().min(1).max(5),
  }),
]);
export type TradeCommand = z.infer<typeof TradeCommandInput>;
export const TradeIdInput = Uuid;

/** Friendly text for the database's trade rule errors (42501 = not allowed for this person, 23514 = illegal step). */
export function tradeErrorMessage(code: unknown): string {
  if (code === "42501") return "You can't do that on this trade.";
  if (code === "23514") return "That step isn't allowed right now.";
  return "Something went wrong. Try again.";
}

// ---- shapes shared by the queries, the routes and the components ----

export interface BinderAlbum {
  id: string;
  title: string;
  cards: number;
}
export interface BinderCard {
  id: string;
  memberName: string;
  /** Member color for the gradient face (hex), null when unknown. */
  color: string | null;
  version: string;
  state: SlotState;
  /** Licensed image (media row visible through RLS), else null and the face is the gradient. */
  image: { url: string; alt: string | null; credit: string } | null;
}
export interface CardLabel {
  id: string;
  memberName: string;
  version: string;
}
/** The partner has `get` and wants `give` (which the viewer has). `options` = how many swaps that partner could do. */
export interface TradeMatch {
  partnerId: string;
  partnerName: string;
  give: CardLabel;
  get: CardLabel;
  options: number;
}
export interface MyTrade {
  id: string;
  state: TradeState;
  outgoing: boolean;
  partnerName: string;
  give: string;
  get: string;
  trackingNo: string | null;
  shippedByMe: boolean;
  myRating: number | null;
  theirRating: number | null;
  createdAt: string;
}
export interface TradePanelData {
  matches: TradeMatch[];
  trades: MyTrade[];
}

export type ActionResult = { ok: true } | { ok: false; error: string };

/** The calls the board makes. The page passes the real fetch client, /kit-fan-binder passes an in-memory one. */
export interface BinderApi {
  setCard(photocardId: string, state: SlotState): Promise<ActionResult>;
  loadTrades(
    albumId: string | null,
  ): Promise<{ ok: true; data: TradePanelData } | { ok: false; error: string }>;
  requestTrade(t: {
    partnerId: string;
    giveCardId: string;
    getCardId: string;
  }): Promise<ActionResult>;
  tradeCommand(id: string, c: TradeCommand): Promise<ActionResult>;
}

/** Hex colour that is safe to put in a style attribute. */
export function safeHex(v: string | null | undefined, fallback: string) {
  return v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;
}
