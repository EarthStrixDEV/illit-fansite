"use client";

import { useId, useState, type ReactNode } from "react";
import { AnswerButton } from "@/components/ui/AnswerButton";
import {
  CHOICE_MAX,
  EXPLANATION_MAX,
  MAX_CHOICES,
  MIN_CHOICES,
  QUESTION_MAX,
  type AdminQuestion,
} from "@/lib/game/admin-view";
import {
  addChoice,
  removeChoice,
  type GameDraft,
  type GameErrors,
} from "./GameDraft";

type Props = {
  /** The saved question, or null while creating a new one. */
  saved: AdminQuestion | null;
  draft: GameDraft;
  onChange: (next: GameDraft) => void;
  errors: GameErrors;
  /** True when Save has something to save (changes, or a broken question that must be re-saved). */
  canSave: boolean;
  dirty: boolean;
  busy: "save" | "delete" | null;
  /** A message from the server or the network for the last action. */
  error: string | null;
  /** Shown above the form (the "discard changes?" prompt). */
  banner?: ReactNode;
  onSave: () => void;
  onDiscard: () => void;
  onClose: () => void;
  onDelete: () => void;
};

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="adm-field">
      <label className="adm-label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className="adm-hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className="adm-m-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, hint: unknown, error: unknown) =>
  [hint ? `${id}-hint` : "", error ? `${id}-err` : ""]
    .filter(Boolean)
    .join(" ") || undefined;

/** How the question looks to a player: the right answer is shown as picked. Nothing here is clickable. */
function Preview({ draft }: { draft: GameDraft }) {
  const answer = draft.choices[draft.answerIndex];
  return (
    <div className="adm-game-preview" role="group" aria-label="Preview">
      <p className="adm-game-preview-q">
        {draft.question.trim() || "Your question appears here"}
      </p>
      <div className="adm-game-preview-choices">
        {draft.choices.map((c, i) =>
          c.trim() ? (
            <AnswerButton
              key={i}
              state={c === answer ? "correct" : "idle"}
              disabled
            >
              {c.trim()}
            </AnswerButton>
          ) : null,
        )}
      </div>
      {draft.explanation.trim() && (
        <p className="adm-hint">After answering: {draft.explanation.trim()}</p>
      )}
    </div>
  );
}

