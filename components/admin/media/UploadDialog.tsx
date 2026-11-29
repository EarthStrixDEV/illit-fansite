"use client";

import { useEffect, useRef, useState } from "react";
import {
  MEDIA_KINDS,
  MEDIA_LICENSES,
  type MediaItem,
  type MediaKind,
  type MediaLicense,
  needsAlt,
} from "@/lib/media/types";
import { formatBytes, KIND_LABEL, LICENSE_LABEL } from "@/lib/media/view";
import { acceptFor, isGlbName } from "./accept";
import { uploadMedia } from "./api";

type Props = {
  files: File[];
  onClose: () => void;
  onUploaded: (items: MediaItem[]) => void;
};

/**
 * Collects the credit (and, for images, the alt text) the API requires, then uploads the files one by one.
 * The type decides what the server accepts: 3D models take .glb files, every other type takes images.
 */
export function UploadDialog({
  files: initialFiles,
  onClose,
  onUploaded,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [files, setFiles] = useState(initialFiles);
  const [alts, setAlts] = useState<string[]>(() => initialFiles.map(() => ""));
  const [credit, setCredit] = useState("");
  // Starts from the chosen files; the server still reads the real type from the bytes.
  const [kind, setKind] = useState<MediaKind>(
    initialFiles.every((f) => isGlbName(f.name)) ? "models" : "photos",
  );
  const [license, setLicense] = useState<MediaLicense>("todo");
  const [sourceUrl, setSourceUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [showMissing, setShowMissing] = useState(false);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const altNeeded = needsAlt(kind);
  const missing = (altNeeded && alts.some((a) => !a.trim())) || !credit.trim();

  function addFiles(added: File[]) {
    setFiles((list) => [...list, ...added]);
    setAlts((list) => [...list, ...added.map(() => "")]);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (missing) {
      setShowMissing(true);
      return;
    }
    setBusy(true);
    setErrors({});
    const done: MediaItem[] = [];
    const failed: Record<number, string> = {};
    // One at a time: the Blob upload and the row insert belong together, and errors stay per file.
    for (const [i, file] of files.entries()) {
      try {
        done.push(
          await uploadMedia(file, {
            alt: alts[i],
            credit,
            kind,
            license,
            sourceUrl,
          }),
        );
      } catch (e) {
        failed[i] = e instanceof Error ? e.message : "Upload failed";
      }
    }
    setBusy(false);
    if (done.length) onUploaded(done);
    if (Object.keys(failed).length === 0) {
      ref.current?.close();
    } else {
      setErrors(failed);
    }
  }

  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby="upload-title"
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-5" noValidate>
        <div className="adm-row">
          <h2 id="upload-title" className="text-base font-semibold">
            Add details for {files.length}{" "}
            {files.length === 1 ? "file" : "files"}
          </h2>
          <button
            type="button"
            className="adm-ibtn"
            aria-label="Close"
            onClick={() => ref.current?.close()}
            disabled={busy}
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
        <p className="adm-hint">
          {altNeeded
            ? "Alt text and credit are required."
            : "Credit is required. A 3D model needs no alt text."}{" "}
          Use only files you made, licensed, or have permission to use. Do not
          hotlink from official sites.
        </p>
        <label className="adm-btn adm-upload relative self-start overflow-hidden">
          Add more files
          <input
            type="file"
            accept={acceptFor(kind)}
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              const added = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (added.length) addFiles(added);
            }}
          />
        </label>
        {kind === "models" && (
          <p className="adm-hint">Models must be .glb files of at most 4 MB.</p>
        )}

        <div className="adm-grid-2">
          <label className="adm-field">
            <span className="adm-label">Credit *</span>
            <input
              className="adm-input"
              value={credit}
              onChange={(e) => setCredit(e.target.value)}
              placeholder="Photographer, designer or Fan Hub"
              aria-invalid={showMissing && !credit.trim()}
              required
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Source URL</span>
            <input
              className="adm-input"
              type="url"
              value={sourceUrl}
              onChange={(e) => setSourceUrl(e.target.value)}
              placeholder="Where this file came from"
            />
          </label>
          <label className="adm-field">
            <span className="adm-label">Type</span>
            <select
              className="adm-input"
              value={kind}
              onChange={(e) => setKind(e.target.value as MediaKind)}
            >
              {MEDIA_KINDS.map((k) => (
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
              value={license}
              onChange={(e) => setLicense(e.target.value as MediaLicense)}
            >
              {MEDIA_LICENSES.map((l) => (
                <option key={l} value={l}>
                  {LICENSE_LABEL[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {license === "todo" && (
          <p className="adm-hint">
            The files stay hidden on the live site until a license is set.
          </p>
        )}

        <ul className="flex flex-col gap-3">
          {files.map((file, i) => (
            <li
              key={`${file.name}-${i}`}
              className="adm-card flex flex-col gap-2 p-3"
            >
              <div className="adm-row" style={{ minHeight: 0 }}>
                <span className="break-all font-mono text-xs">{file.name}</span>
                <span className="adm-hint shrink-0">
                  {formatBytes(file.size)}
                </span>
              </div>
              {altNeeded && (
                <label className="adm-field">
                  <span className="adm-label">Alt text *</span>
                  <textarea
                    className="adm-input"
                    rows={2}
                    value={alts[i]}
                    onChange={(e) =>
                      setAlts((list) =>
                        list.map((a, j) => (j === i ? e.target.value : a)),
                      )
                    }
                    placeholder="What’s in the image, in one sentence"
                    aria-invalid={showMissing && !alts[i].trim()}
                    required
                  />
                  <span className="adm-hint">
                    Name a member only if the source says who it is. Don’t
                    guess.
                  </span>
                </label>
              )}
              {errors[i] && (
                <p
                  role="alert"
                  className="adm-badge adm-badge-bad"
                  style={{
                    height: "auto",
                    padding: "6px 8px",
                    whiteSpace: "normal",
                  }}
                >
                  {errors[i]}
                </p>
              )}
            </li>
          ))}
        </ul>

        <div role="status" className="adm-hint">
          {showMissing && missing
            ? altNeeded
              ? "Fill in the credit and the alt text for every file."
              : "Fill in the credit."
            : busy
              ? "Uploading…"
              : ""}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-4">
          <button
            type="button"
            className="adm-btn"
            onClick={() => ref.current?.close()}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="adm-btn adm-btn-primary"
            disabled={busy}
            aria-busy={busy}
          >
            {busy
              ? "Uploading…"
              : `Upload ${files.length === 1 ? "file" : `${files.length} files`}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}
