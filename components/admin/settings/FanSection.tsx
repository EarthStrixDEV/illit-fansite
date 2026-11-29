"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type {
  AdminCountdownList,
  AdminMessageList,
  AdminPhotocardList,
  AdminRoomItemList,
  AdminRoomRef,
} from "@/lib/fan/admin-view";
import { FanCountdowns } from "./FanCountdowns";
import { FanItems } from "./FanItems";
import { FanModeration } from "./FanModeration";
import { FanPhotocards } from "./FanPhotocards";
import { SectionFrame } from "./SectionFrame";

const TABS = [
  { value: "countdowns", label: "Countdowns" },
  { value: "photocards", label: "Photocards" },
  { value: "items", label: "Room items" },
  { value: "chat", label: "Live chat" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** Data for the dev preview: each tab skips its first load when its part is given. */
export type FanPreviewData = {
  countdowns?: AdminCountdownList;
  photocards?: AdminPhotocardList;
  items?: AdminRoomItemList;
  rooms?: AdminRoomRef[];
  messages?: AdminMessageList;
};

/**
 * The Fan Club section of Settings: the content of the GLLIT pages (countdowns and their live rooms, photocards,
 * room items) and the live chat moderation. Each tab loads and saves through /api/admin/fan/**. Nothing shows to
 * fans until an editor publishes it.
 */
export function FanSection({ initial }: { initial?: FanPreviewData }) {
  const [tab, setTab] = useState<Tab>("countdowns");
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKey(e: KeyboardEvent<HTMLButtonElement>) {
    const i = TABS.findIndex((t) => t.value === tab);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? TABS.length - 1
          : step
            ? (i + step + TABS.length) % TABS.length
            : -1;
    if (next < 0) return;
    e.preventDefault();
    setTab(TABS[next].value);
    refs.current[TABS[next].value]?.focus();
  }

  return (
    <SectionFrame
      id="fan"
      title="Fan Club"
      description="The GLLIT fan pages: the hub countdown and its live waiting room, the photocard binder, and the items fans unlock for their room. Everything stays hidden from fans until you publish it."
    >
      <div className="adm-pg-tabbar">
        <div role="tablist" aria-label="Fan Club" className="adm-seg-wrap">
          {TABS.map((t) => (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[t.value] = el;
              }}
              id={`fan-tab-${t.value}`}
              type="button"
              role="tab"
              className="adm-seg"
              aria-selected={tab === t.value}
              aria-controls="fan-panel"
              tabIndex={tab === t.value ? 0 : -1}
              onClick={() => setTab(t.value)}
              onKeyDown={onKey}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div id="fan-panel" role="tabpanel" aria-labelledby={`fan-tab-${tab}`}>
        {tab === "countdowns" && (
          <FanCountdowns initial={initial?.countdowns} />
        )}
        {tab === "photocards" && (
          <FanPhotocards initial={initial?.photocards} />
        )}
        {tab === "items" && <FanItems initial={initial?.items} />}
        {tab === "chat" && (
          <FanModeration
            initialRooms={initial?.rooms}
            initialMessages={initial?.messages}
          />
        )}
      </div>
    </SectionFrame>
  );
}
