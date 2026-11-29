"use client";

import { useId, useState } from "react";
import {
  createPhotocard,
  createPhotocardSet,
  deletePhotocard,
  fetchPhotocards,
  updatePhotocard,
} from "@/lib/fan/admin-client";
import {
  cardBody,
  cardDirty,
  cardToDraft,
  emptyCard,
  validateCard,
  type CardDraft,
} from "@/lib/fan/admin-draft";
import {
  FAN_STATUS_LABEL,
  SET_VERSIONS,
  SORT_MAX,
  VERSION_MAX,
  type AdminPhotocard,
  type AdminPhotocardList,
} from "@/lib/fan/admin-view";
import {
  DiscardBanner,
  EditorFrame,
  Field,
  Loading,
  MediaSelect,
  StatusField,
  describedBy,
  messageOf,
  useEditing,
  useFlash,
  useList,
} from "./FanUi";

/**
 * The photocards of the binder. Each card is one member, one version (A, B) of one album; it shows on the public
 * binder while it is published, with its image or, without one, a gradient in the member's color.
 */
export function FanPhotocards({ initial }: { initial?: AdminPhotocardList }) {
  const list = useList(fetchPhotocards, initial);
  const items = list.data?.items ?? null;
  const options = list.data?.options;
  const [chosenAlbum, setChosenAlbum] = useState<string | null>(null);
  const { notice, flash } = useFlash();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  // Default to the newest album that has cards, else the newest album.
  const albumIds = options?.albums.map((a) => a.id) ?? [];
  const withCards = new Set((items ?? []).map((c) => c.albumId));
  const defaultAlbum =
    options?.albums.find((a) => withCards.has(a.id))?.id ?? albumIds[0] ?? "";
  const filter = chosenAlbum ?? defaultAlbum;

  const ed = useEditing({
    items,
    blank: () => emptyCard(filter),
    toDraft: cardToDraft,
    dirty: cardDirty,
  });
  const [busy, setBusy] = useState<"save" | "delete" | "set" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [setAlbum, setSetAlbum] = useState<string | null>(null);

  const errors = validateCard(ed.draft);
  const { draft } = ed;
  const update = (patch: Partial<CardDraft>) =>
    ed.setDraft({ ...draft, ...patch });

  const albumTitle = (albumId: string) =>
    options?.albums.find((a) => a.id === albumId)?.title ?? "Unknown album";
  const memberOf = (memberId: string) =>
    options?.members.find((m) => m.id === memberId);

  const shown = (items ?? []).filter((c) => !filter || c.albumId === filter);

  function applySaved(row: AdminPhotocard) {
    list.setData((d) =>
      d
        ? {
            ...d,
            items: d.items.some((c) => c.id === row.id)
              ? d.items.map((c) => (c.id === row.id ? row : c))
              : [...d.items, row],
          }
        : d,
    );
    ed.showSaved(row);
  }

  async function save() {
    const body = cardBody(draft);
    if (!body || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const row = ed.saved
        ? await updatePhotocard(ed.saved.id, body)
        : await createPhotocard(body);
      applySaved(row);
      flash(ed.saved ? "Photocard saved." : "Photocard created.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!ed.saved) return;
    setBusy("delete");
    setError(null);
    try {
      await deletePhotocard(ed.saved.id);
      const gone = ed.saved.id;
      list.setData((d) =>
        d ? { ...d, items: d.items.filter((c) => c.id !== gone) } : d,
      );
      ed.open(null);
      flash("Photocard deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const setTarget = setAlbum ?? filter;
  async function makeSet() {
    if (!setTarget) return;
    setBusy("set");
    setError(null);
    try {
      const r = await createPhotocardSet(setTarget);
      list.reload();
      setChosenAlbum(setTarget);
      flash(
        r.created === 0
          ? "The set is already complete. Nothing to add."
          : `Created ${r.created} draft ${r.created === 1 ? "card" : "cards"}${r.skipped ? `, skipped ${r.skipped} that already existed` : ""}.`,
      );
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const memberCount = options?.members.length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="adm-hint">
        The cards fans collect and trade. A card needs a published album and
        member before it can be published. Images must have a known license; a
        card without one shows a gradient in the member’s color.
      </p>

      {options && (
        <div className="adm-fan-set">
          <Field
            id={id("set-album")}
            label="Create the set for an album"
            hint={`Adds a draft card for every member and version (${memberCount} members × ${SET_VERSIONS.join(", ")}) and skips the ones that exist.`}
          >
            <select
              id={id("set-album")}
              className="adm-input"
              value={setTarget}
              onChange={(e) => setSetAlbum(e.target.value)}
              aria-describedby={`${id("set-album")}-hint`}
            >
              {options.albums.length === 0 && (
                <option value="">No albums yet</option>
              )}
              {options.albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                  {a.status === "published" ? "" : " (draft)"}
                </option>
              ))}
            </select>
          </Field>
          <button
            type="button"
            className="adm-btn"
            onClick={makeSet}
            disabled={!setTarget || memberCount === 0 || busy !== null}
            aria-busy={busy === "set"}
          >
            {busy === "set" ? "Creating…" : "Create the set"}
          </button>
        </div>
      )}

      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => ed.request("new")}
          disabled={items === null}
        >
          New photocard
        </button>
        {options && (
          <label className="adm-fan-filter">
            <span className="adm-label">Album</span>
            <select
              className="adm-input"
              value={filter}
              onChange={(e) => setChosenAlbum(e.target.value)}
            >
              <option value="">All albums</option>
              {options.albums.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {items === null ? (
        <Loading error={list.error} onRetry={list.reload} what="photocards" />
      ) : shown.length === 0 ? (
        <p className="adm-pg-empty">
          No photocards{filter ? " for this album" : ""} yet. Use “Create the
          set” above to start.
        </p>
      ) : (
        <div className="adm-pg-list">
          <div className="adm-table-scroll">
            <table className="adm-table adm-m-table">
              <thead>
                <tr>
                  <th scope="col">Card</th>
                  {!filter && <th scope="col">Album</th>}
                  <th scope="col">Image</th>
                  <th scope="col">Sort</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const m = memberOf(c.memberId);
                  const name = `${m?.stageName ?? "Unknown member"} · Ver. ${c.version}`;
                  return (
                    <tr
                      key={c.id}
                      className={
                        ed.target === c.id ? "adm-m-row-sel" : undefined
                      }
                    >
                      <td>
                        <span className="adm-fan-name">
                          <span
                            className="adm-fan-dot"
                            style={{ background: m?.colorHex ?? "transparent" }}
                            aria-hidden="true"
                          />
                          {name}
                        </span>
                      </td>
                      {!filter && <td>{albumTitle(c.albumId)}</td>}
                      <td>
                        {c.image ? (
                          // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
                          <img
                            className="adm-fan-thumb"
                            src={c.image.url}
                            alt=""
                          />
                        ) : (
                          <span className="adm-hint">Gradient</span>
                        )}
                        {c.image?.license === "todo" && (
                          <span className="adm-badge adm-badge-warn">
                            Hidden: no license
                          </span>
                        )}
                      </td>
                      <td>{c.sortOrder}</td>
                      <td>
                        <span
                          className={`adm-badge adm-badge-${c.status === "published" ? "ok" : "warn"}`}
                        >
                          {FAN_STATUS_LABEL[c.status]}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="adm-btn"
                          onClick={() => ed.request(c.id)}
                          aria-label={`Edit ${name}`}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {ed.target === null && error && (
        <p role="alert" className="adm-m-error">
          {error}
        </p>
      )}

      {ed.target !== null && options && (
        <EditorFrame
          key={ed.target}
          label={ed.saved ? "Edit photocard" : "New photocard"}
          title={
            ed.saved
              ? `${memberOf(ed.saved.memberId)?.stageName ?? "Photocard"} · Ver. ${ed.saved.version}`
              : "New photocard"
          }
          banner={
            <DiscardBanner
              pending={ed.pending}
              noun="photocard"
              onDiscard={() => ed.open(ed.pending ?? null)}
              onKeep={() => ed.setPending(undefined)}
            />
          }
          saved={!!ed.saved}
          dirty={ed.dirty}
          canSave={!errors.any}
          busy={busy === "set" ? null : busy}
          error={error}
          noun="photocard"
          deleteNote="Fans’ have/want marks on it are removed too. A card that is part of a trade can’t be deleted: set it to Draft instead."
          onSave={save}
          onDiscard={() => ed.show(ed.target, ed.baseline)}
          onClose={() => ed.request(null)}
          onDelete={remove}
        >
          <div className="adm-grid-2">
            <Field id={id("album")} label="Album *" error={errors.albumId}>
              <select
                id={id("album")}
                className="adm-input"
                value={draft.albumId}
                onChange={(e) => update({ albumId: e.target.value })}
                aria-invalid={errors.albumId ? true : undefined}
                aria-describedby={describedBy(
                  id("album"),
                  false,
                  errors.albumId,
                )}
              >
                <option value="">Choose an album</option>
                {options.albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                    {a.status === "published" ? "" : " (draft)"}
                  </option>
                ))}
              </select>
            </Field>
            <Field id={id("member")} label="Member *" error={errors.memberId}>
              <select
                id={id("member")}
                className="adm-input"
                value={draft.memberId}
                onChange={(e) => update({ memberId: e.target.value })}
                aria-invalid={errors.memberId ? true : undefined}
                aria-describedby={describedBy(
                  id("member"),
                  false,
                  errors.memberId,
                )}
              >
                <option value="">Choose a member</option>
                {options.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.stageName}
                    {m.status === "published" ? "" : " (draft)"}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <div className="adm-grid-2">
            <Field
              id={id("version")}
              label="Version *"
              hint={`Like A or B, up to ${VERSION_MAX} characters.`}
              error={errors.version}
            >
              <input
                id={id("version")}
                className="adm-input"
                value={draft.version}
                onChange={(e) => update({ version: e.target.value })}
                aria-invalid={errors.version ? true : undefined}
                aria-describedby={describedBy(
                  id("version"),
                  true,
                  errors.version,
                )}
                autoComplete="off"
              />
            </Field>
            <Field
              id={id("sort")}
              label="Sort order"
              hint={`0 to ${SORT_MAX}. Smaller shows first.`}
              error={errors.sortOrder}
            >
              <input
                id={id("sort")}
                className="adm-input"
                type="number"
                inputMode="numeric"
                min={0}
                max={SORT_MAX}
                step={1}
                value={draft.sortOrder}
                onChange={(e) => update({ sortOrder: e.target.value })}
                aria-invalid={errors.sortOrder ? true : undefined}
                aria-describedby={describedBy(
                  id("sort"),
                  true,
                  errors.sortOrder,
                )}
              />
            </Field>
          </div>

          <MediaSelect
            id={id("image")}
            label="Image"
            hint="Optional. Without one the card is drawn as a gradient in the member’s color."
            value={draft.imageId}
            options={options.images}
            current={ed.saved?.image}
            none="No image (gradient)"
            empty="No image with a known license yet. Upload one and set its license on the Media page first."
            onChange={(imageId) => update({ imageId })}
          />

          <StatusField
            id={id("status")}
            value={draft.status}
            onChange={(status) => update({ status })}
            hint="Fans see the card only while it is published, and only if its album and member are published too."
          />
        </EditorFrame>
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </div>
  );
}
