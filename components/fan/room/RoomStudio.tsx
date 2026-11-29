"use client";

import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { cx } from "@/lib/cx";
import type { ActivityKind } from "@/lib/fan/activity";
import { saveItemPlacement } from "@/lib/fan/room-client";
import {
  placedItems,
  restoreItem,
  ruleProgress,
  ruleText,
  splitInventory,
  togglePlacement,
  type RoomItem,
} from "@/lib/fan/room-rules";
import "@/styles/fan-room.css";
import { drawPlanPng } from "./exportPlanPng";
import { RoomStage } from "./RoomStage";

/**
 * The room and its inventory. The inventory lists every published item: the ones the fan unlocked are buttons that put
 * the item in the room or back; the locked ones show the rule in words and how far the fan is. A change shows at once and
 * is rolled back, with a message, if the server refuses it. `preview` keeps everything local (the kit page has no session).
 */
export function RoomStudio({
  initialItems,
  totals,
  preview = false,
}: {
  initialItems: readonly RoomItem[];
  totals: Partial<Record<ActivityKind, number>>;
  preview?: boolean;
}) {
  const [items, setItems] = useState<RoomItem[]>([...initialItems]);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  const snapshot = useRef<(() => string | null) | null>(null);
  const registerSnapshot = useCallback((snap: (() => string | null) | null) => {
    snapshot.current = snap;
  }, []);

  const { owned, locked, placedCount } = splitInventory(items);
  const inRoom = placedItems(items);

  async function toggle(id: string) {
    if (pending.has(id)) return;
    const before = items.find((i) => i.id === id);
    const next = togglePlacement(items, id);
    if (!before || !next) return;
    setNote(null);
    setItems(next.items);
    setPending((p) => new Set(p).add(id));
    const result = preview
      ? { ok: true as const }
      : await saveItemPlacement(id, next.change);
    setPending((p) => {
      const rest = new Set(p);
      rest.delete(id);
      return rest;
    });
    if (!result.ok) {
      setItems((cur) => restoreItem(cur, before));
      setNote(result.message);
    }
  }

  function share() {
    const url = snapshot.current?.() ?? drawPlanPng(inRoom);
    if (!url) {
      setNote("The picture could not be made. Try again.");
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-gllit-room.png";
    link.click();
    setNote(null);
  }

  const described = inRoom.length
    ? `Your room with ${inRoom.map((i) => i.name).join(", ")}.`
    : "Your room is empty. Place an item from the inventory.";

  return (
    <div className="flex flex-wrap items-start gap-6">
      <section
        className="fan-room-stage box-border flex min-w-0 flex-[2_1_560px] flex-col justify-center rounded-[32px] p-4 sm:p-8"
        aria-label="Your room"
      >
        <p className="sr-only" aria-live="polite">
          {described}
        </p>
        <div aria-hidden="true">
          <RoomStage items={inRoom} registerSnapshot={registerSnapshot} />
        </div>
      </section>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
        <section className="flex flex-col gap-2.5 rounded-[22px] bg-surface p-6 shadow-sticker">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold tracking-[0.08em] text-muted uppercase">
              Inventory
            </h2>
            <Chip tone="blush">{placedCount} placed</Chip>
          </div>
          {owned.length === 0 ? (
            <p className="text-sm leading-relaxed text-muted">
              Nothing unlocked yet. Items are earned: the locked ones below say
              how.
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {owned.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => toggle(item.id)}
                    disabled={pending.has(item.id)}
                    aria-pressed={item.placed}
                    aria-label={`${item.name}: ${item.placed ? "remove from room" : "place in room"}`}
                    className={cx(
                      "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-[14px] border border-line px-3 py-2 text-left transition-colors disabled:cursor-wait disabled:opacity-70",
                      // The blush fill stays light in dark mode, so a placed item uses fixed dark text.
                      item.placed
                        ? "bg-blush text-[#1e1b3a]"
                        : "bg-surface text-ink",
                    )}
                  >
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-semibold">{item.name}</span>
                      <span
                        className={cx(
                          "text-xs",
                          item.placed ? "text-[#5e5a78]" : "text-muted",
                        )}
                      >
                        {ruleText(item.rule)}
                      </span>
                    </span>
                    <Chip tone={item.placed ? "mint" : "white"}>
                      {item.placed ? "In room" : "Place"}
                    </Chip>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p role="status" className="min-h-5 text-sm text-pop-ink">
            {note}
          </p>
        </section>

        <section className="flex flex-col gap-2.5 rounded-[22px] bg-[#1e1b3a] p-6 text-white shadow-sticker">
          <h2 className="text-[11px] font-semibold tracking-[0.08em] text-[#b9b0d6] uppercase">
            Locked
          </h2>
          {locked.length === 0 ? (
            <p className="text-sm leading-relaxed text-[#e8e3f4]">
              Everything published is unlocked. New items appear here when the
              editors add them.
            </p>
          ) : (
            <ul className="flex flex-col gap-3.5">
              {locked.map((item) => {
                const { have, need } = ruleProgress(item.rule, totals);
                return (
                  <li key={item.id} className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold">{item.name}</span>
                      <span className="text-xs text-[#b9b0d6]">
                        {have} / {need}
                      </span>
                    </span>
                    <span className="text-sm leading-relaxed text-[#e8e3f4]">
                      Unlocks when you: {ruleText(item.rule).toLowerCase()}.
                    </span>
                    <span className="fan-room-meter" aria-hidden="true">
                      <span style={{ width: `${(have / need) * 100}%` }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <Button onClick={share}>Share my room</Button>
      </aside>
    </div>
  );
}
