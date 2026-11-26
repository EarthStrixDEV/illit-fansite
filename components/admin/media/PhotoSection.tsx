"use client";

import { useEffect, useState } from "react";
import type { AdminMember } from "@/lib/members/admin-view";
import type { AdminAlbumSummary } from "@/lib/music/admin-view";
import type { MediaItem } from "@/lib/media/types";
import {
  PHOTO_STATUS_LABEL,
  blockedMessage,
  publishBlockers,
  type AdminPhoto,
} from "@/lib/photos/admin-view";
import {
  PHOTO_KINDS,
  PHOTO_KIND_LABEL,
  type PhotoKind,
} from "@/lib/photos/types";
import {
  createPhoto,
  fetchMembers,
  fetchPhotoForMedia,
  fetchReleases,
  removePhoto,
  updatePhoto,
  type PhotoFields,
} from "./photo-api";

type Props = {
  /** The saved file: publishing is judged on its saved alt text and license. */
  item: MediaItem;
  /** Something changed (added, saved, removed): the panel refreshes "Used in" and shows the message. */
  onChanged: (message: string) => void;
};

type Pickers = { members: AdminMember[]; albums: AdminAlbumSummary[] };

const EMPTY: PhotoFields = {
  memberIds: [],
  albumId: null,
  kind: null,
  caption: "",
  takenOn: null,
  status: "draft",
};

const toFields = (p: AdminPhoto): PhotoFields => ({
  memberIds: p.memberIds,
  albumId: p.albumId,
  kind: p.kind,
  caption: p.caption,
  takenOn: p.takenOn,
  status: p.status,
});

const sameFields = (a: PhotoFields, b: PhotoFields) =>
  a.albumId === b.albumId &&
  a.kind === b.kind &&
  a.caption === b.caption &&
  a.takenOn === b.takenOn &&
  a.status === b.status &&
  a.memberIds.length === b.memberIds.length &&
  a.memberIds.every((id) => b.memberIds.includes(id));

const message = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/**
 * "Add to Photo" for one media file: who is in it, which album (era), kind, caption, date and whether it
 * is live. Photos have no screen of their own; they are managed here, in the media detail panel.
 */
