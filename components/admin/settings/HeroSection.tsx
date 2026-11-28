"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SLIDES, type AdminSlide } from "@/lib/hero/admin-view";
import { ApiError } from "../media/api";
import {
  createSlide,
  deleteSlide,
  fetchSlides,
  saveSlideOrder,
  updateSlide,
} from "./HeroApi";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type HeroDraft,
} from "./HeroDraft";
import { HeroSlideEditor } from "./HeroSlideEditor";
import { HeroSlideList } from "./HeroSlideList";
import { SectionFrame } from "./SectionFrame";

/** What the editor is showing: nothing, a new slide, or a saved one. */
type Target = null | "new" | string;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/**
 * The Hero slides section of Settings: the carousel at the top of the home page. A list in carousel order
 * (drag to reorder) and an editor. Loads and saves through /api/admin/hero-slides; `initial` skips the first
 * load, for the dev preview.
 */
export function HeroSection({ initial }: { initial?: AdminSlide[] }) {
  const [items, setItems] = useState<AdminSlide[] | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<HeroDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<HeroDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState<"save" | "delete" | "order" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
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

  // Load when the section appears, and again on "Try again" or after the list changed under us.
  useEffect(() => {
    if (preloaded.current) {
      preloaded.current = false;
      return;
    }
    let live = true;
    fetchSlides()
      .then((r) => {
        if (!live) return;
        setItems(r.items);
        setLoadError(null);
      })
      .catch((e: unknown) => {
        if (live) setLoadError(messageOf(e));
      });
    return () => {
      live = false;
    };
  }, [reloadKey]);

  const saved =
    target && target !== "new"
      ? ((items ?? []).find((s) => s.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const errors = validate(draft);
  const full = items !== null && items.length >= MAX_SLIDES;

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: HeroDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open a slide, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const slide = (items ?? []).find((s) => s.id === next);
    show(slide ? next : null, slide ? toDraft(slide) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of a slide becomes the list row and the editor's saved state. */
  function applySaved(slide: AdminSlide) {
    setItems((list) =>
      (list ?? []).some((s) => s.id === slide.id)
        ? (list ?? []).map((s) => (s.id === slide.id ? slide : s))
        : [...(list ?? []), slide],
    );
    show(slide.id, toDraft(slide));
  }

  async function save() {
    const body = toBody(draft);
    if (!body || errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const result = saved
        ? await updateSlide(saved.id, body)
        : await createSlide(body);
      applySaved(result);
      flash(saved ? "Slide saved." : "Slide created.");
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
      await deleteSlide(saved.id);
      setItems((list) => (list ?? []).filter((s) => s.id !== saved.id));
      open(null);
      flash("Slide deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  /** Show the new order at once; put the old one back if the server refuses it. */
  async function reorder(ids: string[]) {
    const previous = items ?? [];
    setItems(ids.flatMap((id) => previous.find((s) => s.id === id) ?? []));
    setBusy("order");
    setOrderError(null);
    try {
      await saveSlideOrder(ids);
      flash("Order saved.");
    } catch (e) {
      setItems(previous);
      setOrderError(messageOf(e));
      // 409: a slide was added or deleted elsewhere, so the list on screen is stale.
      if (e instanceof ApiError && e.status === 409) setReloadKey((k) => k + 1);
    } finally {
      setBusy(null);
    }
  }

  const pendingName = pending === "new" ? "a new slide" : "another slide";

  return (
    <SectionFrame
      id="hero"
      title="Hero slides"
      description={`The big slides at the top of the home page, up to ${MAX_SLIDES}. A slide shows only while it is published and inside its show window; the slide at the top of this list comes first.`}
    >
      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => request("new")}
          disabled={items === null || full}
        >
          New slide
        </button>
        {full && (
          <span className="adm-hint self-center">
            The carousel is full. Delete a slide to add another.
          </span>
        )}
      </div>
      {orderError && (
        <p role="alert" className="adm-m-error">
          {orderError}
        </p>
      )}
      {target === null && error && (
        <p role="alert" className="adm-m-error">
          {error}
        </p>
      )}

      {items === null ? (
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
            Loading slides…
          </p>
        )
      ) : items.length === 0 ? (
        <p className="adm-pg-empty">No slides yet.</p>
      ) : (
        <>
          <p className="adm-hint">
            Drag the handle, or use the arrows, to set the order. The new order
            is saved right away.
          </p>
          <HeroSlideList
            items={items}
            selectedId={target && target !== "new" ? target : null}
            disabled={busy !== null}
            onSelect={(id) => request(id)}
            onReorder={reorder}
          />
        </>
      )}

      {target !== null && (
        <HeroSlideEditor
          key={target}
          saved={saved}
          draft={draft}
          onChange={setDraft}
          errors={errors}
          dirty={dirty}
          busy={busy === "order" ? null : busy}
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
