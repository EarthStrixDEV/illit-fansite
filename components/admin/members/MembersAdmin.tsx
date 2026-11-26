"use client";

import { arrayMove } from "@dnd-kit/sortable";
import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import type { AdminMember } from "@/lib/members/admin-view";
import { createMember, deleteMember, saveOrder, updateMember } from "./api";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type MemberDraft,
} from "./draft";
import { MemberEditor } from "./MemberEditor";
import { MemberTable } from "./MemberTable";

/** What the editor is showing: nothing, a new member, or a saved one. */
type Target = null | "new" | string;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** The /admin/members screen: list on the left, editor on the right. The server sends the whole list. */
export function MembersAdmin({ initial }: { initial: AdminMember[] }) {
  // `items` is in display order; `savedIds` is the order the server has.
  const [items, setItems] = useState<AdminMember[]>(initial);
  const [savedIds, setSavedIds] = useState<string[]>(() =>
    initial.map((m) => m.id),
  );
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<MemberDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<MemberDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [showErrors, setShowErrors] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState<"save" | "delete" | "order" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  const saved =
    target && target !== "new"
      ? (items.find((m) => m.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const errors = validate(draft);
  const orderDirty = items.some((m, i) => m.id !== savedIds[i]);

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty && !orderDirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, orderDirty]);

  function open(next: Target, list: AdminMember[] = items) {
    const member =
      next && next !== "new" ? list.find((m) => m.id === next) : null;
    const d = member ? toDraft(member) : emptyDraft();
    setTarget(member || next === "new" ? next : null);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setShowErrors(false);
    setError(null);
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  async function save(publish: boolean) {
    const next: MemberDraft = publish
      ? { ...draft, status: "published" }
      : draft;
    if (publish) setDraft(next);
    const found = validate(next);
    if (found.any) {
      setShowErrors(true);
      setFocusTick((n) => n + 1);
      setError(null);
      return;
    }
    setBusy("save");
    setError(null);
    try {
      const body = toBody(next);
      const result =
        saved === null
          ? await createMember(body)
          : await updateMember(saved.id, body);
      const list =
        saved === null
          ? [...items, result]
          : items.map((m) => (m.id === result.id ? result : m));
      setItems(list);
      if (saved === null) setSavedIds((ids) => [...ids, result.id]);
      open(result.id, list);
      flash(
        publish
          ? `${result.stageName} published.`
          : saved === null
            ? `${result.stageName} added.`
            : `${result.stageName} saved.`,
      );
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!saved) return;
    setBusy("delete");
    setError(null);
    try {
      await deleteMember(saved.id);
      const list = items.filter((m) => m.id !== saved.id);
      setItems(list);
      setSavedIds((ids) => ids.filter((id) => id !== saved.id));
      open(null, list);
      flash(`${saved.stageName} deleted.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function persistOrder() {
    setBusy("order");
    setOrderError(null);
    try {
      await saveOrder(items.map((m) => m.id));
      setSavedIds(items.map((m) => m.id));
      flash("Order saved.");
    } catch (e) {
      setOrderError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const moveTo = (activeId: string, overId: string) =>
    setItems((list) =>
      arrayMove(
        list,
        list.findIndex((m) => m.id === activeId),
        list.findIndex((m) => m.id === overId),
      ),
    );
  const moveBy = (id: string, delta: -1 | 1) =>
    setItems((list) => {
      const from = list.findIndex((m) => m.id === id);
      const to = from + delta;
      return to < 0 || to >= list.length ? list : arrayMove(list, from, to);
    });

  const pendingName =
    pending === "new"
      ? "a new member"
      : (items.find((m) => m.id === pending)?.stageName ?? "another member");

  return (
    <>
      <PageHeader
        title="Members"
        description="Edit each member’s profile, facts and images. Every fact needs a source before a member is published."
        actions={
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            onClick={() => request("new")}
          >
            Add member
          </button>
        }
      />

      <div className="flex flex-wrap items-start gap-5">
        <section
          className="adm-card"
          aria-label="Member list"
          style={{ flex: "999 1 520px", minWidth: 0 }}
        >
          <div className="adm-m-listbar">
            <p className="adm-hint">
              Drag the handle, or use the arrows, to set the order on the site.
            </p>
            {orderDirty && (
              <span className="flex flex-wrap items-center gap-2">
                <span className="adm-badge adm-badge-warn">
                  Order not saved
                </span>
                <button
                  type="button"
                  className="adm-btn adm-btn-primary"
                  onClick={persistOrder}
                  disabled={busy !== null}
                  aria-busy={busy === "order"}
                >
                  {busy === "order" ? "Saving…" : "Save order"}
                </button>
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() =>
                    setItems((list) =>
                      savedIds.flatMap(
                        (id) => list.find((m) => m.id === id) ?? [],
                      ),
                    )
                  }
                  disabled={busy !== null}
                >
                  Reset order
                </button>
              </span>
            )}
          </div>
          {orderError && (
            <p role="alert" className="adm-hint adm-m-listbar-error">
              {orderError}
            </p>
          )}
          {items.length === 0 ? (
            <p className="p-7 text-center text-[var(--muted)]">
              No members yet. Add the first one.
            </p>
          ) : (
            <MemberTable
              items={items}
              selectedId={target && target !== "new" ? target : null}
              onSelect={(id) => request(id)}
              onMoveTo={moveTo}
              onMoveBy={moveBy}
            />
          )}
        </section>

        <div style={{ flex: "1 1 380px", minWidth: 0 }}>
          {target === null ? (
            <section className="adm-card p-7 text-center text-[var(--muted)]">
              Select a member to edit, or add a new one.
            </section>
          ) : (
            <MemberEditor
              key={target}
              saved={saved}
              draft={draft}
              onChange={setDraft}
              errors={errors}
              showErrors={showErrors}
              dirty={dirty}
              busy={busy === "save" || busy === "delete" ? busy : null}
              error={error}
              focusTick={focusTick}
              banner={
                pending !== undefined && (
                  <div className="adm-m-banner" role="alert">
                    <span>
                      You have unsaved changes. Discard them and open{" "}
                      {pendingName}?
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => open(pending)}
                      >
                        Discard and open
                      </button>
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => setPending(undefined)}
                      >
                        Keep editing
                      </button>
                    </span>
                  </div>
                )
              }
              onSave={() => save(false)}
              onPublish={() => save(true)}
              onDiscard={() => {
                setDraft(baseline);
                setShowErrors(false);
                setError(null);
              }}
              onDelete={remove}
            />
          )}
        </div>
      </div>

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </>
  );
}
