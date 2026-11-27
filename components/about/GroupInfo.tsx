import type { InfoCard } from "@/lib/about/public-view";

// Fixed tints and tilts per card, taken from the artboard. Text on them stays dark in both themes.
const LOOK: Record<InfoCard["key"], { bg: string; rotate: number }> = {
  debut: { bg: "#FFB3D1", rotate: -1.5 },
  fandom: { bg: "#FFE66D", rotate: 1.5 },
  members: { bg: "#A8EBD9", rotate: -0.5 },
  latest: { bg: "#B8C8FF", rotate: 1 },
};

/** Facts about the group that come from the database or settings. Renders nothing when there are no cards. */
export function GroupInfo({ cards }: { cards: InfoCard[] }) {
  if (cards.length === 0) return null;
  return (
    <section
      aria-labelledby="about-info"
      className="rounded-[22px] bg-surface p-6 shadow-sticker sm:p-8"
    >
      <h2
        id="about-info"
        className="mb-[22px] font-display text-[32px] font-extrabold"
      >
        Group info
      </h2>
      <dl className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr))]">
        {cards.map((c) => (
          <div
            key={c.key}
            className="flex min-w-0 flex-col gap-1.5 rounded-[18px] p-[18px] text-[#1e1b3a]"
            style={{
              background: LOOK[c.key].bg,
              transform: `rotate(${LOOK[c.key].rotate}deg)`,
            }}
          >
            <dt className="text-[13px] font-semibold">{c.label}</dt>
            <dd className="font-display text-2xl leading-tight font-black [overflow-wrap:anywhere]">
              {c.value}
            </dd>
            {c.sub && <dd className="text-[13px]">{c.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}
