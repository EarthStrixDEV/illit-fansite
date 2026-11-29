"use client";

import { useEffect, useState } from "react";
import {
  MEDIA_KINDS,
  MEDIA_LICENSES,
  type MediaItem,
  type MediaKind,
  type MediaLicense,
  type MediaUsage,
  isModelMime,
  needsAlt,
} from "@/lib/media/types";
import {
  fileName,
  formatBytes,
  KIND_LABEL,
  LICENSE_LABEL,
  mediaStatus,
} from "@/lib/media/view";
import { acceptFor } from "./accept";
import {
  deleteMedia,
  fetchMediaDetail,
  patchMedia,
  replaceMediaFile,
} from "./api";
import { MediaThumb } from "./MediaThumb";
import { PhotoSection } from "./PhotoSection";

type Props = {
  item: MediaItem;
  onSaved: (item: MediaItem, message: string) => void;
  onDeleted: (id: string) => void;
  onClose: () => void;
};

type Draft = {
  alt: string;
  credit: string;
  kind: MediaKind;
  license: MediaLicense;
  sourceUrl: string;
};

const toDraft = (item: MediaItem): Draft => ({
  alt: item.alt ?? "",
  credit: item.credit,
  kind: item.kind,
  license: item.license,
  sourceUrl: item.sourceUrl ?? "",
});

