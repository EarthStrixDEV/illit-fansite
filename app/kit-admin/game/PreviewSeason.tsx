"use client";

import { useState } from "react";
import { GameSeasonPanel } from "@/components/admin/settings/GameSeason";

/** The season form with a local sample season: the preview has no settings API behind it. */
export function PreviewSeason() {
  const [current, setCurrent] = useState("S1");
  const [draft, setDraft] = useState("S1");
  return (
    <GameSeasonPanel
      current={current}
      draft={draft}
      onDraft={setDraft}
      error={null}
      formError={null}
      saving={false}
      onRequest={() => true}
      onConfirm={async () => {
        setCurrent(draft.trim());
        return true;
      }}
      onDiscard={() => setDraft(current)}
    />
  );
}
