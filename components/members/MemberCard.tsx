import Image from "next/image";
import Link from "next/link";
import { Chip } from "@/components/ui/Chip";
import type { MemberSummary } from "@/lib/members/public-types";
import { cardTag, memberGradient } from "@/lib/members/public-view";

/**
 * Link card for the members grid: photo (or the member color), name, a lift on hover,
 * and a fact strip that slides up on hover and keyboard focus. The strip is hidden on phones.
 */
export function MemberCard({
  member,
  priority = false,
  basePath = "/members",
}: {
  member: MemberSummary;
  priority?: boolean;
  /** Where member pages live; the dev preview passes its own. */
  basePath?: string;
}) {
  const tag = cardTag(member);
  return (
    <Link
      href={`${basePath}/${member.slug}`}
      aria-label={`${member.stageName} profile`}
      className="group relative block aspect-[3/4] overflow-hidden rounded-[22px] border-[5px] border-white text-white shadow-[0_12px_26px_rgba(30,27,58,0.14)] motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-(--spring) motion-safe:hover:-translate-y-1.5 motion-safe:hover:-rotate-[1.5deg]"
    >
      <span
        className="absolute inset-0 block motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
        style={{ background: memberGradient(member.colorHex) }}
      >
        {member.avatar && (
          <Image
            src={member.avatar.url}
            alt={member.avatar.alt}
            fill
            priority={priority}
            sizes="(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 220px"
            className="object-cover"
          />
        )}
      </span>
      {member.avatar && (
        <Chip
          tone="white"
          className="absolute top-3 left-3 max-w-[calc(100%-1.5rem)] text-xs"
        >
          <span className="truncate">Photo: {member.avatar.credit}</span>
        </Chip>
      )}
      <span className="absolute inset-x-0 bottom-0 block h-[55%] bg-gradient-to-t from-[#1e1b3a]/75 to-transparent" />
      <span className="absolute inset-x-3.5 bottom-3.5 flex flex-col items-start gap-1.5">
        <span className="font-display text-[26px] leading-tight font-extrabold sm:text-[28px]">
          {member.stageName}
        </span>
        {tag && (
          <span
            className="chip max-w-full"
            style={{ background: member.colorHex }}
          >
            <span className="truncate">{tag}</span>
          </span>
        )}
      </span>
      {member.fact && (
        <span className="absolute inset-x-0 bottom-0 block translate-y-full bg-butter p-3.5 text-[13px] leading-normal font-medium text-[#1e1b3a] opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 max-sm:hidden motion-safe:transition-[transform,opacity] motion-safe:duration-300 motion-safe:ease-(--spring)">
          {member.fact}
        </span>
      )}
    </Link>
  );
}
