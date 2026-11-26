import type { MemberFact } from "@/lib/members/public-types";

const ROTATIONS = [-2, 1.5, -1, 2];

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

/** Facts as sticker cards. Each one links to its source; the database requires a source on published members. */
export function FactList({
  facts,
  name,
}: {
  facts: MemberFact[];
  name: string;
}) {
  return (
    <section aria-labelledby="facts-heading" className="flex flex-col gap-5">
      <h2
        id="facts-heading"
        className="font-display text-[40px] leading-tight font-extrabold"
      >
        Fun facts
      </h2>
      {facts.length === 0 ? (
        <p className="text-muted">No facts about {name} yet.</p>
      ) : (
        <ul className="m-0 grid list-none gap-5 p-1.5 [grid-template-columns:repeat(auto-fill,minmax(min(260px,100%),1fr))]">
          {facts.map((fact, i) => (
            <li
              key={fact.id}
              className="flex flex-col gap-3 rounded-[22px] border-4 border-white p-[22px] text-[#1e1b3a] shadow-[0_12px_24px_rgba(30,27,58,0.12)]"
              style={{
                background: i % 2 ? "#ffffff" : "var(--accent)",
                rotate: `${ROTATIONS[i % ROTATIONS.length]}deg`,
              }}
            >
              <span className="text-xs font-bold tracking-[0.08em] uppercase opacity-70">
                {fact.label}
              </span>
              <span className="text-base leading-relaxed font-medium">
                {fact.value}
              </span>
              {fact.sourceUrl && (
                <a
                  href={fact.sourceUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                  className="mt-auto inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2"
                >
                  Source: {hostOf(fact.sourceUrl)}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