/** Edit one file. The parent keys this component by file id, so the draft starts fresh for each file. */
export function MediaDetailPanel({ item, onSaved, onDeleted, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(item));
  const [usage, setUsage] = useState<MediaUsage[] | null>(null);
  const [busy, setBusy] = useState<"save" | "delete" | "replace" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  // Bumped when the file joins or leaves Photo, so "Used in" is read again.
  const [usageVersion, setUsageVersion] = useState(0);
  // A model is a .glb: no picture, no alt text, and it cannot become an image type (or the reverse).
  const isModel = isModelMime(item.mimeType);
  // The library keeps no file size, so a model's size is read from the file itself (left out if unreadable).
  const [modelBytes, setModelBytes] = useState<number | null>(null);

  useEffect(() => {
    if (!isModel) return;
    let cancelled = false;
    fetch(item.url, { method: "HEAD" })
      .then((res) => {
        const n = Number(res.headers.get("content-length"));
        if (!cancelled && n > 0) setModelBytes(n);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isModel, item.url]);

  useEffect(() => {
    let cancelled = false;
    fetchMediaDetail(item.id)
      .then((detail) => !cancelled && setUsage(detail.usage))
      .catch(() => !cancelled && setUsage([]));
    return () => {
      cancelled = true;
    };
  }, [item.id, usageVersion]);

  const saved = toDraft(item);
  const changed = (Object.keys(draft) as (keyof Draft)[]).filter(
    (k) => draft[k] !== saved[k],
  );
  const dirty = changed.length > 0;
  const canSave =
    dirty &&
    (!needsAlt(draft.kind) || !!draft.alt.trim()) &&
    !!draft.credit.trim() &&
    busy === null;
  const status = mediaStatus({
    alt: draft.alt,
    license: draft.license,
    kind: draft.kind,
  });
  const kindOptions = MEDIA_KINDS.filter((k) => (k === "models") === isModel);
  const inUse = (usage?.length ?? item.usageCount) > 0;
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function run<T>(
    kind: NonNullable<typeof busy>,
    work: () => Promise<T>,
  ): Promise<T | undefined> {
    setBusy(kind);
    setError(null);
    try {
      return await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    const patch: Parameters<typeof patchMedia>[1] = {};
    if (draft.alt !== saved.alt) patch.alt = draft.alt;
    if (draft.credit !== saved.credit) patch.credit = draft.credit;
    if (draft.kind !== saved.kind) patch.kind = draft.kind;
    if (draft.license !== saved.license) patch.license = draft.license;
    if (draft.sourceUrl !== saved.sourceUrl)
      patch.sourceUrl = draft.sourceUrl.trim() || null;
    const updated = await run("save", () => patchMedia(item.id, patch));
    if (updated) {
      setDraft(toDraft(updated));
      onSaved(updated, "Saved.");
    }
  }

  async function replace(file: File | undefined) {
    if (!file) return;
    const updated = await run("replace", () => replaceMediaFile(item.id, file));
    if (updated)
      onSaved(updated, "File replaced. Everything that uses it keeps working.");
  }

  async function remove() {
    const result = await run("delete", () => deleteMedia(item.id));
    if (result) onDeleted(item.id);
    else setConfirming(false);
  }

  return (
    <section
      className="adm-card flex min-w-0 flex-col gap-3.5 p-5"
      aria-labelledby="media-detail-title"
      style={{ flex: "1 1 360px" }}
    >
      <div className="adm-row">
        <h2
          id="media-detail-title"
          className="break-all font-mono text-[15px] font-medium"
        >
          {fileName(item.path)}
        </h2>
        <button
          type="button"
          className="adm-ibtn"
          aria-label="Close details"
          onClick={onClose}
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

      <MediaThumb item={item} alt={draft.alt} />

      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`adm-badge adm-badge-${status.tone === "ok" ? "ok" : status.tone}`}
        >
          {status.label}
        </span>
        <span className="text-[13px] text-[var(--muted)]">
          {isModel
            ? modelBytes
              ? `3D model · ${formatBytes(modelBytes)}`
              : "3D model"
            : item.width && item.height
              ? `${item.width}×${item.height}`
              : "Size unknown"}
        </span>
        <label
          className="adm-btn adm-upload relative ml-auto overflow-hidden"
          style={{ minHeight: 36, fontSize: 13 }}
        >
          {busy === "replace" ? "Replacing…" : "Replace file"}
          <input
            type="file"
            accept={acceptFor(item.kind)}
            className="sr-only"
            disabled={busy !== null}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              void replace(file);
            }}
          />
        </label>
      </div>

      {!isModel && (
        <label className="adm-field">
          <span className="adm-label">Alt text *</span>
          <textarea
            className="adm-input"
            rows={3}
            value={draft.alt}
            onChange={(e) => set("alt", e.target.value)}
            placeholder="What’s in the image, in one sentence"
            aria-invalid={!draft.alt.trim()}
          />
          <span className="adm-hint">
            Name a member only if the source says who it is. Don’t guess.
          </span>
        </label>
      )}

      <div className="adm-grid-2">
        <label className="adm-field">
          <span className="adm-label">Type</span>
          <select
            className="adm-input"
            value={draft.kind}
            onChange={(e) => set("kind", e.target.value as MediaKind)}
          >
            {kindOptions.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="adm-field">
          <span className="adm-label">License</span>
          <select
            className="adm-input"
            value={draft.license}
            onChange={(e) => set("license", e.target.value as MediaLicense)}
          >
            {MEDIA_LICENSES.map((l) => (
              <option key={l} value={l}>
                {LICENSE_LABEL[l]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="adm-field">
        <span className="adm-label">Credit *</span>
        <input
          className="adm-input"
          value={draft.credit}
          onChange={(e) => set("credit", e.target.value)}
          placeholder="Photographer, designer or Fan Hub"
          aria-invalid={!draft.credit.trim()}
        />
      </label>
      <label className="adm-field">
        <span className="adm-label">Source URL</span>
        <input
          className="adm-input"
          type="url"
          value={draft.sourceUrl}
          onChange={(e) => set("sourceUrl", e.target.value)}
          placeholder="Where this file came from"
        />
      </label>

      {draft.license === "todo" && (
        <p
          className="adm-badge adm-badge-bad"
          style={{
            height: "auto",
            padding: "8px 10px",
            lineHeight: 1.4,
            whiteSpace: "normal",
          }}
        >
          Hidden on the live site until the license is set.
        </p>
      )}

      <div className="adm-field">
        <span className="adm-label">Used in</span>
        {usage === null ? (
          <span className="adm-hint">Checking…</span>
        ) : usage.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {usage.map((u) => (
              <a key={`${u.entity}-${u.id}`} className="adm-chip" href={u.href}>
                {u.label}
              </a>
            ))}
          </div>
        ) : (
          <span className="adm-hint">Not used on any page yet.</span>
        )}
      </div>

      {!isModel && (
        <PhotoSection
          item={item}
          onChanged={(message) => {
            setUsageVersion((v) => v + 1);
            onSaved(item, message);
          }}
        />
      )}

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3.5">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={save}
          disabled={!canSave}
          aria-busy={busy === "save"}
        >
          {busy === "save" ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={() => setDraft(toDraft(item))}
          disabled={!dirty || busy !== null}
        >
          Discard
        </button>
        {confirming ? (
          <span className="ml-auto flex items-center gap-2">
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              onClick={remove}
              disabled={busy !== null}
              aria-busy={busy === "delete"}
            >
              {busy === "delete" ? "Deleting…" : "Yes, delete"}
            </button>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setConfirming(false)}
              disabled={busy !== null}
            >
              Keep
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="adm-btn adm-btn-danger ml-auto"
            onClick={() => setConfirming(true)}
            disabled={inUse || busy !== null}
          >
            Delete file
          </button>
        )}
      </div>
      {inUse && (
        <span className="adm-hint">
          To delete, take it off the pages above first.
        </span>
      )}
    </section>
  );
}
