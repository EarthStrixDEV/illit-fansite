"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import {
  MEDIA_KINDS,
  type MediaItem,
  type MediaKind,
  type MediaListResult,
} from "@/lib/media/types";
import {
  fileName,
  filterMedia,
  KIND_LABEL,
  mediaStatus,
  orientation,
} from "@/lib/media/view";
import { MediaDetailPanel } from "./MediaDetailPanel";
import { UploadDialog } from "./UploadDialog";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif";

/** The /admin/media screen. The server sends the whole library; filtering and search happen here. */
export function MediaLibrary({ initial }: { initial: MediaListResult }) {
  const [items, setItems] = useState<MediaItem[]>(initial.items);
  const [kind, setKind] = useState<MediaKind | "all">("all");
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  function flash(message: string) {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  }

  const visible = useMemo(
    () => filterMedia(items, { q, kind }),
    [items, q, kind],
  );
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const attention = items.filter((i) => i.needsAttention).length;

  return (
    <>
      <PageHeader
        title="Media library"
        description="Files are hosted on the fan site itself. Don’t hotlink images from official sites or socials."
        actions={
          <label className="adm-btn adm-btn-primary adm-upload relative overflow-hidden">
            Upload files
            <input
              type="file"
              accept={ACCEPT}
              multiple
              className="sr-only"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) setPendingFiles(files);
              }}
            />
          </label>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="adm-seg-wrap" role="group" aria-label="File type">
          {(["all", ...MEDIA_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              className="adm-seg"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {k === "all" ? "All" : KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <label className="adm-field" style={{ width: "min(280px, 100%)" }}>
          <span className="sr-only">Search files</span>
          <input
            className="adm-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search file name, alt text or credit"
          />
        </label>
        <span className="adm-badge adm-badge-warn">
          {attention} need attention
        </span>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-label="Files"
          className="grid min-w-0 items-start gap-3.5"
          style={{
            flex: "999 1 520px",
            gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
          }}
        >
          {visible.map((item) => {
            const status = mediaStatus(item);
            return (
              <button
                key={item.id}
                type="button"
                className="adm-tile"
                aria-pressed={item.id === selectedId}
                onClick={() => setSelectedId(item.id)}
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
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className={`adm-badge adm-badge-${status.tone}`}>
                    {status.label}
                  </span>
                  <span className="text-xs text-[var(--muted)]">
                    {KIND_LABEL[item.kind]}
                  </span>
                </span>
              </button>
            );
          })}
          {visible.length === 0 && (
            <p className="col-span-full p-7 text-center text-[var(--muted)]">
              {items.length === 0
                ? "No files yet. Upload your first image."
                : "No files match."}
            </p>
          )}
        </section>

        {selected ? (
          <MediaDetailPanel
            key={selected.id}
            item={selected}
            onClose={() => setSelectedId(null)}
            onSaved={(updated, message) => {
              setItems((list) =>
                list.map((i) => (i.id === updated.id ? updated : i)),
              );
              flash(message);
            }}
            onDeleted={(id) => {
              setItems((list) => list.filter((i) => i.id !== id));
              setSelectedId(null);
              flash("File deleted.");
            }}
          />
        ) : (
          <section
            className="adm-card p-7 text-center text-[var(--muted)]"
            style={{ flex: "1 1 360px" }}
          >
            Select a file to edit its alt text, credit and license.
          </section>
        )}
      </div>

      {pendingFiles && (
        <UploadDialog
          files={pendingFiles}
          onClose={() => setPendingFiles(null)}
          onUploaded={(created) => {
            setItems((list) => [...created, ...list]);
            setSelectedId(created[0].id);
            flash(
              `${created.length} ${created.length === 1 ? "file" : "files"} uploaded.`,
            );
          }}
        />
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </>
  );
}
