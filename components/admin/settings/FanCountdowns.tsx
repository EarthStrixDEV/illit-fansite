"use client";

import { useId, useRef, useState } from "react";
import { fromLocalInput } from "@/lib/blog/admin-view";
import {
  createCountdown,
  deleteCountdown,
  deleteRoom,
  fetchCountdowns,
  saveRoom,
  updateCountdown,
} from "@/lib/fan/admin-client";
import {
  countdownBody,
  countdownDirty,
  countdownToDraft,
  emptyCountdown,
  roomBody,
  roomDirty,
  roomToDraft,
  suggestRoom,
  validateCountdown,
  validateRoom,
  type CountdownDraft,
  type RoomDraft,
} from "@/lib/fan/admin-draft";
import {
  COUNTDOWN_KINDS,
  KIND_LABEL,
  MAX_TEASERS,
  PHASE_LABEL,
  PHASE_TONE,
  SLOW_MODE_MAX,
  TEASER_LABEL_MAX,
  TITLE_MAX,
  countdownPhase,
  whenLabel,
  type AdminCountdown,
  type AdminCountdownList,
  type AdminRoom,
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

/** The picked time in Seoul and Bangkok, or what to do while it is blank. */
const timeHint = (local: string, blank: string): string => {
  const iso = fromLocalInput(local);
  return iso ? whenLabel(iso) : blank;
};

/**
 * Countdowns of the hub and the live room of each one. A countdown shows to fans only while it is published; its
 * teaser images go public when their own unlock time passes.
 */
export function FanCountdowns({ initial }: { initial?: AdminCountdownList }) {
  const list = useList(fetchCountdowns, initial);
  const items = list.data?.items ?? null;
  const options = list.data?.options;
  const ed = useEditing({
    items,
    blank: emptyCountdown,
    toDraft: countdownToDraft,
    dirty: countdownDirty,
  });
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notice, flash } = useFlash();
  const nextKey = useRef(100);
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  const errors = validateCountdown(ed.draft);
  const { draft } = ed;
  const update = (patch: Partial<CountdownDraft>) =>
    ed.setDraft({ ...draft, ...patch });

  function applySaved(row: AdminCountdown) {
    list.setData((d) =>
      d
        ? {
            ...d,
            items: d.items.some((c) => c.id === row.id)
              ? d.items.map((c) => (c.id === row.id ? row : c))
              : [row, ...d.items],
          }
        : d,
    );
    ed.showSaved(row);
  }

  async function save() {
    const body = countdownBody(draft);
    if (!body || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const row = ed.saved
        ? await updateCountdown(ed.saved.id, body)
        : await createCountdown(body);
      applySaved(row);
      flash(ed.saved ? "Countdown saved." : "Countdown created.");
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
      await deleteCountdown(ed.saved.id);
      const gone = ed.saved.id;
      list.setData((d) =>
        d ? { ...d, items: d.items.filter((c) => c.id !== gone) } : d,
      );
      ed.open(null);
      flash("Countdown deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  function setRoom(countdownId: string, room: AdminRoom | null) {
    list.setData((d) =>
      d
        ? {
            ...d,
            items: d.items.map((c) =>
              c.id === countdownId ? { ...c, room } : c,
            ),
          }
        : d,
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="adm-hint">
        The countdown on the Fan Club hub. Fans see a countdown only while it is
        published; one with no live room has just the timer.
      </p>
      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => ed.request("new")}
          disabled={items === null}
        >
          New countdown
        </button>
      </div>

      {items === null ? (
        <Loading error={list.error} onRetry={list.reload} what="countdowns" />
      ) : items.length === 0 ? (
        <p className="adm-pg-empty">No countdowns yet.</p>
      ) : (
        <div className="adm-pg-list">
          <div className="adm-table-scroll">
            <table className="adm-table adm-m-table">
              <thead>
                <tr>
                  <th scope="col">Title</th>
                  <th scope="col">Target (KST · ICT)</th>
                  <th scope="col">State</th>
                  <th scope="col">Live room</th>
                  <th scope="col">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => {
                  const phase = countdownPhase(c);
                  return (
                    <tr
                      key={c.id}
                      className={
                        ed.target === c.id ? "adm-m-row-sel" : undefined
                      }
                    >
                      <td>
                        <span className="adm-fan-name">{c.title}</span>
                        <span className="adm-hint">{KIND_LABEL[c.kind]}</span>
                      </td>
                      <td>{whenLabel(c.targetAt)}</td>
                      <td>
                        <span
                          className={`adm-badge adm-badge-${PHASE_TONE[phase]}`}
                        >
                          {PHASE_LABEL[phase]}
                        </span>
                      </td>
                      <td>{c.room ? "Yes" : "None"}</td>
                      <td>
                        <button
                          type="button"
                          className="adm-btn"
                          onClick={() => ed.request(c.id)}
                          aria-label={`Edit ${c.title}`}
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
        <>
          <EditorFrame
            key={ed.target}
            label={ed.saved ? `Edit ${ed.saved.title}` : "New countdown"}
            title={ed.saved?.title || "New countdown"}
            badges={
              ed.saved && (
                <span
                  className={`adm-badge adm-badge-${PHASE_TONE[countdownPhase(ed.saved)]}`}
                >
                  {PHASE_LABEL[countdownPhase(ed.saved)]}
                </span>
              )
            }
            banner={
              <DiscardBanner
                pending={ed.pending}
                noun="countdown"
                onDiscard={() => ed.open(ed.pending ?? null)}
                onKeep={() => ed.setPending(undefined)}
              />
            }
            saved={!!ed.saved}
            dirty={ed.dirty}
            canSave={!errors.any}
            busy={busy}
            error={error}
            noun="countdown"
            deleteNote="Its live room, chat and cheers are deleted with it."
            onSave={save}
            onDiscard={() => ed.show(ed.target, ed.baseline)}
            onClose={() => ed.request(null)}
            onDelete={remove}
          >
            <Field
              id={id("title")}
              label="Title *"
              hint={`Up to ${TITLE_MAX} characters.`}
              error={errors.title}
            >
              <input
                id={id("title")}
                className="adm-input"
                value={draft.title}
                onChange={(e) => update({ title: e.target.value })}
                aria-invalid={errors.title ? true : undefined}
                aria-describedby={describedBy(id("title"), true, errors.title)}
                autoComplete="off"
              />
            </Field>

            <div className="adm-grid-2">
              <Field id={id("kind")} label="Kind">
                <select
                  id={id("kind")}
                  className="adm-input"
                  value={draft.kind}
                  onChange={(e) =>
                    update({ kind: e.target.value as CountdownDraft["kind"] })
                  }
                >
                  {COUNTDOWN_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                id={id("album")}
                label="Album"
                hint="Optional. The album this countdown is for."
              >
                <select
                  id={id("album")}
                  className="adm-input"
                  value={draft.albumId}
                  onChange={(e) => update({ albumId: e.target.value })}
                  aria-describedby={`${id("album")}-hint`}
                >
                  <option value="">No album</option>
                  {options.albums.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                      {a.status === "published" ? "" : " (draft)"}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            <Field
              id={id("target")}
              label="Target date and time (Bangkok time) *"
              hint={timeHint(draft.target, "Pick when the countdown ends.")}
              error={errors.target}
            >
              <input
                id={id("target")}
                className="adm-input"
                type="datetime-local"
                value={draft.target}
                onChange={(e) => update({ target: e.target.value })}
                aria-invalid={errors.target ? true : undefined}
                aria-describedby={describedBy(
                  id("target"),
                  true,
                  errors.target,
                )}
              />
            </Field>

            <fieldset className="adm-set-fieldset">
              <legend className="adm-label">
                Teasers ({draft.teasers.length}/{MAX_TEASERS})
              </legend>
              <p className="adm-hint">
                Each teaser shows its label before it unlocks and its image
                after. Images must have a known license.
              </p>
              {draft.teasers.map((t, i) => (
                <div key={t.key} className="adm-fan-teaser">
                  <Field
                    id={id(`tl-${t.key}`)}
                    label={`Teaser ${i + 1} label`}
                    hint={`Up to ${TEASER_LABEL_MAX} characters.`}
                  >
                    <input
                      id={id(`tl-${t.key}`)}
                      className="adm-input"
                      value={t.label}
                      onChange={(e) =>
                        update({
                          teasers: draft.teasers.map((x) =>
                            x.key === t.key
                              ? { ...x, label: e.target.value }
                              : x,
                          ),
                        })
                      }
                      aria-describedby={`${id(`tl-${t.key}`)}-hint`}
                      autoComplete="off"
                    />
                  </Field>
                  <Field
                    id={id(`tu-${t.key}`)}
                    label={`Teaser ${i + 1} unlocks (Bangkok time)`}
                    hint={timeHint(
                      t.unlock,
                      "Pick when the image goes public.",
                    )}
                  >
                    <input
                      id={id(`tu-${t.key}`)}
                      className="adm-input"
                      type="datetime-local"
                      value={t.unlock}
                      onChange={(e) =>
                        update({
                          teasers: draft.teasers.map((x) =>
                            x.key === t.key
                              ? { ...x, unlock: e.target.value }
                              : x,
                          ),
                        })
                      }
                      aria-describedby={`${id(`tu-${t.key}`)}-hint`}
                    />
                  </Field>
                  <MediaSelect
                    id={id(`tm-${t.key}`)}
                    label={`Teaser ${i + 1} image`}
                    value={t.mediaId}
                    options={options.images}
                    empty="No image with a known license yet. Upload one and set its license on the Media page first."
                    onChange={(mediaId) =>
                      update({
                        teasers: draft.teasers.map((x) =>
                          x.key === t.key ? { ...x, mediaId } : x,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="adm-btn adm-fan-teaser-remove"
                    onClick={() =>
                      update({
                        teasers: draft.teasers.filter((x) => x.key !== t.key),
                      })
                    }
                  >
                    Remove teaser {i + 1}
                  </button>
                </div>
              ))}
              {errors.teasers && (
                <span role="alert" className="adm-m-error">
                  {errors.teasers}
                </span>
              )}
              <button
                type="button"
                className="adm-btn"
                disabled={draft.teasers.length >= MAX_TEASERS}
                onClick={() =>
                  update({
                    teasers: [
                      ...draft.teasers,
                      {
                        key: `n${nextKey.current++}`,
                        label: "",
                        unlock: "",
                        mediaId: "",
                      },
                    ],
                  })
                }
              >
                Add teaser
              </button>
            </fieldset>

            <StatusField
              id={id("status")}
              value={draft.status}
              onChange={(status) => update({ status })}
              hint="Fans see it only while it is published. A published countdown needs a title and a target in the future (or at most 7 days ago)."
            />
          </EditorFrame>

          {ed.saved && (
            <LiveRoomForm
              key={`${ed.saved.id}:${ed.saved.room?.id ?? "none"}`}
              countdown={ed.saved}
              onChange={(room) => setRoom(ed.saved!.id, room)}
              flash={flash}
            />
          )}
        </>
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </div>
  );
}

/** The live waiting room of one countdown: when it opens and closes, and the slow mode. Saves on its own. */
function LiveRoomForm({
  countdown,
  onChange,
  flash,
}: {
  countdown: AdminCountdown;
  onChange: (room: AdminRoom | null) => void;
  flash: (message: string) => void;
}) {
  const { room } = countdown;
  const baseline = room ? roomToDraft(room) : suggestRoom(countdown.targetAt);
  const [draft, setDraft] = useState<RoomDraft>(baseline);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  const errors = validateRoom(draft);
  const dirty = roomDirty(draft, baseline);
  const body = roomBody(draft);

  async function save() {
    if (!body || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const saved = await saveRoom(countdown.id, body);
      onChange(saved);
      flash(room ? "Live room saved." : "Live room created.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("delete");
    setError(null);
    try {
      await deleteRoom(countdown.id);
      onChange(null);
      flash("Live room deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const busyNow = busy !== null;
  return (
    <section
      className="adm-pg-editor"
      aria-label={`Live room of ${countdown.title}`}
    >
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">Live room</h3>
        <span className="adm-badge adm-badge-neutral">
          {room
            ? `${room.cheers.toLocaleString("en-US")} cheers`
            : "Not created"}
        </span>
      </div>
      <p className="adm-hint">
        The waiting room fans join before the countdown ends. Chat and cheers
        work only between the open and close times. A new room starts one hour
        before and ends one hour after the target.
      </p>
      <div className="adm-grid-2">
        <Field
          id={id("opens")}
          label="Opens (Bangkok time)"
          hint={timeHint(draft.opens, "Pick when the room opens.")}
          error={errors.opens}
        >
          <input
            id={id("opens")}
            className="adm-input"
            type="datetime-local"
            value={draft.opens}
            onChange={(e) => setDraft({ ...draft, opens: e.target.value })}
            aria-invalid={errors.opens ? true : undefined}
            aria-describedby={describedBy(id("opens"), true, errors.opens)}
          />
        </Field>
        <Field
          id={id("closes")}
          label="Closes (Bangkok time)"
          hint={timeHint(draft.closes, "Pick when the room closes.")}
          error={errors.closes}
        >
          <input
            id={id("closes")}
            className="adm-input"
            type="datetime-local"
            value={draft.closes}
            onChange={(e) => setDraft({ ...draft, closes: e.target.value })}
            aria-invalid={errors.closes ? true : undefined}
            aria-describedby={describedBy(id("closes"), true, errors.closes)}
          />
        </Field>
      </div>
      <Field
        id={id("slow")}
        label="Slow mode (seconds)"
        hint={`One message per fan every N seconds, 0 to ${SLOW_MODE_MAX}. 0 turns it off.`}
        error={errors.slow}
      >
        <input
          id={id("slow")}
          className="adm-input"
          type="number"
          inputMode="numeric"
          min={0}
          max={SLOW_MODE_MAX}
          step={1}
          value={draft.slow}
          onChange={(e) => setDraft({ ...draft, slow: e.target.value })}
          aria-invalid={errors.slow ? true : undefined}
          aria-describedby={describedBy(id("slow"), true, errors.slow)}
        />
      </Field>

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>
      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={save}
          disabled={(!!room && !dirty) || errors.any || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save"
            ? "Saving…"
            : room
              ? "Save live room"
              : "Create live room"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={() => setDraft(baseline)}
          disabled={!dirty || busyNow}
        >
          Discard changes
        </button>
      </div>

      {room && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete this live room? Its chat and cheers are deleted too. This
                can’t be undone.
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="adm-btn adm-btn-danger"
                  onClick={remove}
                  disabled={busyNow}
                  aria-busy={busy === "delete"}
                >
                  {busy === "delete" ? "Deleting…" : "Yes, delete"}
                </button>
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => setConfirming(false)}
                  disabled={busyNow}
                >
                  Keep
                </button>
              </span>
            </>
          ) : (
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              onClick={() => setConfirming(true)}
              disabled={busyNow}
            >
              Delete live room
            </button>
          )}
        </div>
      )}
    </section>
  );
}