export function PhotoSection({ item, onChanged }: Props) {
  // undefined: still checking, null: the file is not in Photo.
  const [photo, setPhoto] = useState<AdminPhoto | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PhotoFields>(EMPTY);
  const [pickers, setPickers] = useState<Pickers | null>(null);
  const [pickersError, setPickersError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  function loadPickers() {
    setPickersError(null);
    Promise.all([fetchMembers(), fetchReleases()])
      .then(([m, r]) => setPickers({ members: m.items, albums: r.items }))
      .catch((e) => setPickersError(message(e)));
  }

  function loadPhoto() {
    fetchPhotoForMedia(item.id)
      .then(({ photo: found }) => {
        setPhoto(found);
        if (found) {
          setDraft(toFields(found));
          loadPickers();
        }
      })
      .catch((e) => setLoadError(message(e)));
  }

  // Runs once per file: the parent keys the panel by file id.
  useEffect(() => {
    loadPhoto();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const blockers = publishBlockers(item);
  // A photo that is already live can keep saving; only moving to Published is checked.
  const publishLocked = blockers.length > 0 && photo?.status !== "published";
  const formOpen = adding || !!photo;
  const dirty = photo ? !sameFields(draft, toFields(photo)) : true;
  const set = <K extends keyof PhotoFields>(key: K, value: PhotoFields[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function run(
    kind: NonNullable<typeof busy>,
    work: () => Promise<void>,
  ) {
    setBusy(kind);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  const save = () =>
    run("save", async () => {
      const saved = photo
        ? await updatePhoto(photo.id, draft)
        : await createPhoto(item.id, draft);
      const wasNew = !photo;
      setPhoto(saved);
      setDraft(toFields(saved));
      setAdding(false);
      onChanged(wasNew ? "Added to Photo." : "Photo saved.");
    });

  const remove = () =>
    run("remove", async () => {
      if (!photo) return;
      await removePhoto(photo.id);
      setPhoto(null);
      setDraft(EMPTY);
      setConfirming(false);
      onChanged("Removed from Photo. The file is still in the library.");
    });

  function startAdding() {
    setDraft(EMPTY);
    setError(null);
    setAdding(true);
    if (!pickers) loadPickers();
  }

  function toggleMember(id: string, on: boolean) {
    set(
      "memberIds",
      on ? [...draft.memberIds, id] : draft.memberIds.filter((m) => m !== id),
    );
  }

  // Archived members stay out of the list unless this photo already uses them.
  const members =
    pickers?.members.filter(
      (m) => m.status !== "archived" || draft.memberIds.includes(m.id),
    ) ?? [];

  return (
    <section className="adm-p-section" aria-labelledby="photo-section-title">
      <div className="adm-row">
        <h3 id="photo-section-title" className="text-sm font-semibold">
          Photo
        </h3>
        {photo && (
          <span
            className={`adm-badge adm-badge-${photo.status === "published" ? "ok" : "neutral"}`}
          >
            In Photo · {PHOTO_STATUS_LABEL[photo.status]}
          </span>
        )}
      </div>
      <p className="adm-hint">
        Photos are managed here, not on a page of their own. Add this file to
        show it on the public Photo page.
      </p>

      {photo === undefined && !loadError && (
        <p className="adm-hint">Checking…</p>
      )}
      {loadError && (
        <p className="adm-hint">
          <span style={{ color: "var(--bad)" }}>{loadError}</span>{" "}
          <button
            type="button"
            className="adm-btn"
            onClick={() => {
              setLoadError(null);
              loadPhoto();
            }}
          >
            Try again
          </button>
        </p>
      )}

      {photo === null && !adding && (
        <div>
          <button type="button" className="adm-btn" onClick={startAdding}>
            Add to Photo
          </button>
        </div>
      )}

      {formOpen && (
        <div className="adm-p-form">
          <fieldset className="adm-p-members">
            <legend className="adm-label">Members in this photo</legend>
            {pickers === null ? (
              pickersError ? (
                <p className="adm-hint">
                  <span style={{ color: "var(--bad)" }}>{pickersError}</span>{" "}
                  <button
                    type="button"
                    className="adm-btn"
                    onClick={loadPickers}
                  >
                    Try again
                  </button>
                </p>
              ) : (
                <p className="adm-hint">Loading members…</p>
              )
            ) : members.length === 0 ? (
              <p className="adm-hint">No published or draft members yet.</p>
            ) : (
              <div className="adm-p-member-list">
                {members.map((m) => (
                  <label key={m.id} className="adm-check adm-p-member">
                    <input
                      type="checkbox"
                      checked={draft.memberIds.includes(m.id)}
                      onChange={(e) => toggleMember(m.id, e.target.checked)}
                    />
                    <span
                      className="adm-p-dot"
                      style={{ backgroundColor: m.colorHex }}
                      aria-hidden="true"
                    />
                    {m.stageName}
                  </label>
                ))}
              </div>
            )}
            <span className="adm-hint">
              Tick a member only if the source says who is in it. Leave all
              unticked for a group or scenery shot.
            </span>
          </fieldset>

          <div className="adm-grid-2">
            <label className="adm-field">
              <span className="adm-label">Album (era)</span>
              <select
                className="adm-input"
                value={draft.albumId ?? ""}
                onChange={(e) => set("albumId", e.target.value || null)}
                disabled={pickers === null}
              >
                <option value="">No album</option>
                {pickers?.albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                    {a.releaseDate ? ` (${a.releaseDate.slice(0, 4)})` : ""}
                    {a.status === "published"
                      ? ""
                      : ` · ${PHOTO_STATUS_LABEL[a.status]}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="adm-field">
              <span className="adm-label">Kind</span>
              <select
                className="adm-input"
                value={draft.kind ?? ""}
                onChange={(e) =>
                  set("kind", (e.target.value || null) as PhotoKind | null)
                }
              >
                <option value="">Not set</option>
                {PHOTO_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {PHOTO_KIND_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="adm-field">
            <span className="adm-label">Caption</span>
            <textarea
              className="adm-input"
              rows={2}
              maxLength={500}
              value={draft.caption}
              onChange={(e) => set("caption", e.target.value)}
              placeholder="Shown under the photo. Optional."
            />
          </label>

          <div className="adm-grid-2">
            <label className="adm-field">
              <span className="adm-label">Date taken</span>
              <input
                className="adm-input"
                type="date"
                value={draft.takenOn ?? ""}
                onChange={(e) => set("takenOn", e.target.value || null)}
              />
              <span className="adm-hint">The Photo page sorts by this.</span>
            </label>
            <label className="adm-field">
              <span className="adm-label">Status</span>
              <select
                className="adm-input"
                value={draft.status}
                onChange={(e) =>
                  set("status", e.target.value as PhotoFields["status"])
                }
                aria-describedby={
                  publishLocked ? "photo-publish-blockers" : undefined
                }
              >
                <option value="draft">Draft (not shown)</option>
                <option value="published" disabled={publishLocked}>
                  Published
                  {publishLocked
                    ? ` — ${blockers.join(", ").toLowerCase()}`
                    : ""}
                </option>
                {photo?.status === "archived" && (
                  <option value="archived">Archived</option>
                )}
              </select>
            </label>
          </div>

          {blockers.length > 0 && (
            <p
              id="photo-publish-blockers"
              className="adm-badge adm-badge-warn adm-p-blockers"
            >
              {blockedMessage(blockers)}
            </p>
          )}

          <div role="alert" className="adm-hint adm-p-error">
            {error}
          </div>

          <div className="adm-p-actions">
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              onClick={save}
              disabled={!dirty || busy !== null}
              aria-busy={busy === "save"}
            >
              {busy === "save"
                ? "Saving…"
                : photo
                  ? "Save photo"
                  : "Add to Photo"}
            </button>
            {photo ? (
              <button
                type="button"
                className="adm-btn"
                onClick={() => setDraft(toFields(photo))}
                disabled={!dirty || busy !== null}
              >
                Discard
              </button>
            ) : (
              <button
                type="button"
                className="adm-btn"
                onClick={() => setAdding(false)}
                disabled={busy !== null}
              >
                Cancel
              </button>
            )}
            {photo &&
              (confirming ? (
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="adm-btn adm-btn-danger"
                    onClick={remove}
                    disabled={busy !== null}
                    aria-busy={busy === "remove"}
                  >
                    {busy === "remove" ? "Removing…" : "Yes, remove"}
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
                  disabled={busy !== null}
                >
                  Remove from Photo
                </button>
              ))}
          </div>
          {confirming && (
            <span className="adm-hint">
              This takes the file off the Photo page. The file stays in the
              library.
            </span>
          )}
        </div>
      )}
    </section>
  );
}
