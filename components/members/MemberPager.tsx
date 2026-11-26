import Link from "next/link";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import type { MemberSummary } from "@/lib/members/public-types";
import { memberGradient } from "@/lib/members/public-view";

const pill = "btn btn-secondary min-h-16 gap-3 text-base";

function Swatch({ member }: { member: MemberSummary }) {
  return (
    <span
      aria-hidden="true"
      className="block size-10 rounded-xl border-2 border-white"
      style={{ background: memberGradient(member.colorHex) }}
    />
  );
}

/** Previous and next member, plus a way back to the list. `base` is the members page path. */
export function MemberPager({
  prev,
  next,
  basePath = "/members",
}: {
  prev: MemberSummary | null;
  next: MemberSummary | null;
  basePath?: string;
}) {
  return (
    <nav
      aria-label="Members"
      className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-line pt-6"
    >
      {prev ? (
        <Link
          href={`${basePath}/${prev.slug}`}
          className={`${pill} pr-5 pl-2.5`}
        >
          <ChevronLeft size={16} />
          <Swatch member={prev} />
          <span className="flex flex-col items-start gap-0.5">
            <span className="text-[11px] font-semibold text-muted">
              Previous
            </span>
            {prev.stageName}
          </span>
        </Link>
      ) : (
        <span />
      )}
      <Link href={basePath} className="btn text-muted">
        Back to all members
      </Link>
      {next ? (
        <Link
          href={`${basePath}/${next.slug}`}
          className={`${pill} pr-2.5 pl-5`}
        >
          <span className="flex flex-col items-end gap-0.5">
            <span className="text-[11px] font-semibold text-muted">Next</span>
            {next.stageName}
          </span>
          <Swatch member={next} />
          <ChevronRight size={16} />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
