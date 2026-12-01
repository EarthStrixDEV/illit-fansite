import Image from "next/image";
import type { CSSProperties } from "react";
import { LinkButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { ChevronDown, Star } from "@/components/ui/icons";
import type { HomeMember } from "@/lib/home/types";
import { memberGradient } from "@/lib/members/public-view";
import "@/styles/home.css";

/** Where each polaroid sits in the collage: left (%), top (px) and tilt (deg). */
const SPOTS = [
  { x: 2, y: 20, r: -8 },
  { x: 36, y: 0, r: 4 },
  { x: 66, y: 60, r: 9 },
  { x: 14, y: 250, r: 6 },
  { x: 52, y: 280, r: -5 },
] as const;

function Polaroid({
  member,
  spot,
  index,
}: {
  member: HomeMember;
  spot: (typeof SPOTS)[number];
  index: number;
}) {
  return (
    <div
      className="home-polaroid"
      style={
        {
          // Keep the card inside a narrow column: it never starts closer than one card width to the right edge.
          left: `min(${spot.x}%, calc(100% - 170px))`,
          top: spot.y,
          "--tilt": `${spot.r}deg`,
          animationDelay: `${-index * 0.8}s`,
        } as CSSProperties
      }
    >
      <div
        className="relative aspect-[4/5] overflow-hidden rounded-md"
        style={{ background: memberGradient(member.colorHex) }}
      >
        {member.avatar && (
          <>
            <Image
              src={member.avatar.url}
              alt=""
              fill
              sizes="170px"
              // The first polaroids are in the first viewport on phone and desktop: fetch them early.
              priority={index < 2}
              className="object-cover"
            />
            <span className="absolute inset-x-1 bottom-1 rounded bg-[#1e1b3a]/70 px-1.5 py-0.5 text-[10px] leading-tight text-white">
              Photo: {member.avatar.credit}
            </span>
          </>
        )}
      </div>
      <span className="absolute inset-x-0 bottom-1 text-center font-signature text-[22px]">
        {member.stageName}
      </span>
    </div>
  );
}

/** The big ILLIT wordmark with a collage of the members (their photo when licensed, else their color) and two links. */
export function Hero({
  members,
  fandomName,
  hasMusic,
}: {
  members: HomeMember[];
  fandomName: string;
  /** Whether the page has the title-tracks section to jump to. */
  hasMusic: boolean;
}) {
  const collage = members.slice(0, SPOTS.length);
  return (
    <section
      aria-label="Welcome"
      className="relative flex min-h-[760px] items-center overflow-hidden max-sm:min-h-0"
    >
      <Star
        size={140}
        fill="#FFE66D"
        className="absolute top-[60px] -left-[30px] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
      />
      <Star
        size={90}
        fill="#8BE8D4"
        className="absolute right-[6%] bottom-[60px] motion-safe:animate-[spin_14s_linear_infinite_reverse]"
      />
      <div
        className="relative mx-auto grid w-full max-w-[1200px] items-center gap-10 px-6 pt-16 pb-28"
        style={{
          gridTemplateColumns:
            collage.length > 0
              ? "repeat(auto-fit, minmax(min(440px, 100%), 1fr))"
              : "1fr",
        }}
      >
        <div className="flex flex-col gap-[22px]">
          <Chip tone="butter" className="-rotate-2 self-start">
            Unofficial fan site · for {fandomName}
          </Chip>
          <h1 className="m-0 font-display text-[clamp(96px,15vw,196px)] leading-[0.82] font-black tracking-[-0.04em]">
            ILL<span className="text-pop">I</span>T
          </h1>
          <p className="m-0 text-[22px] font-semibold">아일릿 · Belift Lab</p>
          <p className="m-0 max-w-[44ch] text-[17px] leading-[1.7] text-muted">
            Music, members, tour dates and fan notes in one place. Made by fans,
            not affiliated with the group or the label.
          </p>
          <div className="flex flex-wrap gap-3.5 pt-1.5">
            <LinkButton href={hasMusic ? "#music" : "/music"}>
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"
                  fill="currentColor"
                />
              </svg>
              Listen now
            </LinkButton>
            <LinkButton href="/members" variant="secondary">
              Meet the members
            </LinkButton>
          </div>
        </div>
        {collage.length > 0 && (
          <div
            aria-hidden="true"
            className="relative h-[520px] max-sm:h-[470px]"
          >
            {collage.map((member, i) => (
              <Polaroid
                key={member.slug}
                member={member}
                spot={SPOTS[i]}
                index={i}
              />
            ))}
          </div>
        )}
      </div>
      <a
        href="#home-content"
        aria-label="Scroll down"
        className="sticker-card absolute bottom-7 left-1/2 -ml-6 flex size-12 items-center justify-center rounded-full text-ink max-sm:hidden"
      >
        <ChevronDown />
      </a>
    </section>
  );
}
