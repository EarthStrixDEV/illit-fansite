import Link from "next/link";
import { Star } from "@/components/ui/icons";
import { splitTitle } from "@/lib/about/public-view";

/**
 * Breadcrumb and the page's h1. The title is the About page's own; without a published page it is the site name
 * and a short note says the text is still to come.
 */
export function AboutHero({
  title,
  missingPage,
}: {
  title: string;
  missingPage: boolean;
}) {
  const { lead, last } = splitTitle(title);
  return (
    <section className="dot-grid relative overflow-hidden px-6 pt-12 pb-10 sm:pt-14">
      <Star
        size={120}
        fill="#FFE66D"
        className="absolute top-10 left-[5%] max-md:hidden motion-safe:animate-[spin_14s_linear_infinite]"
      />
      <Star
        size={80}
        fill="#8BE8D4"
        className="absolute right-[7%] bottom-6 max-md:hidden motion-safe:animate-[spin_14s_linear_infinite_reverse]"
      />
      <div className="relative mx-auto flex max-w-[900px] flex-col items-center gap-5 text-center">
        <nav aria-label="Breadcrumb" className="text-sm text-muted">
          <ol className="flex items-center gap-2">
            <li>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center rounded-lg px-1 hover:text-ink"
              >
                Home
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-bold text-ink">
              About
            </li>
          </ol>
        </nav>
        <h1 className="font-display text-[clamp(52px,11vw,128px)] leading-[0.95] font-black tracking-[-0.04em] text-balance [overflow-wrap:anywhere]">
          {lead}
          <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
            {last}
          </span>
        </h1>
        {missingPage && (
          <p className="max-w-[48ch] text-[17px] leading-relaxed text-muted">
            The About text has not been published yet. Check back soon.
          </p>
        )}
      </div>
    </section>
  );
}
