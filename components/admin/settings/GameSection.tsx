"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  MAX_QUESTIONS,
  gameNotice,
  summarize,
  type AdminQuestion,
} from "@/lib/game/admin-view";
import { ApiError } from "../media/api";
import {
  createQuestion,
  deleteQuestion,
  fetchQuestions,
  saveQuestionOrder,
  updateQuestion,
} from "./GameApi";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type GameDraft,
} from "./GameDraft";
import { GameQuestionEditor } from "./GameQuestionEditor";
import { GameQuestionList } from "./GameQuestionList";
import { GameSeason } from "./GameSeason";
import { SectionFrame } from "./SectionFrame";

/** What the editor is showing: nothing, a new question, or a saved one. */
type Target = null | "new" | string;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/**
 * The Game section of Settings: the season of the leaderboard and the quiz questions. The questions are a list in
 * play order (drag to reorder) and an editor; they load and save through /api/admin/game/items. `initial` skips
 * the first load and replaces the season form with `season`, for the dev preview.
 */
export function GameSection({
  initial,
  seasonSlot,
}: {
  initial?: AdminQuestion[];
  /** Replaces the season form (the preview has no settings API to load it from). */
  seasonSlot?: ReactNode;
}) {
  const [items, setItems] = useState<AdminQuestion[] | null>(initial ?? null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<GameDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<GameDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState<"save" | "delete" | "order" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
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
    fetchQuestions()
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
      ? ((items ?? []).find((q) => q.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  // A broken question must be saved again even if the editor shows it unchanged.
  const canSave = dirty || !!saved?.broken;
  const errors = validate(draft);
  const full = items !== null && items.length >= MAX_QUESTIONS;
  const summary = items ? summarize(items) : null;
  const status = summary ? gameNotice(summary) : null;

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: GameDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open a question, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const question = (items ?? []).find((q) => q.id === next);
    show(question ? next : null, question ? toDraft(question) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of a question becomes the list row and the editor's saved state. */
  function applySaved(question: AdminQuestion) {
    setItems((list) =>
      (list ?? []).some((q) => q.id === question.id)
        ? (list ?? []).map((q) => (q.id === question.id ? question : q))
        : [...(list ?? []), question],
    );
    show(question.id, toDraft(question));
  }

  async function save() {
    if (errors.any) return;
    setBusy("save");
    setError(null);
    try {
      const body = toBody(draft);
      const result = saved
        ? await updateQuestion(saved.id, body)
        : await createQuestion(body);
      applySaved(result);
      flash(saved ? "Question saved." : "Question created.");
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
      await deleteQuestion(saved.id);
      setItems((list) => (list ?? []).filter((q) => q.id !== saved.id));
      open(null);
      flash("Question deleted.");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  /** The Active chip in the list: change only the flag, and keep any edits open in the editor. */
  async function toggleActive(q: AdminQuestion) {
    setBusy("order");
    setListError(null);
    try {
      const updated = await updateQuestion(q.id, { isActive: !q.isActive });
      setItems((list) =>
        (list ?? []).map((x) => (x.id === updated.id ? updated : x)),
      );
      if (target === updated.id) {
        setDraft((d) => ({ ...d, isActive: updated.isActive }));
        setBaseline((d) => ({ ...d, isActive: updated.isActive }));
      }
    } catch (e) {
      setListError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  /** Show the new order at once; put the old one back if the server refuses it. */
  async function reorder(ids: string[]) {
    const previous = items ?? [];
    setItems(ids.flatMap((id) => previous.find((q) => q.id === id) ?? []));
    setBusy("order");
    setListError(null);
    try {
      await saveQuestionOrder(ids);
      flash("Order saved.");
    } catch (e) {
      setItems(previous);
      setListError(messageOf(e));
      // 409: a question was added or deleted elsewhere, so the list on screen is stale.
      if (e instanceof ApiError && e.status === 409) setReloadKey((k) => k + 1);
    } finally {
      setBusy(null);
    }
  }

  const pendingName = pending === "new" ? "a new question" : "another question";

  return (
    <SectionFrame
      id="game"
      title="Game"
      description="The quiz players can take on the site: which season the leaderboard shows, and the questions."
    >
      {seasonSlot ?? <GameSeason />}

      <h3 className="adm-game-sub">Questions</h3>
      <p className="adm-hint">
        A question can be active only with a source link, because the quiz
        states facts. A question without a source can still be saved as
        inactive. Up to {MAX_QUESTIONS} questions.
      </p>
      {status && (
        <p
          className={`adm-game-notice adm-game-notice-${status.tone}`}
          role={status.tone === "ok" ? "status" : "alert"}
        >
          {status.message}
        </p>
      )}
      {summary && summary.broken > 0 && (
        <p className="adm-game-notice adm-game-notice-bad" role="alert">
          {summary.broken} broken{" "}
          {summary.broken === 1 ? "question is" : "questions are"} skipped by
          the game. Open {summary.broken === 1 ? "it" : "each"} to fix or
          delete.
        </p>
      )}

      <div className="adm-pg-bar">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => request("new")}
          disabled={items === null || full}
        >
          New question
        </button>
        {full && (
          <span className="adm-hint self-center">
            The quiz is full. Delete a question to add another.
          </span>
        )}
      </div>
      {listError && (
        <p role="alert" className="adm-m-error">
          {listError}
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
            Loading questions…
          </p>
        )
      ) : items.length === 0 ? (
        <p className="adm-pg-empty">No questions yet.</p>
      ) : (
        <>
          <p className="adm-hint">
            Drag the handle, or use the arrows, to set the order. The new order
            is saved right away.
          </p>
          <GameQuestionList
            items={items}
            selectedId={target && target !== "new" ? target : null}
            disabled={busy !== null}
            onSelect={(id) => request(id)}
            onToggleActive={toggleActive}
            onReorder={reorder}
          />
        </>
      )}

      {target !== null && (
        <GameQuestionEditor
          key={target}
          saved={saved}
          draft={draft}
          onChange={setDraft}
          errors={errors}
          canSave={canSave}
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
