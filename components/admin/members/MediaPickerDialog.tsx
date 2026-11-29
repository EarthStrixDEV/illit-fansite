"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MediaItem } from "@/lib/media/types";
import {
  fileName,
  filterMedia,
  mediaStatus,
  onlyImages,
  orientation,
} from "@/lib/media/view";
import { fetchMedia } from "./api";
import type { PickedImage } from "./draft";

type Props = {
  title: string;
  currentId: string | null;
  onPick: (image: PickedImage) => void;
  onClose: () => void;
};

/** Pick one file from the media library (GET /api/admin/media). Uploading stays on the Media page. */
export function MediaPickerDialog({
  title,
  currentId,
  onPick,
  onClose,
}: Props) {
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

  const visible = useMemo(
    () => (items ? filterMedia(onlyImages(items), { q, kind: "all" }) : []),
    [items, q],
  );

  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby="picker-title"
      onClose={onClose}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="adm-row">
          <h2 id="picker-title" className="text-base font-semibold">
            {title}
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
              {onlyImages(items).length === 0
                ? "The library has no images. Upload images on the Media page first."
                : "No files match."}
            </p>
          )}
        </div>

        <div className="adm-m-picker-grid">
          {visible.map((item) => {
            const status = mediaStatus(item);
            return (
              <button
                key={item.id}
                type="button"
                className="adm-tile"
                aria-pressed={item.id === currentId}
                onClick={() => {
                  onPick({ id: item.id, url: item.url });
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
                <span className={`adm-badge adm-badge-${status.tone}`}>
                  {status.label}
                </span>
              </button>
            );
          })}
        </div>
        <p className="adm-hint">
          A file whose license is still TODO stays hidden on the live site.
        </p>
      </div>
    </dialog>
  );
}
