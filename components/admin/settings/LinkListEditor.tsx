"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useId, type ReactNode } from "react";

/** One editable row. `id` only keys the row while it is being dragged; it is never saved. */
export type LinkRow = { id: string; label: string; target: string };

let counter = 0;
/** A row key that no other row has had. Only called on the client, after the settings loaded. */
export const rowId = () => `row-${++counter}`;
export const emptyRow = (): LinkRow => ({ id: rowId(), label: "", target: "" });

type Props = {
  /** Names the list for screen readers and the drag announcements, e.g. "navigation link". */
  noun: string;
  rows: LinkRow[];
  onChange: (rows: LinkRow[]) => void;
  /** The key of the field's own name in the saved value: `href` for nav, `url` for social links. */
  targetField: "href" | "url";
  targetLabel: string;
  targetPlaceholder: string;
  /** Errors by path (`1.href`, `""` for the list as a whole). */
  errors: Record<string, string>;
  minRows?: number;
  maxRows: number;
  /** Shown when there are no rows. */
  empty?: string;
  /** Extra buttons next to Add, e.g. "Reset to default". */
  actions?: ReactNode;
};

const Icon = ({ path }: { path: string }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={path} />
  </svg>
);
const UP = "M6 15l6-6 6 6";
const DOWN = "M6 9l6 6 6-6";
const CLOSE = "M6 6l12 12M18 6L6 18";

