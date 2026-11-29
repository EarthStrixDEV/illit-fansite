"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import {
  TRADE_STATE_LABEL,
  tradeActions,
  type BinderApi,
  type MyTrade,
  type TradeCommand,
  type TradeMatch,
  type TradePanelData,
  type TradeState,
} from "@/lib/fan/binder-logic";

const STATE_TONE: Record<TradeState, ChipTone> = {
  pending: "butter",
  accepted: "sky",
  shipped: "sky",
  done: "mint",
  cancelled: "past",
};

const label = (c: { memberName: string; version: string }) =>
  `${c.memberName} ver. ${c.version}`;

/** Trade matches (send a request), the safe-trading note and "My trades" (accept, ship, confirm, rate). */
export function TradePanel({
  data,
  api,
  error,
  onChanged,
}: {
  data: TradePanelData;
  api: BinderApi;
  /** Set when the last refresh of the matches / trades failed. */
  error: string | null;
  /** Called after a successful write so the board reloads the panel. */
  onChanged: () => Promise<void>;
}) {
  // One write at a time per row (a match key or a trade id), so a double click cannot send twice.
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);

  const run = async (
    key: string,
    call: () => Promise<{ ok: true } | { ok: false; error: string }>,
    done: string,
  ) => {
    if (busy) return;
    setBusy(key);
    setMessage(null);
    const res = await call();
    if (res.ok) {
      setMessage({ tone: "ok", text: done });
    } else {
      setMessage({ tone: "error", text: res.error });
    }
    // Reload either way: a failure often means the trade changed on the other side.
    await onChanged();
    setBusy(null);
  };

  const request = (m: TradeMatch) =>
    run(
      matchKey(m),
      () =>
        api.requestTrade({
          partnerId: m.partnerId,
          giveCardId: m.give.id,
          getCardId: m.get.id,
        }),
      "Trade request sent.",
    );

  const command = (t: MyTrade, c: TradeCommand, done: string) =>
    run(t.id, () => api.tradeCommand(t.id, c), done);

  return (
    <aside className="fan-binder-aside" aria-label="Trades">
      <section className="sticker-card fan-binder-pad fan-binder-stack">
        <div className="fan-binder-row">
          <span className="fan-binder-lbl">Trade matches</span>
          <Chip tone={data.matches.length > 0 ? "mint" : "white"}>
            {data.matches.length > 0
              ? `${data.matches.length} found`
              : "None yet"}
          </Chip>
        </div>
        {data.matches.length === 0 && (
          <p className="fan-binder-note">
            Mark the cards you have and the ones you want. When another fan has
            a card you want and wants one you have, they show up here.
          </p>
        )}
        {data.matches.map((m) => (
          <div key={matchKey(m)} className="fan-binder-match">
            <span className="font-semibold">@{m.partnerName}</span>
            <span className="fan-binder-note">
              Has <b className="fan-binder-have">{label(m.get)}</b> · wants{" "}
              <b className="fan-binder-want">{label(m.give)}</b>, which you have
              {m.options > 1 ? ` (+${m.options - 1} more swaps)` : ""}
            </span>
            <Button
              variant="secondary"
              className="fan-binder-small"
              loading={busy === matchKey(m)}
              disabled={busy !== null}
              onClick={() => void request(m)}
            >
              Send trade request
            </Button>
          </div>
        ))}
      </section>

      <section className="sticker-card fan-binder-pad fan-binder-stack">
        <span className="fan-binder-lbl">My trades</span>
        {data.trades.length === 0 && (
          <p className="fan-binder-note">
            No trades yet. Requests you send or receive appear here.
          </p>
        )}
        {data.trades.map((t) => (
          <TradeCard
            key={t.id}
            trade={t}
            busy={busy}
            onCommand={(c, done) => void command(t, c, done)}
          />
        ))}
        {message && (
          <p
            className={
              message.tone === "ok" ? "fan-binder-ok" : "fan-binder-error"
            }
            role={message.tone === "ok" ? "status" : "alert"}
          >
            {message.text}
          </p>
        )}
        {error && (
          <p className="fan-binder-error" role="alert">
            {error}
          </p>
        )}
      </section>

      <section className="fan-binder-safe">
        <span className="fan-binder-lbl">Safe trading</span>
        <span>
          Trade ratings, tracked shipping, and meet-ups at public spots only.
          Never send money outside the platform. There are no payments here:
          cards are swapped one for one.
        </span>
      </section>
    </aside>
  );
}

