import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AnswerButton } from "@/components/ui/AnswerButton";
import { Button } from "@/components/ui/Button";
import { Carousel, type Slide } from "@/components/ui/Carousel";
import { Chip } from "@/components/ui/Chip";
import { Countdown } from "@/components/ui/Countdown";
import { EmptyState } from "@/components/ui/EmptyState";
import { EventCard } from "@/components/ui/EventCard";
import { ChevronRight } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";
import { Loader } from "@/components/ui/Loader";
import { Skeleton } from "@/components/ui/Skeleton";
import { TiltCard } from "@/components/ui/TiltCard";
import { Tooltip } from "@/components/ui/Tooltip";
import { ModalDemo, TabDemo, ToastDemo } from "./demos";

export const metadata = { title: "UI kit", robots: { index: false } };

const SWATCHES = [
  { name: "pop", hex: "#FF4F9A", note: "fills, active" },
  { name: "pop-ink", hex: "#C0156A", note: "pink text" },
  { name: "blue", hex: "#4D7CFF", note: "ink #2F5BE0" },
  { name: "mint", hex: "#8BE8D4", note: "correct" },
  { name: "butter", hex: "#FFE66D", note: "highlight" },
  { name: "ink / muted", hex: "#1E1B3A", note: "#1E1B3A · #5E5A78" },
];

const ERAS = [
  {
    id: "srm",
    title: "Super Real Me",
    kind: "EP",
    date: "Mar 25, 2024",
    lead: "Magnetic",
    grad: "linear-gradient(135deg,#FF8CC0,#FF4F9A 55%,#4D7CFF)",
  },
  {
    id: "ily",
    title: "I'll Like You",
    kind: "EP",
    date: "Oct 21, 2024",
    lead: "Cherish (My Love)",
    grad: "linear-gradient(135deg,#FFB3D1,#B8C8FF)",
  },
  {
    id: "bomb",
    title: "bomb",
    kind: "EP",
    date: "Jun 16, 2025",
    lead: "Do the Dance",
    grad: "linear-gradient(135deg,#FFE66D,#FF8CC0)",
  },
];

const SLIDES: Slide[] = ERAS.map((era) => ({
  id: era.id,
  label: era.title,
  content: (
    <div
      className="flex h-full items-center justify-center px-10"
      style={{ background: era.grad }}
    >
      <span className="text-center font-display text-[clamp(56px,10vw,150px)] leading-[0.95] font-black tracking-[-0.03em] text-white/75">
        {era.title}
      </span>
    </div>
  ),
  caption: (
    <>
      <span className="block font-display text-[22px] font-extrabold">
        {era.title}
      </span>
      <span className="text-[13px] text-muted">
        {era.kind} · {era.date} · “{era.lead}”
      </span>
    </>
  ),
}));

const Panel = ({
  title,
  children,
  wide,
}: {
  title: string;
  children: ReactNode;
  wide?: boolean;
}) => (
  <section
    className={`sticker-card flex flex-col gap-5 rounded-3xl p-7 ${wide ? "lg:col-span-2" : ""}`}
  >
    <h2 className="font-display text-2xl font-extrabold">{title}</h2>
    {children}
  </section>
);