function Row({
  row,
  index,
  count,
  noun,
  targetField,
  targetLabel,
  targetPlaceholder,
  errors,
  canRemove,
  onPatch,
  onMoveBy,
  onRemove,
}: {
  row: LinkRow;
  index: number;
  count: number;
  noun: string;
  targetField: "href" | "url";
  targetLabel: string;
  targetPlaceholder: string;
  errors: Record<string, string>;
  canRemove: boolean;
  onPatch: (change: Partial<LinkRow>) => void;
  onMoveBy: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const uid = useId();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id });
  const n = index + 1;
  const name = row.label.trim() || `${noun} ${n}`;
  const labelError = errors[`${index}.label`];
  const targetError = errors[`${index}.${targetField}`];

  return (
    <li
      ref={setNodeRef}
      className={`adm-set-row${isDragging ? " adm-set-row-drag" : ""}`}
      data-row={n}
      style={{
        transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
    >
      <div className="adm-set-row-head">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="adm-ibtn adm-m-handle"
          aria-label={`Drag ${name} to reorder`}
          {...attributes}
          {...listeners}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="9" cy="6" r="1.6" />
            <circle cx="15" cy="6" r="1.6" />
            <circle cx="9" cy="12" r="1.6" />
            <circle cx="15" cy="12" r="1.6" />
            <circle cx="9" cy="18" r="1.6" />
            <circle cx="15" cy="18" r="1.6" />
          </svg>
        </button>
        <span className="adm-label adm-set-row-n">
          {noun[0].toUpperCase() + noun.slice(1)} {n}
        </span>
        <span className="adm-set-row-actions">
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Move ${name} up`}
            disabled={index === 0}
            onClick={() => onMoveBy(-1)}
          >
            <Icon path={UP} />
          </button>
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Move ${name} down`}
            disabled={index === count - 1}
            onClick={() => onMoveBy(1)}
          >
            <Icon path={DOWN} />
          </button>
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Remove ${name}`}
            disabled={!canRemove}
            onClick={onRemove}
          >
            <Icon path={CLOSE} />
          </button>
        </span>
      </div>

      <div className="adm-set-row-grid">
        <div className="adm-field">
          <label className="adm-label" htmlFor={`${uid}-label`}>
            Label
          </label>
          <input
            id={`${uid}-label`}
            className="adm-input"
            value={row.label}
            onChange={(e) => onPatch({ label: e.target.value })}
            aria-label={`${noun[0].toUpperCase() + noun.slice(1)} ${n} label`}
            aria-invalid={!!labelError}
            aria-describedby={labelError ? `${uid}-label-err` : undefined}
            autoComplete="off"
          />
          {labelError && (
            <span id={`${uid}-label-err`} className="adm-m-error">
              {labelError}
            </span>
          )}
        </div>
        <div className="adm-field">
          <label className="adm-label" htmlFor={`${uid}-target`}>
            {targetLabel}
          </label>
          <input
            id={`${uid}-target`}
            className="adm-input"
            value={row.target}
            onChange={(e) => onPatch({ target: e.target.value })}
            placeholder={targetPlaceholder}
            aria-label={`${noun[0].toUpperCase() + noun.slice(1)} ${n} ${targetLabel.toLowerCase()}`}
            aria-invalid={!!targetError}
            aria-describedby={targetError ? `${uid}-target-err` : undefined}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {targetError && (
            <span id={`${uid}-target-err`} className="adm-m-error">
              {targetError}
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * An ordered list of label + target rows. Reorder with the drag handle (pointer, or keyboard: Space, arrows,
 * Space) or the Move up / Move down buttons; add and remove rows. Used for the nav and the social links.
 */
export function LinkListEditor({
  noun,
  rows,
  onChange,
  targetField,
  targetLabel,
  targetPlaceholder,
  errors,
  minRows = 0,
  maxRows,
  empty,
  actions,
}: Props) {
  const listId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const patch = (id: string, change: Partial<LinkRow>) =>
    onChange(rows.map((r) => (r.id === id ? { ...r, ...change } : r)));
  const moveBy = (from: number, delta: -1 | 1) => {
    const to = from + delta;
    if (to >= 0 && to < rows.length) onChange(arrayMove(rows, from, to));
  };

  const nameOf = (id: unknown) => {
    const r = rows.find((x) => x.id === id);
    return r?.label.trim() || noun;
  };
  const place = (id: unknown) =>
    `position ${rows.findIndex((r) => r.id === id) + 1} of ${rows.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${nameOf(active.id)}, at ${place(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is over ${place(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} was moved to ${place(over.id)}.`
        : `${nameOf(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled.`,
  };

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const from = rows.findIndex((r) => r.id === active.id);
    const to = rows.findIndex((r) => r.id === over.id);
    if (from >= 0 && to >= 0) onChange(arrayMove(rows, from, to));
  }

  const listError = errors[""];
  const full = rows.length >= maxRows;

  return (
    <div className="adm-set-rows">
      {rows.length === 0 && empty && <p className="adm-hint">{empty}</p>}
      {rows.length > 0 && (
        <div className="adm-set-cols" aria-hidden="true">
          <span />
          <span>Label</span>
          <span>{targetLabel}</span>
          <span />
        </div>
      )}
      <DndContext
        id={`links-${listId}`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <SortableContext
          items={rows.map((r) => r.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="adm-set-row-list" aria-label={`${noun}s`}>
            {rows.map((r, i) => (
              <Row
                key={r.id}
                row={r}
                index={i}
                count={rows.length}
                noun={noun}
                targetField={targetField}
                targetLabel={targetLabel}
                targetPlaceholder={targetPlaceholder}
                errors={errors}
                canRemove={rows.length > minRows}
                onPatch={(change) => patch(r.id, change)}
                onMoveBy={(d) => moveBy(i, d)}
                onRemove={() => onChange(rows.filter((x) => x.id !== r.id))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
      {listError && (
        <span role="alert" className="adm-m-error">
          {listError}
        </span>
      )}
      <div className="adm-set-row-tools">
        <button
          type="button"
          className="adm-btn"
          disabled={full}
          onClick={() => onChange([...rows, emptyRow()])}
        >
          Add {noun}
        </button>
        {actions}
        {full && (
          <span className="adm-hint">
            Up to {maxRows} {noun}s.
          </span>
        )}
        {!full && minRows > 0 && rows.length <= minRows && (
          <span className="adm-hint">
            Keep at least {minRows === 1 ? "one" : minRows} {noun}.
          </span>
        )}
      </div>
    </div>
  );
}
