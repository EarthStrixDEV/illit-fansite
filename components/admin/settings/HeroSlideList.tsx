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
  STATE_LABEL,
  STATE_TONE,
  slideState,
  slideWarning,
  windowLabel,
  type AdminSlide,
} from "@/lib/hero/admin-view";

type Props = {
  /** In carousel order. */
  items: AdminSlide[];
  selectedId: string | null;
  /** Reordering is paused while a save is running. */
  disabled: boolean;
  onSelect: (id: string) => void;
  /** Every slide id in the new order. */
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

/** What names a slide in the list: its headline, or a stand-in while it has none. */
const nameOf = (slide: AdminSlide, index: number) =>
  slide.headline?.trim() || `Slide ${index + 1} (no headline)`;

function Row({
  slide,
  index,
  count,
  selected,
  disabled,
  now,
  onSelect,
  onMoveBy,
}: {
  slide: AdminSlide;
  index: number;
  count: number;
  selected: boolean;
  disabled: boolean;
  now: Date;
  onSelect: () => void;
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
  } = useSortable({ id: slide.id, disabled });
  const state = slideState(slide, now);
  const warning = slideWarning(slide);
  const name = nameOf(slide, index);

  return (
    <li
      ref={setNodeRef}
      className={`adm-hero-row${selected ? " adm-hero-row-sel" : ""}${isDragging ? " adm-hero-row-drag" : ""}`}
      style={{
        // Rows only move up and down.
        transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
    >
      <span className="adm-hero-order">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="adm-ibtn adm-hero-handle"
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

      <span className="adm-thumb adm-ratio-wide adm-hero-thumb">
        {/* eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN */}
        <img src={slide.imageUrl} alt="" loading="lazy" />
      </span>

      <span className="adm-hero-text">
        <span className="adm-hero-name">{name}</span>
        <span className="adm-hint">{windowLabel(slide)}</span>
        <span className="flex flex-wrap gap-1">
          <span className={`adm-badge adm-badge-${STATE_TONE[state]}`}>
            {STATE_LABEL[state]}
          </span>
          {warning && (
            <span className="adm-badge adm-badge-bad">{warning}</span>
          )}
        </span>
      </span>

      <button
        type="button"
        className="adm-btn adm-hero-edit"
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
 * The slides in carousel order. Reorder with the drag handle (pointer or keyboard: Space, arrows, Space) or the
 * Move up / Move down buttons; every change is reported as the full new order.
 */
export function HeroSlideList({
  items,
  selectedId,
  disabled,
  onSelect,
  onReorder,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const now = new Date();

  const name = (id: unknown) => {
    const i = items.findIndex((s) => s.id === id);
    return i < 0 ? "slide" : nameOf(items[i], i);
  };
  const place = (id: unknown) =>
    `position ${items.findIndex((s) => s.id === id) + 1} of ${items.length}`;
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
    onReorder(arrayMove(items, from, to).map((s) => s.id));
  };

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id)
      move(
        items.findIndex((s) => s.id === active.id),
        items.findIndex((s) => s.id === over.id),
      );
  }

  return (
    <DndContext
      id="hero-slides-order"
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ announcements }}
    >
      <SortableContext
        items={items.map((s) => s.id)}
        strategy={verticalListSortingStrategy}
      >
        <ol
          className="adm-hero-list"
          aria-label="Hero slides in carousel order"
        >
          {items.map((s, i) => (
            <Row
              key={s.id}
              slide={s}
              index={i}
              count={items.length}
              selected={s.id === selectedId}
              disabled={disabled}
              now={now}
              onSelect={() => onSelect(s.id)}
              onMoveBy={(d) => move(i, i + d)}
            />
          ))}
        </ol>
      </SortableContext>
    </DndContext>
  );
}