const Labeled = ({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col items-start gap-2">
    {label && (
      <span className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
        {label}
      </span>
    )}
    {children}
  </div>
);

const NEXT_EVENT = "2027-03-24T15:00:00Z"; // GLLIT anniversary, Mar 25 00:00 KST

export default function KitPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <div className="mx-auto flex max-w-[1600px] flex-col gap-8 px-6 py-12 lg:px-16">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-bold tracking-[0.08em] text-pop-ink uppercase">
              ILLIT fan site
            </span>
            <h1 className="font-display text-5xl font-black tracking-[-0.03em] sm:text-6xl">
              UI kit &amp;{" "}
              <span className="inline-block -rotate-2 rounded-[14px] bg-pop px-3 text-[#1e1b3a]">
                states
              </span>
            </h1>
          </div>
          <p className="max-w-[520px] text-sm leading-relaxed text-muted">
            Sticker style: white 4px outlines, hard offset shadows in ink or pop
            pink, and a small tilt on hover. Focus is a 3px blue ring. Reduced
            motion turns off tilt, spin and confetti.
          </p>
        </header>

        <Panel title="Tokens" wide>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
            {SWATCHES.map((s) => (
              <Labeled key={s.name} label="">
                <span
                  className="block h-[72px] w-full rounded-2xl border-2 border-[#1e1b3a]"
                  style={{ background: s.hex }}
                />
                <strong className="text-[13px]">{s.name}</strong>
                <span className="text-xs text-muted">
                  {s.hex} · {s.note}
                </span>
              </Labeled>
            ))}
            <Labeled label="">
              <span className="dot-grid block h-[72px] w-full rounded-2xl border border-line bg-ground" />
              <strong className="text-[13px]">ground</strong>
              <span className="text-xs text-muted">#F6F8FF + dot grid</span>
            </Labeled>
          </div>
          <div className="flex flex-wrap items-end gap-12">
            <Labeled label="Type">
              <div className="flex flex-wrap items-baseline gap-6">
                <span className="font-display text-[44px] font-black">
                  Rubik 900
                </span>
                <span className="text-lg">IBM Plex Sans KR · 아일릿</span>
                <span className="font-signature text-4xl">Signature</span>
              </div>
            </Labeled>
            <Labeled label="Shadows">
              <div className="flex gap-4">
                <span className="block h-14 w-24 rounded-2xl bg-surface shadow-sticker" />
                <span className="block h-14 w-24 rounded-2xl bg-white shadow-[0_0_0_3px_#1e1b3a,5px_5px_0_#1e1b3a]" />
                <span className="block h-14 w-24 rounded-2xl bg-[#1e1b3a] shadow-[6px_6px_0_#ff4f9a]" />
              </div>
            </Labeled>
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <Panel title="Buttons">
            <div className="flex flex-wrap gap-5">
              <Labeled label="Default">
                <Button>Listen Now</Button>
              </Labeled>
              <Labeled label="Hover">
                <Button className="is-hover">Listen Now</Button>
              </Labeled>
              <Labeled label="Pressed">
                <Button className="is-pressed">Listen Now</Button>
              </Labeled>
              <Labeled label="Focus">
                <Button className="is-focus">Listen Now</Button>
              </Labeled>
              <Labeled label="Disabled">
                <Button disabled>Listen Now</Button>
              </Labeled>
              <Labeled label="Loading">
                <Button loading>Loading</Button>
              </Labeled>
            </div>
            <div className="flex flex-wrap gap-5">
              <Labeled label="Secondary">
                <Button variant="secondary">Meet the Members</Button>
              </Labeled>
              <Labeled label="Hover">
                <Button variant="secondary" className="is-hover">
                  Meet the Members
                </Button>
              </Labeled>
              <Labeled label="Focus">
                <Button variant="secondary" className="is-focus">
                  Meet the Members
                </Button>
              </Labeled>
              <Labeled label="Icon">
                <IconButton label="Next">
                  <ChevronRight />
                </IconButton>
              </Labeled>
            </div>
          </Panel>

          <Panel title="Tabs & chips">
            <Labeled label="Tabs · default / active">
              <TabDemo />
            </Labeled>
            <Labeled label="Chips & status">
              <div className="flex flex-wrap gap-2">
                <Chip tone="blush">Era Recap</Chip>
                <Chip tone="sky">Trivia</Chip>
                <Chip tone="pop">Upcoming</Chip>
                <Chip tone="soldout">Sold out</Chip>
                <Chip tone="past">Past</Chip>
                <Chip tone="ink">AI</Chip>
              </div>
            </Labeled>
            <Labeled label="Skeleton">
              <div aria-busy="true">
                <Skeleton className="aspect-[3/4] w-40" />
              </div>
            </Labeled>
          </Panel>

          <Panel title="Photocards" wide>
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
              <TiltCard
                name="Wonhee"
                nativeName="원희"
                color="#A8EBD9"
                rarity="Holo"
                details={[
                  "Born Jun 26, 2007",
                  "South Korean",
                  "Scouted near Seoul Express Bus Terminal.",
                ]}
              />
              <TiltCard
                name="Wonhee"
                nativeName="원희"
                color="#A8EBD9"
                rarity="Holo"
                defaultFlipped
                details={[
                  "Born Jun 26, 2007",
                  "South Korean",
                  "Scouted near Seoul Express Bus Terminal.",
                ]}
              />
              <TiltCard
                name="Iroha"
                nativeName="이로하 · いろは"
                color="#E0C4FF"
                rarity="Common"
                details={[
                  "Born Feb 4, 2008",
                  "Japanese",
                  "Moved to South Korea at 11 to train.",
                ]}
              />
            </div>
            <p className="text-[13px] text-muted">
              Tilt with your mouse, click to flip. Card colors are fan-picked,
              not official.
            </p>
          </Panel>

          <Panel title="Events & game" wide>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <EventCard
                title="[EVENT NAME]"
                place="[CITY] · [VENUE]"
                startsAt="2026-12-20T18:00:00+09:00"
                status="upcoming"
              />
              <EventCard
                title="Press Start 2026"
                place="Hong Kong · AsiaWorld-Expo Hall 10"
                startsAt="2026-08-22T18:00:00+08:00"
                status="past"
              />
              <EventCard
                title="[EVENT NAME]"
                place="[CITY] · [VENUE]"
                startsAt="2027-01-10T15:00:00+09:00"
                status="soldout"
              />
              <EventCard
                title="[EVENT NAME]"
                place="[CITY] · [VENUE]"
                startsAt="2027-02-01T15:00:00+09:00"
                status="cancelled"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Labeled label="Answer">
                <AnswerButton>Wonhee</AnswerButton>
              </Labeled>
              <Labeled label="Hover">
                <AnswerButton className="is-hover">Wonhee</AnswerButton>
              </Labeled>
              <Labeled label="Correct">
                <AnswerButton state="correct">Wonhee</AnswerButton>
              </Labeled>
              <Labeled label="Wrong · shake">
                <AnswerButton state="wrong">Minju</AnswerButton>
              </Labeled>
            </div>
          </Panel>

          <Panel title="Small widgets" wide>
            <div className="flex flex-wrap items-end gap-10">
              <Labeled label="Toast · 3s">
                <ToastDemo />
              </Labeled>
              <Labeled label="Tooltip · hover or focus">
                <Tooltip label="Record Store">
                  <Button variant="secondary">Record Store</Button>
                </Tooltip>
              </Labeled>
              <Labeled label="Loader · 60%">
                <Loader value={60} />
              </Labeled>
              <Labeled label="Empty state">
                <EmptyState>Nothing announced here yet.</EmptyState>
              </Labeled>
              <Labeled label="Modal / bottom sheet">
                <ModalDemo />
              </Labeled>
            </div>
            <Labeled label="Countdown · to Mar 25, 2027 00:00 KST">
              <div className="rounded-[28px] bg-butter p-6 text-[#1e1b3a] shadow-[6px_6px_0_#1e1b3a]">
                <Countdown target={NEXT_EVENT} />
              </div>
            </Labeled>
          </Panel>
        </div>
      </div>

      <Carousel title="Every era" slides={SLIDES} />
    </>
  );
}
