import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Chip } from "@/components/ui/Chip";
import type { MemberProfile } from "@/lib/members/public-types";
import { accentDeep, memberGradient } from "@/lib/members/public-view";

/** The accent variables every member section reads. Set on a wrapper around the whole profile. */
export function accentStyle(colorHex: string): CSSProperties {
  return {
    "--accent": colorHex,
    "--accent-deep": accentDeep(colorHex),
  } as CSSProperties;
}

/** Breadcrumb, portrait, name and a short summary, tinted with the member's fan-picked color. */
export function ProfileHero({
  member,
  basePath = "/members",
}: {
  member: MemberProfile;
  basePath?: string;
}) {
  return (
    <section
      className="dot-grid"
      style={{ backgroundColor: `${member.colorHex}33` }}
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-7 px-6 pt-7 pb-16">
        <nav aria-label="Breadcrumb">
          <ol className="m-0 flex list-none flex-wrap items-center gap-x-2 p-0 text-sm">
            <li>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center text-muted hover:text-ink"
              >
                Home
              </Link>
            </li>
            <li aria-hidden="true" className="text-muted">
              /
            </li>
            <li>
              <Link
                href={basePath}
                className="inline-flex min-h-11 items-center text-muted hover:text-ink"
              >
                Members
              </Link>
            </li>
            <li aria-hidden="true" className="text-muted">
              /
            </li>
            <li aria-current="page" className="font-bold">
              {member.stageName}
            </li>
          </ol>
        </nav>

        <div className="flex flex-wrap items-center gap-12">
          <div
            className="relative aspect-[3/4] max-w-[420px] flex-[1_1_320px] overflow-hidden rounded-[28px] border-8 border-white shadow-[10px_10px_0_var(--accent-deep),0_0_48px_var(--accent)] motion-safe:transition-transform motion-safe:duration-[400ms] motion-safe:ease-(--spring) motion-safe:hover:[transform:perspective(900px)_rotateY(-8deg)_rotateX(4deg)_rotate(-2deg)]"
            style={{ background: memberGradient(member.colorHex) }}
          >
            {member.avatar && (
              <>
                <Image
                  src={member.avatar.url}
                  alt={member.avatar.alt}
                  fill
                  priority
                  sizes="(max-width: 640px) 90vw, 420px"
                  className="object-cover"
                />
                <Chip
                  tone="white"
                  className="absolute bottom-3.5 left-3.5 max-w-[calc(100%-1.75rem)]"
                >
                  <span className="truncate">
                    Photo: {member.avatar.credit}
                  </span>
                </Chip>
              </>
            )}
          </div>

          <div className="flex min-w-0 flex-[999_1_420px] flex-col gap-4">
            <p className="inline-flex items-center gap-2 text-sm text-muted">
              <span
                aria-hidden="true"
                className="block size-[22px] rounded-[7px] border-2 border-white shadow-[0_0_0_1px_var(--line)]"
                style={{ background: member.colorHex }}
              />
              {member.colorHex.toUpperCase()} · fan-picked, not official
            </p>
            <h1 className="font-display text-[clamp(64px,10vw,150px)] leading-[0.85] font-black tracking-[-0.04em] [overflow-wrap:anywhere] text-(--accent-deep) dark:text-(--accent)">
              {member.stageName}
            </h1>
            {member.nameNative && (
              <p className="text-[28px] leading-tight font-semibold">
                {member.nameNative}
              </p>
            )}
            {(member.nationality || member.positions.length > 0) && (
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {member.nationality && (
                  <li>
                    <span
                      className="chip"
                      style={{ background: member.colorHex }}
                    >
                      {member.nationality}
                    </span>
                  </li>
                )}
                {member.positions.map((p) => (
                  <li key={p}>
                    <Chip tone="white">{p}</Chip>
                  </li>
                ))}
              </ul>
            )}
            {member.bio && (
              <div className="flex max-w-[60ch] flex-col gap-3 text-base leading-relaxed">
                {member.bio.split(/\n{2,}/).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
