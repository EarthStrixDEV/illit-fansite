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
import {
  questionFlag,
  questionName,
  type AdminQuestion,
} from "@/lib/game/admin-view";

type Props = {
  /** In play order. */
  items: AdminQuestion[];
  selectedId: string | null;
  /** Reordering and toggling are paused while a request is running. */
  disabled: boolean;
  onSelect: (id: string) => void;
  onToggleActive: (q: AdminQuestion) => void;
  /** Every question id in the new order. */
  onReorder: (ids: string[]) => void;
};

const Chevron = ({ up }: { up?: boolean }) => (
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
    <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
  </svg>
);

/** A question can be switched on only with a source; switching off is always possible. */
const canToggle = (q: AdminQuestion) =>
  q.isActive || (!q.broken && !!q.quiz.sourceUrl);

function Row({
  q,
  index,
  count,
  selected,
  disabled,
  onSelect,
  onToggleActive,
  onMoveBy,
}: {
  q: AdminQuestion;
  index: number;
  count: number;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onToggleActive: () => void;
  onMoveBy: (delta: -1 | 1) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: q.id, disabled });
  const name = questionName(q, index);
  const flag = questionFlag(q);
  const choices = q.broken ? null : q.quiz.choices.length;

  return (
    <li
      ref={setNodeRef}
      className={`adm-game-row${selected ? " adm-game-row-sel" : ""}${isDragging ? " adm-game-row-drag" : ""}`}
      style={{
        // Rows only move up and down.
        transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
    >
      <span className="adm-game-order">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="adm-ibtn adm-game-handle"
          aria-label={`Drag ${name} to reorder`}
          disabled={disabled}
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
        <button
          type="button"
          className="adm-ibtn"
          aria-label={`Move ${name} up`}
          disabled={disabled || index === 0}
          onClick={() => onMoveBy(-1)}
        >
          <Chevron up />
        </button>
        <button
          type="button"
          className="adm-ibtn"
          aria-label={`Move ${name} down`}
          disabled={disabled || index === count - 1}
          onClick={() => onMoveBy(1)}
        >
          <Chevron />
        </button>
      </span>

      <span className="adm-game-text">
        <span className="adm-game-name">{name}</span>
        <span className="flex flex-wrap items-center gap-1">
          <span className="adm-hint">
            {choices === null ? "Choices unreadable" : `${choices} choices`}
          </span>
          {flag && (
            <span className={`adm-badge adm-badge-${flag.tone}`}>
              {flag.label}
            </span>
          )}
        </span>
      </span>

      <button
        type="button"
        className="adm-chip adm-game-active"
        aria-pressed={q.isActive}
        aria-label={`${q.isActive ? "Active" : "Inactive"}: ${name}`}
        title={
          canToggle(q)
            ? undefined
            : "Add a source link in the editor to make this question active"
        }
        disabled={disabled || !canToggle(q)}
        onClick={onToggleActive}
      >
        {q.isActive ? "Active" : "Inactive"}
      </button>

      <button
        type="button"
        className="adm-btn adm-game-edit"
        aria-pressed={selected}
        aria-label={`Edit ${name}`}
        onClick={onSelect}
      >
        Edit
      </button>
    </li>
  );
}

/**
 * The questions in play order. Reorder with the drag handle (pointer or keyboard: Space, arrows, Space) or the
 * Move up / Move down buttons; every change is reported as the full new order.
 */
export function GameQuestionList({
  items,
  selectedId,
  disabled,
  onSelect,
  onToggleActive,
  onReorder,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const name = (id: unknown) => {
    const i = items.findIndex((q) => q.id === id);
    return i < 0 ? "question" : questionName(items[i], i);
  };
  const place = (id: unknown) =>
    `position ${items.findIndex((q) => q.id === id) + 1} of ${items.length}`;
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${name(active.id)}, at ${place(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} is over ${place(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} was moved to ${place(over.id)}.`
        : `${name(active.id)} was dropped.`,
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  };

  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    onReorder(arrayMove(items, from, to).map((q) => q.id));
  };

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id)
      move(
        items.findIndex((q) => q.id === active.id),
        items.findIndex((q) => q.id === over.id),
      );
  }

  return (
    <DndContext
      id="game-questions-order"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements }}
    >
      <SortableContext
        items={items.map((q) => q.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol className="adm-game-list" aria-label="Quiz questions in play order">
          {items.map((q, i) => (
            <Row
              key={q.id}
              q={q}
              index={i}
              count={items.length}
              selected={q.id === selectedId}
              disabled={disabled}
              onSelect={() => onSelect(q.id)}
              onToggleActive={() => onToggleActive(q)}
              onMoveBy={(d) => move(i, i + d)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
