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
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  formatBirthday,
  STATUS_LABEL,
  STATUS_TONE,
  type AdminMember,
} from "@/lib/members/admin-view";

type Props = {
  /** In display order. */
  items: AdminMember[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Move one member to the place of another (drag and drop). */
  onMoveTo: (activeId: string, overId: string) => void;
  /** Move one member a step up (-1) or down (+1). */
  onMoveBy: (id: string, delta: -1 | 1) => void;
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

function Row({
  member,
  index,
  count,
  selected,
  onSelect,
  onMoveBy,
}: {
  member: AdminMember;
  index: number;
  count: number;
  selected: boolean;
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
  } = useSortable({ id: member.id });
  const { filled, total, ready } = member.completeness;
  const tone = STATUS_TONE[member.status];

  return (
    <tr
      ref={setNodeRef}
      className={`adm-m-row${selected ? " adm-m-row-sel" : ""}${isDragging ? " adm-m-row-drag" : ""}`}
      data-slug={member.slug}
      style={{
        // Rows only move up and down.
        transform: CSS.Transform.toString(transform && { ...transform, x: 0 }),
        transition,
      }}
    >
      <td>
        <button
          type="button"
          className="adm-m-rowbtn"
          aria-pressed={selected}
          aria-label={`Edit ${member.stageName}`}
          onClick={onSelect}
        >
          <span
            className="adm-m-swatch"
            style={{
              backgroundColor: member.colorHex,
              backgroundImage: member.avatarUrl
                ? `url("${member.avatarUrl}")`
                : undefined,
            }}
            aria-hidden="true"
          />
          <span className="flex flex-col">
            <span>{member.stageName}</span>
            <span className="adm-m-sub">{member.nameNative ?? "—"}</span>
          </span>
        </button>
      </td>
      <td className="adm-mono adm-m-hide-sm text-[13px]">
        {formatBirthday(member.birthDate)}
      </td>
      <td className="adm-m-hide-sm">{member.nationality ?? "—"}</td>
      <td className="adm-m-hide-sm">
        <span className="flex items-center gap-2">
          <span className="adm-m-bar" aria-hidden="true">
            <span style={{ width: `${(filled / total) * 100}%` }} />
          </span>
          <span className="adm-mono text-xs text-[var(--muted)]">
            <span className="sr-only">Complete </span>
            {filled}/{total}
          </span>
        </span>
      </td>
      <td>
        <span className="flex flex-wrap gap-1">
          <span className={`adm-badge adm-badge-${tone}`}>
            {STATUS_LABEL[member.status]}
          </span>
          <span
            className={`adm-badge ${ready ? "adm-badge-ok" : "adm-badge-warn"}`}
          >
            {ready ? "Ready" : "Needs data"}
          </span>
        </span>
      </td>
      <td>
        <span className="adm-m-order">
          <button
            type="button"
            ref={setActivatorNodeRef}
            className="adm-ibtn adm-m-handle"
            aria-label={`Drag ${member.stageName} to reorder`}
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
            aria-label={`Move ${member.stageName} up`}
            disabled={index === 0}
            onClick={() => onMoveBy(-1)}
          >
            <Chevron up />
          </button>
          <button
            type="button"
            className="adm-ibtn"
            aria-label={`Move ${member.stageName} down`}
            disabled={index === count - 1}
            onClick={() => onMoveBy(1)}
          >
            <Chevron />
          </button>
        </span>
      </td>
    </tr>
  );
}

/**
 * The member list. Reorder with the drag handle (pointer or keyboard: Space, arrows, Space) or the
 * Move up / Move down buttons. The new order is only kept locally; the parent saves it.
 */
export function MemberTable({
  items,
  selectedId,
  onSelect,
  onMoveTo,
  onMoveBy,
}: Props) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const name = (id: unknown) =>
    items.find((m) => m.id === id)?.stageName ?? "member";
  const place = (id: unknown) =>
    `position ${items.findIndex((m) => m.id === id) + 1} of ${items.length}`;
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

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id)
      onMoveTo(String(active.id), String(over.id));
  }

  return (
    <div className="adm-table-scroll">
      <DndContext
        id="members-order"
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        accessibility={{ announcements }}
      >
        <table className="adm-table adm-m-table">
          <thead>
            <tr>
              <th scope="col">Member</th>
              <th scope="col" className="adm-m-hide-sm">
                Birthday
              </th>
              <th scope="col" className="adm-m-hide-sm">
                Nationality
              </th>
              <th scope="col" className="adm-m-hide-sm">
                Complete
              </th>
              <th scope="col">Status</th>
              <th scope="col">Order</th>
            </tr>
          </thead>
          <SortableContext
            items={items.map((m) => m.id)}
            strategy={verticalListSortingStrategy}
          >
            <tbody>
              {items.map((m, i) => (
                <Row
                  key={m.id}
                  member={m}
                  index={i}
                  count={items.length}
                  selected={m.id === selectedId}
                  onSelect={() => onSelect(m.id)}
                  onMoveBy={(d) => onMoveBy(m.id, d)}
                />
              ))}
            </tbody>
          </SortableContext>
        </table>
      </DndContext>
    </div>
  );
}