/** Question, 2-4 choices with the right one marked, explanation, source and the active switch of one question. */
export function GameQuestionEditor({
  saved,
  draft,
  onChange,
  errors,
  canSave,
  dirty,
  busy,
  error,
  banner,
  onSave,
  onDiscard,
  onClose,
  onDelete,
}: Props) {
  const uid = useId();
  const id = (name: string) => `${uid}-${name}`;
  const [confirming, setConfirming] = useState(false);
  const busyNow = busy !== null;
  const update = (patch: Partial<GameDraft>) =>
    onChange({ ...draft, ...patch });
  const hasSource = draft.sourceUrl.trim() !== "";
  const title = saved ? "Edit question" : "New question";

  return (
    <section className="adm-pg-editor" aria-label={title}>
      <div className="adm-m-field-head">
        <h3 className="adm-pg-editor-title">{title}</h3>
        <span className="flex flex-wrap items-center gap-2">
          {saved?.broken && (
            <span className="adm-badge adm-badge-bad">Broken</span>
          )}
          {dirty && (
            <span className="adm-badge adm-badge-warn" role="status">
              Unsaved changes
            </span>
          )}
        </span>
      </div>

      {saved?.broken && (
        <p className="adm-m-error" role="alert">
          This question’s stored data is not valid, so players never see it. Fix
          what is marked below and save, or delete it.
        </p>
      )}
      {banner}

      <Field
        id={id("question")}
        label="Question *"
        hint={`Up to ${QUESTION_MAX} characters.`}
        error={errors.question}
      >
        <textarea
          id={id("question")}
          className="adm-input"
          rows={2}
          value={draft.question}
          onChange={(e) => update({ question: e.target.value })}
          aria-invalid={errors.question ? true : undefined}
          aria-describedby={describedBy(id("question"), true, errors.question)}
        />
      </Field>

      <fieldset className="adm-set-fieldset adm-game-choices">
        <legend className="adm-label">
          Choices * ({MIN_CHOICES}–{MAX_CHOICES}), mark the right one
        </legend>
        {draft.choices.map((choice, i) => (
          <div key={i} className="adm-game-choice">
            <input
              type="radio"
              className="adm-game-radio"
              name={id("answer")}
              checked={draft.answerIndex === i}
              onChange={() => update({ answerIndex: i })}
              aria-label={`Choice ${i + 1} is the right answer`}
            />
            <input
              className="adm-input"
              value={choice}
              onChange={(e) =>
                update({
                  choices: draft.choices.map((c, j) =>
                    j === i ? e.target.value : c,
                  ),
                })
              }
              aria-label={`Choice ${i + 1}`}
              aria-invalid={
                errors.choices || errors.answerIndex ? true : undefined
              }
              autoComplete="off"
            />
            <button
              type="button"
              className="adm-btn"
              onClick={() => onChange(removeChoice(draft, i))}
              disabled={busyNow || draft.choices.length <= MIN_CHOICES}
              aria-label={`Remove choice ${i + 1}`}
            >
              Remove
            </button>
          </div>
        ))}
        <span className="adm-hint">
          Each choice up to {CHOICE_MAX} characters, all different.
        </span>
        {errors.choices && (
          <span role="alert" className="adm-m-error">
            {errors.choices}
          </span>
        )}
        {errors.answerIndex && (
          <span role="alert" className="adm-m-error">
            {errors.answerIndex}
          </span>
        )}
        <span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => onChange(addChoice(draft))}
            disabled={busyNow || draft.choices.length >= MAX_CHOICES}
          >
            Add choice
          </button>
        </span>
      </fieldset>

      <Field
        id={id("explanation")}
        label="Explanation"
        hint={`Optional, shown after the answer. Up to ${EXPLANATION_MAX} characters.`}
        error={errors.explanation}
      >
        <textarea
          id={id("explanation")}
          className="adm-input"
          rows={2}
          value={draft.explanation}
          onChange={(e) => update({ explanation: e.target.value })}
          aria-invalid={errors.explanation ? true : undefined}
          aria-describedby={describedBy(
            id("explanation"),
            true,
            errors.explanation,
          )}
        />
      </Field>

      <Field
        id={id("source")}
        label="Source link"
        hint="An http(s) page that backs the fact. Required before the question can be active."
        error={errors.sourceUrl}
      >
        <input
          id={id("source")}
          className="adm-input adm-mono"
          value={draft.sourceUrl}
          onChange={(e) => update({ sourceUrl: e.target.value })}
          aria-invalid={errors.sourceUrl ? true : undefined}
          aria-describedby={describedBy(id("source"), true, errors.sourceUrl)}
          autoComplete="off"
          spellCheck={false}
          inputMode="url"
        />
      </Field>

      <div className="adm-row">
        <span>
          <span id={id("active")} className="adm-label">
            Active
          </span>
          <br />
          <span className="adm-hint">
            {hasSource || draft.isActive
              ? "Only active questions are asked in the game."
              : "Add a source link to turn this on. Until then it is saved as inactive."}
          </span>
        </span>
        <button
          type="button"
          role="switch"
          className="adm-switch"
          aria-checked={draft.isActive}
          aria-labelledby={id("active")}
          disabled={busyNow || (!draft.isActive && !hasSource)}
          onClick={() => update({ isActive: !draft.isActive })}
        >
          <span className="adm-switch-track">
            <span className="adm-switch-knob" />
          </span>
        </button>
      </div>

      <Preview draft={draft} />

      <div role="alert" className="adm-hint" style={{ color: "var(--bad)" }}>
        {error}
      </div>

      <div className="adm-m-actions">
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={onSave}
          disabled={!canSave || errors.any || busyNow}
          aria-busy={busy === "save"}
        >
          {busy === "save"
            ? "Saving…"
            : saved
              ? "Save question"
              : "Create question"}
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onDiscard}
          disabled={!dirty || busyNow}
        >
          Discard changes
        </button>
        <button
          type="button"
          className="adm-btn"
          onClick={onClose}
          disabled={busyNow}
        >
          Close
        </button>
      </div>

      {saved && (
        <div className="adm-m-danger">
          {confirming ? (
            <>
              <span className="text-[13px]">
                Delete this question? This can’t be undone.
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="adm-btn adm-btn-danger"
                  onClick={onDelete}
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
              Delete question
            </button>
          )}
        </div>
      )}
    </section>
  );
}
