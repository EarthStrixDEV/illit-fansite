import { Chip, type ChipTone } from "@/components/ui/Chip";

// Fixed site copy: it describes this project, so it does not come from the CMS.
const BUILT_WITH: { label: string; tone: ChipTone; className?: string }[] = [
  { label: "Next.js App Router", tone: "blush" },
  { label: "TypeScript", tone: "sky" },
  { label: "Tailwind CSS", tone: "mint" },
  { label: "Framer Motion", tone: "butter" },
  {
    label: "React Three Fiber + drei",
    tone: "white",
    className: "bg-[#f0e6ff]",
  },
];

export function AboutSite() {
  return (
    <section
      aria-labelledby="about-site"
      className="grid gap-6 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]"
    >
      <div className="flex flex-col gap-3.5">
        <h2
          id="about-site"
          className="font-display text-[32px] font-extrabold sm:text-[40px]"
        >
          About this site
        </h2>
        <p className="text-base leading-[1.8] text-muted">
          ILLIT·GLLIT is an unofficial fan project made by GLLIT, for GLLIT. It
          gathers verified information in one bright, friendly place. Nothing
          here is official, and the AI blog is always labeled as fan content.
        </p>
      </div>
      <div className="flex flex-col gap-3 self-start rounded-[22px] bg-surface p-6 shadow-sticker">
        <h3 className="text-xs font-bold tracking-[0.1em] text-muted uppercase">
          Built with
        </h3>
        <ul className="flex flex-wrap gap-2">
          {BUILT_WITH.map((t) => (
            <li key={t.label}>
              <Chip tone={t.tone} className={t.className}>
                {t.label}
              </Chip>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
