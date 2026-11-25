"use client";

import { useState } from "react";

const TYPES = ["All", "Photos", "Covers", "Graphics"] as const;
const FILES = [
  {
    name: "hero-sticker-sheet.webp",
    kind: "Graphics",
    ratio: "wide",
    status: "Ready",
    tone: "ok",
  },
  {
    name: "cover-super-real-me.webp",
    kind: "Covers",
    ratio: "sq",
    status: "License TODO",
    tone: "bad",
  },
  {
    name: "member-minju.webp",
    kind: "Photos",
    ratio: "tall",
    status: "Alt text missing",
    tone: "warn",
  },
  {
    name: "city-tiles.svg",
    kind: "Graphics",
    ratio: "sq",
    status: "Empty slot",
    tone: "neutral",
  },
] as const;

/** Interactive samples of the segmented control, tile, switch and checkbox primitives. */
export function KitAdminDemos() {
  const [type, setType] = useState<(typeof TYPES)[number]>("All");
  const [picked, setPicked] = useState<string | null>(FILES[0].name);
  const [live, setLive] = useState(true);
  const [notify, setNotify] = useState(false);

  const shown = FILES.filter((f) => type === "All" || f.kind === type);

  return (
    <>
      <div className="adm-row" style={{ flexWrap: "wrap" }}>
        <div role="group" aria-label="File type" className="adm-seg-wrap">
          {TYPES.map((t) => (
            <button
              key={t}
              type="button"
              className="adm-seg"
              aria-pressed={type === t}
              onClick={() => setType(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <span className="adm-badge adm-badge-warn">3 need attention</span>
      </div>

      <section
        aria-label="Files"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
          gap: 14,
          alignItems: "start",
        }}
      >
        {shown.map((f) => (
          <button
            key={f.name}
            type="button"
            className="adm-tile"
            aria-pressed={picked === f.name}
            onClick={() => setPicked(f.name)}
          >
            <span className={`adm-thumb adm-ratio-${f.ratio}`}>{f.kind}</span>
            <span
              className="adm-mono"
              style={{ fontSize: 12, overflowWrap: "anywhere" }}
            >
              {f.name}
            </span>
            <span className={`adm-badge adm-badge-${f.tone}`}>{f.status}</span>
          </button>
        ))}
        {shown.length === 0 ? (
          <p
            style={{
              gridColumn: "1 / -1",
              margin: 0,
              padding: 28,
              textAlign: "center",
              color: "var(--muted)",
            }}
          >
            No files of this type yet.
          </p>
        ) : null}
      </section>

      <div className="adm-card" style={{ padding: "4px 20px" }}>
        <div className="adm-row">
          <span id="live-label" className="adm-label">
            Show on the live site
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={live}
            aria-labelledby="live-label"
            className="adm-switch"
            onClick={() => setLive((v) => !v)}
          >
            <span className="adm-switch-track">
              <span className="adm-switch-knob" />
            </span>
          </button>
        </div>
        <label className="adm-check">
          <input
            type="checkbox"
            checked={notify}
            onChange={(e) => setNotify(e.target.checked)}
          />
          Email me when something needs review
        </label>
      </div>
    </>
  );
}
