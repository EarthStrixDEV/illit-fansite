"use client";

import { useId, useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ChevronDown } from "@/components/ui/icons";
import { TiltCard } from "@/components/ui/TiltCard";
import type { MemberSummary } from "@/lib/members/public-types";
import {
  allPositions,
  filterByPosition,
  formatDate,
  sortMembers,
  type MemberSort,
} from "@/lib/members/public-view";
import { MemberCard } from "./MemberCard";

type View = "grid" | "photocard";

const SORTS: { value: MemberSort; label: string }[] = [
  { value: "order", label: "Group order" },
  { value: "age", label: "Age (oldest first)" },
  { value: "name", label: "Name (A–Z)" },
];

/** Members as cards, with a position filter (only when some member has positions), a sort and a card/photocard view. */
export function MemberGrid({
  members,
  basePath = "/members",
}: {
  members: MemberSummary[];
  basePath?: string;
}) {
  const sortId = useId();
  const [position, setPosition] = useState<string | null>(null);
  const [sort, setSort] = useState<MemberSort>("order");
  const [view, setView] = useState<View>("grid");

  const positions = allPositions(members);
  const shown = sortMembers(filterByPosition(members, position), sort);

  if (members.length === 0)
    return <EmptyState>Member profiles are coming soon.</EmptyState>;

  return (
    <div className="flex flex-col gap-8">
      <div className="sticker-card flex flex-wrap items-center justify-between gap-3 p-3 md:sticky md:top-20 md:z-20">
        {positions.length > 0 ? (
          <div
            role="group"
            aria-label="Filter by position"
            className="flex flex-wrap gap-2"
          >
            <button
              type="button"
              className="tab"
              aria-pressed={position === null}
              onClick={() => setPosition(null)}
            >
              All
            </button>
            {positions.map((p) => (
              <button
                key={p}
                type="button"
                className="tab"
                aria-pressed={position === p}
                onClick={() => setPosition(p)}
              >
                {p}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor={sortId} className="text-sm text-muted">
            Sort by
          </label>
          <span className="relative inline-flex">
            <select
              id={sortId}
              value={sort}
              onChange={(e) => setSort(e.target.value as MemberSort)}
              className="min-h-11 cursor-pointer appearance-none rounded-full border-2 border-line bg-surface py-0 pr-10 pl-4 font-display text-sm font-bold text-ink"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2"
            />
          </span>
          <div role="group" aria-label="View" className="flex gap-1">
            {(["grid", "photocard"] as const).map((v) => (
              <button
                key={v}
                type="button"
                className="tab"
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v === "grid" ? "Grid" : "Photocard"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        Showing {shown.length} of {members.length} members
      </p>

      {shown.length === 0 ? (
        <EmptyState>No members match this filter.</EmptyState>
      ) : (
        <ul
          role="list"
          className="m-0 grid list-none grid-cols-5 gap-[22px] p-0 max-[1100px]:grid-cols-3 max-[640px]:grid-cols-2 max-[640px]:gap-3"
        >
          {shown.map((m, i) => (
            <li key={m.slug}>
              {view === "grid" ? (
                <MemberCard member={m} priority={i < 5} basePath={basePath} />
              ) : (
                <PhotocardItem member={m} basePath={basePath} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PhotocardItem({
  member,
  basePath,
}: {
  member: MemberSummary;
  basePath: string;
}) {
  const born = formatDate(member.birthDate);
  const details = [
    born && `Born ${born}`,
    member.nationality,
    member.fact,
  ].filter((line): line is string => Boolean(line));
  return (
    <div className="flex flex-col gap-2.5">
      <TiltCard
        name={member.stageName}
        nativeName={member.nameNative ?? undefined}
        color={member.colorHex}
        image={
          member.avatar
            ? { src: member.avatar.url, alt: member.avatar.alt }
            : undefined
        }
        details={details}
      />
      {member.avatar && (
        <p className="text-xs text-muted">Photo: {member.avatar.credit}</p>
      )}
      <LinkButton
        href={`${basePath}/${member.slug}`}
        variant="secondary"
        className="min-h-11 text-sm"
      >
        View {member.stageName}
      </LinkButton>
    </div>
  );
}