const matchKey = (m: TradeMatch) => `${m.partnerId}:${m.give.id}:${m.get.id}`;

function TradeCard({
  trade: t,
  busy,
  onCommand,
}: {
  trade: MyTrade;
  busy: string | null;
  onCommand: (c: TradeCommand, done: string) => void;
}) {
  const [tracking, setTracking] = useState("");
  const [shipping, setShipping] = useState(false);
  const actions = tradeActions(t);
  const locked = busy !== null;
  const mine = busy === t.id;

  return (
    <div className="fan-binder-trade">
      <div className="fan-binder-row">
        <span className="font-semibold">@{t.partnerName}</span>
        <Chip tone={STATE_TONE[t.state]}>{TRADE_STATE_LABEL[t.state]}</Chip>
      </div>
      <span className="fan-binder-note">
        {t.outgoing ? "You sent" : "They sent"}: you give{" "}
        <b className="fan-binder-want">{t.give}</b> · you get{" "}
        <b className="fan-binder-have">{t.get}</b>
      </span>
      {t.trackingNo && (
        <span className="fan-binder-note">Tracking: {t.trackingNo}</span>
      )}
      {t.state === "done" && (
        <span className="fan-binder-note">
          Your rating: {t.myRating ?? "not yet"} · their rating:{" "}
          {t.theirRating ?? "not yet"}
        </span>
      )}

      {shipping && actions.includes("ship") ? (
        <form
          className="fan-binder-ship"
          onSubmit={(e) => {
            e.preventDefault();
            const no = tracking.trim();
            if (!no) return;
            onCommand({ kind: "ship", trackingNo: no }, "Marked as shipped.");
            setShipping(false);
          }}
        >
          <label className="fan-binder-note" htmlFor={`track-${t.id}`}>
            Tracking number
          </label>
          <input
            id={`track-${t.id}`}
            className="fan-binder-input"
            value={tracking}
            maxLength={60}
            onChange={(e) => setTracking(e.target.value)}
            autoComplete="off"
            required
          />
          <div className="fan-binder-actions">
            <Button
              type="submit"
              className="fan-binder-small"
              loading={mine}
              disabled={locked || tracking.trim() === ""}
            >
              Mark shipped
            </Button>
            <Button
              variant="secondary"
              className="fan-binder-small"
              disabled={locked}
              onClick={() => setShipping(false)}
            >
              Back
            </Button>
          </div>
        </form>
      ) : (
        <div className="fan-binder-actions">
          {actions.includes("accept") && (
            <Button
              className="fan-binder-small"
              loading={mine}
              disabled={locked}
              onClick={() => onCommand({ kind: "accept" }, "Trade accepted.")}
            >
              Accept
            </Button>
          )}
          {actions.includes("ship") && (
            <Button
              className="fan-binder-small"
              disabled={locked}
              onClick={() => setShipping(true)}
            >
              I shipped it
            </Button>
          )}
          {actions.includes("receive") && (
            <Button
              className="fan-binder-small"
              loading={mine}
              disabled={locked}
              onClick={() =>
                onCommand({ kind: "receive" }, "Thanks for confirming.")
              }
            >
              I received it
            </Button>
          )}
          {actions.includes("cancel") && (
            <Button
              variant="secondary"
              className="fan-binder-small"
              loading={mine}
              disabled={locked}
              onClick={() => onCommand({ kind: "cancel" }, "Trade cancelled.")}
            >
              Cancel
            </Button>
          )}
          {actions.includes("rate") && (
            <div
              className="fan-binder-rate"
              role="group"
              aria-label="Rate this trade from 1 to 5"
            >
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className="fan-binder-star"
                  disabled={locked}
                  aria-label={`Rate ${n} out of 5`}
                  onClick={() =>
                    onCommand({ kind: "rate", rating: n }, "Thanks for rating.")
                  }
                >
                  {n}★
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
