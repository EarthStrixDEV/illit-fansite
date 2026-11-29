"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type CSSProperties } from "react";
import { Button } from "@/components/ui/Button";
import { formatDay } from "@/lib/fan/capsule-open";
import {
  EMPTY_ERROR,
  FANDOM_LABEL,
  MAX_BODY,
  PAPERS,
  paperColor,
  TO_KINDS,
  toLabel,
  type PaperId,
  type ToKind,
} from "@/lib/fan/capsule-schema";
import { KST } from "@/lib/time";
import "@/styles/fan-capsule.css";
import { sealViaApi, type SealFn } from "./api-client";

export type ShelfEntry = {
  id: string;
  toKind: ToKind;
  paper: string;
  /** "Feb 24, 2026" (Thai calendar day) */
  sealedOn: string;
  locked: boolean;
};

export type OpenedEntry = {
  id: string;
  toKind: ToKind;
  paper: string;
  body: string;
  sealedOn: string;
  openedOn: string;
};

export type CapsuleStudioProps = {
  nickname: string;
  /** "3rd" */
  anniversary: string;
  /** "Mar 25, 2027" (KST calendar day) */
  openLabel: string;
  /** "00:00 KST on Mar 25, 2027, which is Mar 24, 2027, 22:00 in Thailand (ICT)" */
  whenText: string;
  daysLeft: number;
  fandomCount: number;
  shelf: ShelfEntry[];
  opened: OpenedEntry[];
  /** The page uses the real API; the dev preview passes a fake. */
  seal?: SealFn;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export function CapsuleStudio({
  nickname,
  anniversary,
  openLabel,
  whenText,
  daysLeft,
  fandomCount,
  shelf,
  opened,
  seal = sealViaApi,
}: CapsuleStudioProps) {
  const router = useRouter();
  const [to, setTo] = useState<ToKind>("group");
  const [paper, setPaper] = useState<PaperId>("sky");
  const [text, setText] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [err, setErr] = useState("");
  const [sealedFor, setSealedFor] = useState<string | null>(null);
  const [pending, startSeal] = useTransition();

  const vars = { "--paper": paperColor(paper) } as CSSProperties;

  const sealIt = () => {
    if (!text.trim()) {
      setErr(EMPTY_ERROR);
      return;
    }
    startSeal(async () => {
      const r = await seal({
        toKind: to,
        paper,
        body: text,
        fanbookOptIn: to === "group" && optIn,
      });
      if (r.ok) {
        setSealedFor(formatDay(r.openAt, KST));
        setErr("");
        router.refresh(); // the shelf and the fandom count are server data
      } else {
        setErr(r.error);
      }
    });
  };

  const again = () => {
    setSealedFor(null);
    setText("");
    setOptIn(false);
    setErr("");
  };

  return (
    <div className="cap-page">
      <header className="cap-head">
        <Link href="/fan" className="cap-back">
          ← {FANDOM_LABEL} hub
        </Link>
        <span className="cap-eyebrow">Letters · time capsule</span>
        <h1 className="cap-h1">Write now. Open it on {openLabel}.</h1>
        <p className="cap-lead">
          Sealed letters can’t be read, even by you, until the {anniversary}{" "}
          anniversary. Opens in{" "}
          <b>
            {daysLeft.toLocaleString("en-US")} {plural(daysLeft, "day", "days")}
          </b>
          .
        </p>
      </header>

      <div className="cap-grid">
        <section className="sticker-card cap-main" aria-label="Write a letter">
          <div className="cap-field" role="group" aria-labelledby="cap-to">
            <span id="cap-to" className="cap-lbl">
              To
            </span>
            {TO_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className="cap-pill"
                aria-pressed={to === kind}
                onClick={() => setTo(kind)}
              >
                {toLabel(kind)}
              </button>
            ))}
          </div>
          <div className="cap-field" role="group" aria-labelledby="cap-paper">
            <span id="cap-paper" className="cap-lbl">
              Paper
            </span>
            {PAPERS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="cap-swatch"
                aria-label={p.name}
                aria-pressed={paper === p.id}
                style={{ "--c": p.color } as CSSProperties}
                onClick={() => setPaper(p.id)}
              />
            ))}
          </div>

          {sealedFor === null ? (
            <>
              <div className="cap-paper" style={vars}>
                <span className="cap-dear">Dear {toLabel(to)},</span>
                <label htmlFor="cap-letter" className="sr-only">
                  Your letter
                </label>
                <textarea
                  id="cap-letter"
                  className="cap-textarea"
                  value={text}
                  maxLength={MAX_BODY}
                  placeholder="What do you want to remember about this year?"
                  aria-invalid={err ? true : undefined}
                  aria-describedby={err ? "cap-err" : undefined}
                  onChange={(e) => {
                    setText(e.target.value.slice(0, MAX_BODY));
                    setErr("");
                  }}
                />
                <span className="cap-signed">
                  — {nickname}, {FANDOM_LABEL}
                </span>
              </div>

              {to === "group" && (
                <label className="cap-optin">
                  <input
                    type="checkbox"
                    checked={optIn}
                    onChange={(e) => setOptIn(e.target.checked)}
                  />
                  <span>
                    Include my letter in the fan book on opening day{" "}
                    <small>
                      (optional, only letters you opt in are gathered)
                    </small>
                  </span>
                </label>
              )}

              <div className="cap-actions">
                <Button onClick={sealIt} loading={pending}>
                  Seal until {openLabel}
                </Button>
                <span id="cap-err" role="alert" className="cap-err">
                  {err}
                </span>
                <span className="cap-count">
                  {text.length.toLocaleString("en-US")} /{" "}
                  {MAX_BODY.toLocaleString("en-US")}
                </span>
              </div>
              <p className="cap-when">Opens at {whenText}.</p>
            </>
          ) : (
            <div className="cap-sealed" role="status">
              <div className="cap-envelope" style={vars} aria-hidden="true">
                <span className="cap-flap" />
                <span className="cap-wax">
                  <svg
                    width="26"
                    height="26"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 21s-7.5-4.6-10-9.3C.3 8.4 2.2 4 6.2 4c2.3 0 3.9 1.3 5.8 3.4C13.9 5.3 15.5 4 17.8 4c4 0 5.9 4.4 4.2 7.7C19.5 16.4 12 21 12 21z"
                      fill="#fff"
                    />
                  </svg>
                </span>
              </div>
              <span className="cap-sealed-title">
                Sealed. See you on {sealedFor}.
              </span>
              <span className="cap-sealed-note">
                It stays locked until then, even for you.
              </span>
              <Button variant="secondary" onClick={again}>
                Write another
              </Button>
            </div>
          )}
        </section>

        <aside className="cap-aside">
          <section
            className="sticker-card cap-card"
            aria-labelledby="cap-shelf"
          >
            <span id="cap-shelf" className="cap-lbl">
              Your capsule
            </span>
            {shelf.length === 0 ? (
              <p className="cap-empty">
                No letters yet. The first one you seal shows up here.
              </p>
            ) : (
              <ul className="cap-shelf">
                {shelf.map((l) => (
                  <li key={l.id} className="cap-item">
                    <span
                      className="cap-mini"
                      style={{ "--c": paperColor(l.paper) } as CSSProperties}
                      aria-hidden="true"
                    />
                    <span className="cap-item-text">
                      <span className="cap-item-to">
                        To {toLabel(l.toKind)}
                      </span>
                      <span className="cap-item-date">Sealed {l.sealedOn}</span>
                    </span>
                    <span
                      className={`chip ${l.locked ? "chip-sky" : "chip-mint"}`}
                    >
                      {l.locked ? "Locked" : "Opened"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="cap-card cap-fandom" aria-labelledby="cap-fandom">
            <span id="cap-fandom" className="cap-lbl">
              Fandom capsule
            </span>
            <span className="cap-fandom-num">
              {fandomCount.toLocaleString("en-US")}
            </span>
            <span className="cap-fandom-text">
              {plural(fandomCount, "letter", "letters")} from {FANDOM_LABEL}{" "}
              {plural(fandomCount, "is", "are")} waiting. On opening day,
              letters to the group can be gathered into a fan book, only from
              fans who opt in.
            </span>
          </section>
        </aside>
      </div>

      {opened.length > 0 && (
        <section className="cap-opened" aria-labelledby="cap-opened">
          <h2 id="cap-opened" className="cap-opened-title">
            Opened letters
          </h2>
          <ul className="cap-letters">
            {opened.map((l) => (
              <li
                key={l.id}
                className="cap-letter"
                style={{ "--paper": paperColor(l.paper) } as CSSProperties}
              >
                <span className="cap-dear">Dear {toLabel(l.toKind)},</span>
                <p className="cap-letter-body">{l.body}</p>
                <span className="cap-letter-meta">
                  Sealed {l.sealedOn} · opened {l.openedOn}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
