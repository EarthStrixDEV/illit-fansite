"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import {
  applySlot,
  nextSlotState,
  rollbackSlot,
  safeHex,
  tallyBinder,
  type BinderAlbum,
  type BinderApi,
  type BinderCard,
  type SlotMap,
  type SlotState,
  type TradePanelData,
} from "@/lib/fan/binder-logic";
import { TradePanel } from "./TradePanel";
import "@/styles/fan-binder.css";

export interface BinderBoardProps {
  albums: BinderAlbum[];
  albumId: string | null;
  cards: BinderCard[];
  initialTrades: TradePanelData;
  api: BinderApi;
  /** Where the album chips link to. The preview keeps its own query string. */
  albumHref?: (albumId: string) => string;
  /** Shown instead of the grid when the data could not be read (database down). */
  unavailable?: boolean;
}

const STATUS: Record<SlotState, string> = {
  missing: "Missing",
  have: "Have",
  want: "Want",
};
const TONE: Record<SlotState, ChipTone> = {
  missing: "white",
  have: "mint",
  want: "blush",
};

/**
 * Binder grid with optimistic slots (tap: missing -> have -> want -> missing), the counters and the trade panel.
 * The page keys it by album, so each album starts from its own server data.
 */
export function BinderBoard({
  albums,
  albumId,
  cards,
  initialTrades,
  api,
  albumHref = (id) => `/fan/binder?album=${id}`,
  unavailable = false,
}: BinderBoardProps) {
  const [states, setStates] = useState<SlotMap>(() =>
    Object.fromEntries(cards.map((c) => [c.id, c.state])),
  );
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<TradePanelData>(initialTrades);
  const [panelError, setPanelError] = useState<string | null>(null);
  // Saves of one card run one after another, so a quick double tap cannot land out of order.
  const queue = useRef(new Map<string, Promise<void>>());
  // Only the newest trade refresh may write: an older answer is dropped.
  const refreshRun = useRef(0);

  const tally = tallyBinder(cards.map((c) => states[c.id] ?? c.state));

  const refreshTrades = async () => {
    const run = ++refreshRun.current;
    const res = await api.loadTrades(albumId);
    if (run !== refreshRun.current) return;
    if (res.ok) {
      setPanel(res.data);
      setPanelError(null);
    } else {
      setPanelError(res.error);
    }
  };

  const tap = (card: BinderCard) => {
    const prev = states[card.id] ?? card.state;
    const next = nextSlotState(prev);
    setError(null);
    setStates((cur) => applySlot(cur, card.id, next));
    const job = (queue.current.get(card.id) ?? Promise.resolve())
      .then(() => api.setCard(card.id, next))
      .then((res) => {
        if (res.ok) {
          // Matches depend on what the fan has and wants.
          void refreshTrades();
          return;
        }
        setStates((cur) => rollbackSlot(cur, card.id, next, prev));
        setError(res.error);
      });
    queue.current.set(card.id, job);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 pt-10 pb-24 sm:px-6 sm:pt-12">
      <div className="flex flex-col gap-7">
        <div className="fan-binder-head">
          <div className="flex flex-col gap-2">
            <Link href="/fan" className="fan-binder-back">
              ← GLLIT hub
            </Link>
            <span className="fan-binder-lbl text-pop-ink">
              Collect · photocard binder
            </span>
            <h1 className="font-display text-[clamp(32px,5vw,48px)] leading-[1.05] font-bold tracking-[-0.02em]">
              Your binder, without the spreadsheet
            </h1>
            <p className="text-[15px] text-muted">
              Tap a slot to switch it: missing → have → want.
            </p>
          </div>
          <div className="fan-binder-tallies" aria-live="polite">
            <Tally label="Have" value={String(tally.have)} tone="have" />
            <Tally label="Want" value={String(tally.want)} tone="want" />
            <Tally label="Complete" value={`${tally.pct}%`} />
          </div>
        </div>

        <nav className="fan-binder-sets" aria-label="Card sets">
          <span className="fan-binder-lbl mr-1">Set</span>
          {albums.map((a) => (
            <Link
              key={a.id}
              href={albumHref(a.id)}
              className="fan-binder-set"
              aria-current={a.id === albumId ? "page" : undefined}
            >
              {a.title} · {a.cards} cards
            </Link>
          ))}
        </nav>

        {error && (
          <p className="fan-binder-error" role="alert">
            {error}
          </p>
        )}

        <div className="fan-binder-layout">
          {unavailable ? (
            <section className="sticker-card fan-binder-pad fan-binder-empty">
              <span className="fan-binder-lbl">Not available</span>
              <p className="m-0 text-[15px] text-muted">
                Your binder could not be loaded right now. Try again in a
                moment.
              </p>
            </section>
          ) : cards.length === 0 ? (
            <section className="sticker-card fan-binder-pad fan-binder-empty">
              <span className="fan-binder-lbl">No cards yet</span>
              <p className="m-0 text-[15px] text-muted">
                No photocard sets are published yet. Check back after the next
                card list is added.
              </p>
            </section>
          ) : (
            <section
              className="sticker-card fan-binder-board"
              aria-label="Photocard slots"
            >
              {cards.map((c) => {
                const st = states[c.id] ?? c.state;
                return (
                  <button
                    key={c.id}
                    type="button"
                    className="fan-binder-slot"
                    onClick={() => tap(c)}
                    aria-label={`${c.memberName} version ${c.version}, ${st}`}
                  >
                    <span
                      className="fan-binder-face"
                      data-state={st}
                      style={
                        {
                          "--m": safeHex(c.color, "#ffb3d1"),
                        } as React.CSSProperties
                      }
                    >
                      {c.image && (
                        <Image
                          src={c.image.url}
                          alt=""
                          fill
                          sizes="(max-width: 640px) 45vw, 180px"
                          className="fan-binder-img"
                        />
                      )}
                      <Chip tone={TONE[st]} className="fan-binder-badge">
                        {STATUS[st]}
                      </Chip>
                      <span className="fan-binder-name">{c.memberName}</span>
                    </span>
                    <span className="fan-binder-ver">
                      Ver. {c.version}
                      {c.image?.credit ? ` · ${c.image.credit}` : ""}
                    </span>
                  </button>
                );
              })}
            </section>
          )}

          <TradePanel
            data={panel}
            api={api}
            error={panelError}
            onChanged={refreshTrades}
          />
        </div>
      </div>
    </div>
  );
}

function Tally({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "have" | "want";
}) {
  return (
    <div className="sticker-card fan-binder-tally">
      <span className="fan-binder-lbl">{label}</span>
      <span className="fan-binder-tally-num" data-tone={tone}>
        {value}
      </span>
    </div>
  );
}
