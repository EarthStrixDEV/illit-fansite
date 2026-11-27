"use client";

import { useEffect, useRef, useState } from "react";
import { ABOUT_SLUG, type AdminPage } from "@/lib/pages/admin-view";
import { createPage, deletePage, fetchPages, updatePage } from "./pages/api";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type PageDraft,
} from "./pages/draft";
import { PageEditor } from "./pages/PageEditor";
import { PageList } from "./pages/PageList";
import { SectionFrame } from "./SectionFrame";

/** What the editor is showing: nothing, a new page, or a saved one. */
type Target = null | "new" | string;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

const byTitle = (a: AdminPage, b: AdminPage) =>
  a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug);

/** The Pages section of Settings: the list of pages and a markdown editor. Loads and saves through /api/admin/pages. */
export function PagesSection() {
  const [items, setItems] = useState<AdminPage[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<PageDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<PageDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState<"save" | "delete" | "about" | null>(null);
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

  // Load when the section appears, and again on "Try again".
  useEffect(() => {
    let live = true;
    fetchPages()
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
      ? ((items ?? []).find((p) => p.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const errors = validate(draft);

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: PageDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open a page, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const page = (items ?? []).find((p) => p.id === next);
    show(page ? next : null, page ? toDraft(page) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of a page becomes the list row and the editor's saved state. */
  function applySaved(page: AdminPage) {
    setItems((list) =>
      (list ?? []).some((p) => p.id === page.id)
        ? (list ?? []).map((p) => (p.id === page.id ? page : p)).sort(byTitle)
        : [...(list ?? []), page].sort(byTitle),
    );
    show(page.id, toDraft(page));
  }

  async function save() {
    if (errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const body = toBody(draft);
      const result = saved
        ? await updatePage(saved.id, body)
        : await createPage(body);
      applySaved(result);
      flash(`${result.title} ${saved ? "saved" : "created"}.`);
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
      await deletePage(saved.id);
      setItems((list) => (list ?? []).filter((p) => p.id !== saved.id));
      open(null);
      flash(`${saved.title} deleted.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  /** One click: an empty draft About page, then open it for writing. */
  async function createAbout() {
    setBusy("about");
    setError(null);
    try {
      const page = await createPage({
        slug: ABOUT_SLUG,
        title: "About",
        bodyMd: "",
        status: "draft",
      });
      applySaved(page);
      flash("About page created as a draft.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const missingAbout =
    items !== null && !items.some((p) => p.slug === ABOUT_SLUG);
  const pendingName =
    pending === "new"
      ? "a new page"
      : ((items ?? []).find((p) => p.id === pending)?.title ?? "another page");

  return (
    <SectionFrame
      id="pages"
      title="Pages"
      description="Static pages written in markdown, such as About. A page shows on the site only while it is published."
    >
      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => request("new")}
          disabled={items === null}
        >
          New page
        </button>
        {missingAbout && (
          <button
            type="button"
            className="adm-btn"
            onClick={createAbout}
            disabled={busy !== null}
            aria-busy={busy === "about"}
          >
            {busy === "about" ? "Creating…" : "Create the About page"}
          </button>
        )}
      </div>
      {missingAbout && (
        <p className="adm-hint">
          The public About page reads the page with the slug “{ABOUT_SLUG}”.
          There isn’t one yet.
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
            Loading pages…
          </p>
        )
      ) : items.length === 0 ? (
        <p className="adm-pg-empty">No pages yet.</p>
      ) : (
        <div className="adm-pg-list">
          <PageList
            items={items}
            selectedId={target && target !== "new" ? target : null}
            onSelect={(id) => request(id)}
          />
        </div>
      )}

      {target !== null && (
        <PageEditor
          key={target}
          saved={saved}
          draft={draft}
          onChange={setDraft}
          errors={errors}
          dirty={dirty}
          busy={busy === "about" ? null : busy}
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
