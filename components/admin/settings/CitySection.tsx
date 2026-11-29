"use client";

import { useEffect, useRef, useState } from "react";
import {
  MAX_SPOTS,
  sortSpots,
  type AdminSpot,
  type AdminSpotList,
} from "@/lib/city/admin-view";
import { CitySpotEditor } from "./CitySpotEditor";
import { CitySpotList } from "./CitySpotList";
import { createSpot, deleteSpot, fetchSpots, updateSpot } from "./CityApi";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type CityDraft,
} from "./CityDraft";
import { SectionFrame } from "./SectionFrame";

/** What the editor is showing: nothing, a new spot, or a saved one. */
type Target = null | "new" | string;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/**
 * The City section of Settings: the spots of the Mini City. A list by name and an editor with a top-down map;
 * loads and saves through /api/admin/city/spots. `initial` skips the first load, for the dev preview.
 */
export function CitySection({ initial }: { initial?: AdminSpotList }) {
  const [data, setData] = useState<AdminSpotList | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<CityDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<CityDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const preloaded = useRef(initial !== undefined);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  // Load when the section appears, and again on "Try again".
  useEffect(() => {
    if (preloaded.current) {
      preloaded.current = false;
      return;
    }
    let live = true;
    fetchSpots()
      .then((r) => {
        if (!live) return;
        setData(r);
        setLoadError(null);
      })
      .catch((e: unknown) => {
        if (live) setLoadError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [reloadKey]);

  const items = data?.items ?? null;
  const saved =
    target && target !== "new"
      ? ((items ?? []).find((s) => s.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const errors = validate(draft);
  const full = items !== null && items.length >= MAX_SPOTS;

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: CityDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open a spot, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const spot = (items ?? []).find((s) => s.id === next);
    show(spot ? next : null, spot ? toDraft(spot) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of a spot becomes the list row and the editor's saved state. */
  function applySaved(spot: AdminSpot) {
    setData((d) =>
      d
        ? {
            ...d,
            items: sortSpots(
              d.items.some((s) => s.id === spot.id)
                ? d.items.map((s) => (s.id === spot.id ? spot : s))
                : [...d.items, spot],
            ),
          }
        : d,
    );
    show(spot.id, toDraft(spot));
  }

  async function save() {
    if (errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const body = toBody(draft);
      const result = saved
        ? await updateSpot(saved.id, body)
        : await createSpot(body);
      applySaved(result);
      flash(saved ? "Spot saved." : "Spot created.");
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
      await deleteSpot(saved.id);
      setData((d) =>
        d ? { ...d, items: d.items.filter((s) => s.id !== saved.id) } : d,
      );
      open(null);
      flash("Spot deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const pendingName = pending === "new" ? "a new spot" : "another spot";

  return (
    <SectionFrame
      id="city"
      title="City"
      description="The spots of the Mini City: landmarks and member houses on a 10 × 10 grid, with an optional 3D model and a link."
    >
      <p className="adm-hint">
        A spot shows in the city only while it is published. A spot with no
        model draws a plain building. Up to {MAX_SPOTS} spots.
        {items && ` ${items.length} of ${MAX_SPOTS} used.`}
      </p>

      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => request("new")}
          disabled={items === null || full}
        >
          New spot
        </button>
        {full && (
          <span className="adm-hint self-center">
            The city is full. Delete a spot to add another.
          </span>
        )}
      </div>
      {target === null && error && (
        <p role="alert" className="adm-m-error">
          {error}
        </p>
      )}

      {data === null ? (
        loadError ? (
          <div className="adm-pg-empty" role="alert">
            <span className="adm-m-error">{loadError}</span>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setReloadKey((k) => k + 1)}
            >
              Try again
            </button>
          </div>
        ) : (
          <p className="adm-hint" role="status">
            Loading spots…
          </p>
        )
      ) : data.items.length === 0 ? (
        <p className="adm-pg-empty">No spots yet.</p>
      ) : (
        <CitySpotList
          items={data.items}
          options={data.options}
          selectedId={target && target !== "new" ? target : null}
          onSelect={(id) => request(id)}
        />
      )}

      {target !== null && data && (
        <CitySpotEditor
          key={target}
          saved={saved}
          spots={data.items}
          options={data.options}
          draft={draft}
          onChange={setDraft}
          errors={errors}
          dirty={dirty}
          busy={busy}
          error={error}
          banner={
            pending !== undefined && (
              <div className="adm-m-banner" role="alert">
                <span>
                  You have unsaved changes. Discard them and open {pendingName}?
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
          onDiscard={() => show(target, baseline)}
          onClose={() => request(null)}
          onDelete={remove}
        />
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </SectionFrame>
  );
}
