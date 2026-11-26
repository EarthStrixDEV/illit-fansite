"use client";

import { useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import type { AdminEvent } from "@/lib/schedule/admin-view";
import { createEvent, deleteEvent, updateEvent } from "./api";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type EventDraft,
} from "./draft";
import { EventEditor } from "./EventEditor";
import { EventTable } from "./EventTable";

/** What the editor is showing: nothing, a new event, or a saved one. */
type Target = null | "new" | string;
type Filter = "all" | "upcoming" | "past";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
];

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** Newest first, like the server's list (by first show day, then name). */
const byNewest = (a: AdminEvent, b: AdminEvent) =>
  (b.showDates[0] ?? "").localeCompare(a.showDates[0] ?? "") ||
  a.title.localeCompare(b.title) ||
  a.id.localeCompare(b.id);

/** The /admin/schedule screen: list on the left, editor on the right. The server sends every event with its show dates. */
export function ScheduleAdmin({ initial }: { initial: AdminEvent[] }) {
  const [items, setItems] = useState<AdminEvent[]>(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<EventDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<EventDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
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
      ? (items.find((e) => e.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const { missing, errors } = validate(draft);

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: EventDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open an event, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const event = items.find((e) => e.id === next);
    show(event ? next : null, event ? toDraft(event) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of an event becomes the list row and the editor's saved state. */
  function applySaved(event: AdminEvent) {
    setItems((list) =>
      (list.some((e) => e.id === event.id)
        ? list.map((e) => (e.id === event.id ? event : e))
        : [event, ...list]
      ).sort(byNewest),
    );
    show(event.id, toDraft(event));
  }

  async function save() {
    if (missing.length > 0 || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const body = toBody(draft);
      const result =
        saved === null
          ? await createEvent(body)
          : await updateEvent(saved.id, body);
      applySaved(result);
      flash(`${result.title} ${saved === null ? "added" : "saved"}.`);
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
      await deleteEvent(saved.id);
      setItems((list) => list.filter((e) => e.id !== saved.id));
      open(null);
      flash(`${saved.title} deleted.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const visible =
    filter === "all" ? items : items.filter((e) => e.phase === filter);
  const pendingName =
    pending === "new"
      ? "a new event"
      : (items.find((e) => e.id === pending)?.title ?? "another event");

  return (
    <>
      <PageHeader
        title="Schedule"
        description="Tours, fan meetings and appearances. An event can’t be saved without an official source link."
        actions={
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            onClick={() => request("new")}
          >
            Add event
          </button>
        }
      />

      <div role="group" aria-label="When" className="adm-seg-wrap adm-s-filter">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className="adm-seg"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          className="adm-card"
          aria-label="Events"
          style={{ flex: "999 1 560px", minWidth: 0 }}
        >
          {visible.length === 0 ? (
            <p className="p-7 text-center text-[var(--muted)]">
              {items.length === 0
                ? "No events yet. Add one from an official notice."
                : filter === "upcoming"
                  ? "No upcoming events. Add one from an official notice."
                  : "No past events."}
            </p>
          ) : (
            <EventTable
              items={visible}
              selectedId={target && target !== "new" ? target : null}
              onSelect={(id) => request(id)}
            />
          )}
        </section>

        <div style={{ flex: "1 1 380px", minWidth: 0 }}>
          {target === null ? (
            <section className="adm-card p-7 text-center text-[var(--muted)]">
              Select an event to edit, or add a new one.
            </section>
          ) : (
            <EventEditor
              key={target}
              saved={saved}
              draft={draft}
              onChange={setDraft}
              missing={missing}
              errors={errors}
              dirty={dirty}
              busy={busy}
              error={error}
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
              onSave={save}
              onClose={() => request(null)}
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
