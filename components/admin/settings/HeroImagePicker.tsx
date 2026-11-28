"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fetchMedia } from "@/components/admin/members/api";
import { hasKnownLicense } from "@/lib/blog/admin-view";
import type { MediaItem } from "@/lib/media/types";
import { fileName, filterMedia, orientation } from "@/lib/media/view";
import type { HeroImage } from "./HeroDraft";

type Props = {
  currentId: string | null;
  onPick: (image: HeroImage) => void;
  onClose: () => void;
};

/**
 * Pick the slide image from the media library. Only images with a known license are offered: a file whose
 * license is still TODO stays hidden on the live site. Files without alt text are listed but marked, because
 * a slide with one can be saved as a draft and not published. (Uploading stays on the Media page.)
 */
export function HeroImagePicker({ currentId, onPick, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    ref.current?.showModal();
    let cancelled = false;
    fetchMedia()
      .then((r) => !cancelled && setItems(r.items))
      .catch(
        (e) =>
          !cancelled &&
          setError(
            e instanceof Error ? e.message : "Could not load the library",
          ),
      );
    return () => {
      cancelled = true;
    };
  }, []);

  const usable = useMemo(
    () =>
      (items ?? []).filter(
        (i) => i.mimeType.startsWith("image/") && hasKnownLicense(i.license),
      ),
    [items],
  );
  const visible = useMemo(
    () => filterMedia(usable, { q, kind: "all" }),
    [usable, q],
  );

  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby="hero-picker-title"
      onClose={onClose}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="adm-row">
          <h2 id="hero-picker-title" className="text-base font-semibold">
            Choose the slide image
          </h2>
          <button
            type="button"
            className="adm-ibtn"
            aria-label="Close"
            onClick={() => ref.current?.close()}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        <label className="adm-field">
          <span className="sr-only">Search files</span>
          <input
            className="adm-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search file name, alt text or credit"
          />
        </label>

        <div role="status" aria-live="polite">
          {items === null && !error && (
            <p className="adm-hint">Loading the library…</p>
          )}
          {error && (
            <p className="adm-hint" style={{ color: "var(--bad)" }}>
              {error}
            </p>
          )}
          {items && visible.length === 0 && (
            <p className="adm-hint">
              {usable.length === 0
                ? "No image with a known license yet. Upload one and set its license on the Media page first."
                : "No files match."}
            </p>
          )}
        </div>

        <div className="adm-m-picker-grid">
          {visible.map((item) => (
            <button
              key={item.id}
              type="button"
              className="adm-tile"
              aria-pressed={item.id === currentId}
              onClick={() => {
                onPick({
                  id: item.id,
                  url: item.url,
                  alt: item.alt,
                  credit: item.credit,
                  license: item.license,
                });
                ref.current?.close();
              }}
            >
              <span
                className={`adm-thumb adm-ratio-${orientation(item.width, item.height)}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN */}
                <img src={item.url} alt="" loading="lazy" />
              </span>
              <span className="break-all font-mono text-xs">
                {fileName(item.path)}
              </span>
              <span className="adm-hint">{item.credit}</span>
              {!item.alt?.trim() && (
                <span className="adm-badge adm-badge-warn">No alt text</span>
              )}
            </button>
          ))}
        </div>
        <p className="adm-hint">
          Only images with a known license are listed here.
        </p>
      </div>
    </dialog>
  );
}
