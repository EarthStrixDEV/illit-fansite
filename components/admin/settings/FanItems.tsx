"use client";

import { useId, useState } from "react";
import {
  createRoomItem,
  deleteRoomItem,
  fetchRoomItems,
  updateRoomItem,
} from "@/lib/fan/admin-client";
import {
  itemBody,
  itemDirty,
  itemToDraft,
  emptyItem,
  validateItem,
  type ItemDraft,
} from "@/lib/fan/admin-draft";
import {
  FAN_STATUS_LABEL,
  NAME_MAX,
  RULE_COUNT_MAX,
  RULE_KINDS,
  RULE_LABEL,
  ruleText,
  type AdminRoomItem,
  type AdminRoomItemList,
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
 * The items fans unlock for their room. Items are earned, never bought: each has one rule, a kind of activity and a
 * count, and a fan gets it when their total reaches the count. Without a model the room draws a plain box.
 */
export function FanItems({ initial }: { initial?: AdminRoomItemList }) {
  const list = useList(fetchRoomItems, initial);
  const items = list.data?.items ?? null;
  const options = list.data?.options;
  const ed = useEditing({
    items,
    blank: emptyItem,
    toDraft: itemToDraft,
    dirty: itemDirty,
  });
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { notice, flash } = useFlash();
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;

  const errors = validateItem(ed.draft);
  const { draft } = ed;
  const update = (patch: Partial<ItemDraft>) =>
    ed.setDraft({ ...draft, ...patch });

  function applySaved(row: AdminRoomItem) {
    list.setData((d) =>
      d
        ? {
            ...d,
            items: (d.items.some((i) => i.id === row.id)
              ? d.items.map((i) => (i.id === row.id ? row : i))
              : [...d.items, row]
            ).sort((a, b) => a.name.localeCompare(b.name)),
          }
        : d,
    );
    ed.showSaved(row);
  }

  async function save() {
    const body = itemBody(draft);
    if (!body || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const row = ed.saved
        ? await updateRoomItem(ed.saved.id, body)
        : await createRoomItem(body);
      applySaved(row);
      flash(ed.saved ? "Item saved." : "Item created.");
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
      await deleteRoomItem(ed.saved.id);
      const gone = ed.saved.id;
      list.setData((d) =>
        d ? { ...d, items: d.items.filter((i) => i.id !== gone) } : d,
      );
      ed.open(null);
      flash("Item deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="adm-hint">
        Things fans unlock for their room by taking part. An item can only be
        earned, never bought. It reaches fans once it is published.
      </p>
      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => ed.request("new")}
          disabled={items === null}
        >
          New item
        </button>
      </div>

      {items === null ? (
        <Loading error={list.error} onRetry={list.reload} what="room items" />
      ) : items.length === 0 ? (
        <p className="adm-pg-empty">No room items yet.</p>
      ) : (
        <div className="adm-pg-list">
          <div className="adm-table-scroll">
            <table className="adm-table adm-m-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Unlocked by</th>
                  <th scope="col">Model</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr
                    key={i.id}
                    className={ed.target === i.id ? "adm-m-row-sel" : undefined}
                  >
                    <td>
                      <span className="adm-fan-name">{i.name}</span>
                      <span className="adm-hint adm-mono">{i.slug}</span>
                    </td>
                    <td>{ruleText(i.ruleKind, i.ruleCount)}</td>
                    <td>
                      {i.model ? i.model.name : "Plain box"}
                      {i.model?.license === "todo" && (
                        <span className="adm-badge adm-badge-warn">
                          Hidden: no license
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`adm-badge adm-badge-${i.status === "published" ? "ok" : "warn"}`}
                      >
                        {FAN_STATUS_LABEL[i.status]}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => ed.request(i.id)}
                        aria-label={`Edit ${i.name}`}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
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
          label={ed.saved ? `Edit ${ed.saved.name}` : "New item"}
          title={ed.saved?.name || "New item"}
          banner={
            <DiscardBanner
              pending={ed.pending}
              noun="item"
              onDiscard={() => ed.open(ed.pending ?? null)}
              onKeep={() => ed.setPending(undefined)}
            />
          }
          saved={!!ed.saved}
          dirty={ed.dirty}
          canSave={!errors.any}
          busy={busy}
          error={error}
          noun="item"
          deleteNote="Fans who unlocked it lose it from their room."
          onSave={save}
          onDiscard={() => ed.show(ed.target, ed.baseline)}
          onClose={() => ed.request(null)}
          onDelete={remove}
        >
          <div className="adm-grid-2">
            <Field
              id={id("name")}
              label="Name *"
              hint={`Up to ${NAME_MAX} characters.`}
              error={errors.name}
            >
              <input
                id={id("name")}
                className="adm-input"
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
                aria-invalid={errors.name ? true : undefined}
                aria-describedby={describedBy(id("name"), true, errors.name)}
                autoComplete="off"
              />
            </Field>
            <Field
              id={id("slug")}
              label="Slug *"
              hint="Lowercase letters, numbers and dashes, like desk-lamp. Must be unique."
              error={errors.slug}
            >
              <input
                id={id("slug")}
                className="adm-input adm-mono"
                value={draft.slug}
                onChange={(e) => update({ slug: e.target.value })}
                aria-invalid={errors.slug ? true : undefined}
                aria-describedby={describedBy(id("slug"), true, errors.slug)}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
          </div>

          <div className="adm-grid-2">
            <Field
              id={id("kind")}
              label="Unlocked by"
              hint="What the fan’s total counts."
              error={errors.ruleKind}
            >
              <select
                id={id("kind")}
                className="adm-input"
                value={draft.ruleKind}
                onChange={(e) =>
                  update({ ruleKind: e.target.value as ItemDraft["ruleKind"] })
                }
                aria-describedby={describedBy(
                  id("kind"),
                  true,
                  errors.ruleKind,
                )}
              >
                {RULE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {RULE_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              id={id("count")}
              label="Count *"
              hint={`A whole number, 1 to ${RULE_COUNT_MAX.toLocaleString("en-US")}.`}
              error={errors.ruleCount}
            >
              <input
                id={id("count")}
                className="adm-input"
                type="number"
                inputMode="numeric"
                min={1}
                max={RULE_COUNT_MAX}
                step={1}
                value={draft.ruleCount}
                onChange={(e) => update({ ruleCount: e.target.value })}
                aria-invalid={errors.ruleCount ? true : undefined}
                aria-describedby={describedBy(
                  id("count"),
                  true,
                  errors.ruleCount,
                )}
              />
            </Field>
          </div>

          <MediaSelect
            id={id("model")}
            label="3D model"
            hint="Optional. A licensed .glb from the Media library. Without one the room draws a plain box."
            value={draft.modelId}
            options={options.models}
            current={ed.saved?.model}
            none="No model (plain box)"
            empty={
              <>
                No licensed model yet. Upload a .glb on the Media page with the
                type “3D models”, and set its license.
              </>
            }
            preview={false}
            onChange={(modelId) => update({ modelId })}
          />

          <StatusField
            id={id("status")}
            value={draft.status}
            onChange={(status) => update({ status })}
            hint="Fans can unlock the item only while it is published."
          />
        </EditorFrame>
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </div>
  );
}
