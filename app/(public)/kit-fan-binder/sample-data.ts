import type {
  ActionResult,
  BinderAlbum,
  BinderApi,
  BinderCard,
  MyTrade,
  SlotState,
  TradeMatch,
  TradePanelData,
} from "@/lib/fan/binder-logic";

/** Generic sample data: five placeholder members x two versions. Nothing here says anything about the real group. */
const MEMBERS: [string, string][] = [
  ["Sample A", "#FFB3D1"],
  ["Sample B", "#B8C8FF"],
  ["Sample C", "#FFD9A8"],
  ["Sample D", "#A8EBD9"],
  ["Sample E", "#E0C4FF"],
];
const INITIAL: SlotState[] = [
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

export const SAMPLE_ALBUMS: BinderAlbum[] = [
  {
    id: "00000000-0000-4000-8000-0000000000a1",
    title: "Sample EP One",
    cards: 10,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a2",
    title: "Sample EP Two",
    cards: 10,
  },
];

export function sampleCards(): BinderCard[] {
  return INITIAL.map((state, i) => ({
    id: `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`,
    memberName: MEMBERS[i % 5][0],
    color: MEMBERS[i % 5][1],
    version: i < 5 ? "A" : "B",
    state,
    image: null,
  }));
}

export interface PreviewOptions {
  empty: boolean;
  /** The first card save fails once (shows the rollback), the retry works. */
  failSave: boolean;
  /** Start with no matches and no trades. */
  noTrades: boolean;
  album: string;
}

const lbl = (c: { memberName: string; version: string }) =>
  `${c.memberName} ver. ${c.version}`;

const ID = (n: number) =>
  `00000000-0000-4000-8000-0000000002${String(n).padStart(2, "0")}`;

export function sampleCardsFor(options: PreviewOptions): BinderCard[] {
  return options.empty ? [] : sampleCards();
}

export function sampleTrades(options: PreviewOptions): TradePanelData {
  if (options.noTrades || options.empty) return { matches: [], trades: [] };
  const cards = sampleCards();
  const matches: TradeMatch[] = [
    {
      partnerId: "fan-1",
      partnerName: "Fan 1",
      give: cards[0],
      get: cards[3],
      options: 2,
    },
    {
      partnerId: "fan-2",
      partnerName: "Fan 2",
      give: cards[2],
      get: cards[5],
      options: 1,
    },
    {
      partnerId: "fan-3",
      partnerName: "Fan 3",
      give: cards[4],
      get: cards[8],
      options: 1,
    },
  ];
  const base = {
    trackingNo: null,
    theirRating: null,
    createdAt: "2026-01-01T00:00:00Z",
  };
  const trades: MyTrade[] = [
    {
      ...base,
      id: ID(1),
      state: "pending",
      outgoing: false,
      partnerName: "Fan 4",
      give: lbl(cards[0]),
      get: lbl(cards[6]),
      shippedByMe: false,
      myRating: null,
    },
    {
      ...base,
      id: ID(2),
      state: "accepted",
      outgoing: true,
      partnerName: "Fan 5",
      give: lbl(cards[2]),
      get: lbl(cards[1]),
      shippedByMe: false,
      myRating: null,
    },
    {
      ...base,
      id: ID(3),
      state: "shipped",
      outgoing: false,
      partnerName: "Fan 6",
      trackingNo: "SAMPLE123",
      give: lbl(cards[4]),
      get: lbl(cards[9]),
      shippedByMe: false,
      myRating: null,
    },
    {
      ...base,
      id: ID(4),
      state: "done",
      outgoing: true,
      partnerName: "Fan 7",
      give: lbl(cards[7]),
      get: lbl(cards[8]),
      shippedByMe: true,
      myRating: null,
    },
  ];
  return { matches, trades };
}

/** An in-memory stand-in for /api/fan/binder and /api/fan/trades: the rules of the trade guard, no database. */
export function sampleApi(options: PreviewOptions): BinderApi {
  let data = sampleTrades(options);
  let failNext = options.failSave;
  const ok: ActionResult = { ok: true };
  const delay = () => new Promise((r) => setTimeout(r, 250));

  return {
    async setCard() {
      await delay();
      if (failNext) {
        failNext = false;
        return { ok: false, error: "Could not save. Try again." };
      }
      return ok;
    },
    async loadTrades() {
      await delay();
      return { ok: true, data };
    },
    async requestTrade(t) {
      await delay();
      const m = data.matches.find(
        (x) =>
          x.partnerId === t.partnerId &&
          x.give.id === t.giveCardId &&
          x.get.id === t.getCardId,
      );
      if (!m) return { ok: false, error: "This match is no longer available." };
      data = {
        matches: data.matches.filter((x) => x !== m),
        trades: [
          {
            id: ID(50 + data.trades.length),
            state: "pending",
            outgoing: true,
            partnerName: m.partnerName,
            give: lbl(m.give),
            get: lbl(m.get),
            trackingNo: null,
            shippedByMe: false,
            myRating: null,
            theirRating: null,
            createdAt: "2026-01-02T00:00:00Z",
          },
          ...data.trades,
        ],
      };
      return ok;
    },
    async tradeCommand(id, c) {
      await delay();
      const t = data.trades.find((x) => x.id === id);
      if (!t)
        return {
          ok: false,
          error: "This trade changed. Refresh and try again.",
        };
      const set = (patch: Partial<MyTrade>) => {
        data = {
          ...data,
          trades: data.trades.map((x) =>
            x.id === id ? { ...x, ...patch } : x,
          ),
        };
      };
      switch (c.kind) {
        case "accept":
          set({ state: "accepted" });
          break;
        case "cancel":
          data = { ...data, trades: data.trades.filter((x) => x.id !== id) };
          break;
        case "ship":
          set({
            state: "shipped",
            trackingNo: c.trackingNo,
            shippedByMe: true,
          });
          break;
        case "receive":
          set({ state: "done" });
          break;
        case "rate":
          set({ myRating: c.rating });
          break;
      }
      return ok;
    },
  };
}
