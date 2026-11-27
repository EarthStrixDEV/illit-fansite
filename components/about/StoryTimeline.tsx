import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import type { TimelineItem } from "@/lib/about/public-view";

// The artboard's dot colors, cycled down the list.
const DOTS = [
  "#FFE66D",
  "#E0C4FF",
  "#FF4F9A",
  "#B8C8FF",
  "#FFD9A8",
  "#FF8CC0",
  "#8BE8D4",
  "#4D7CFF",
];

/** "Our story so far": releases and tour stops, oldest first. */
export function StoryTimeline({ items }: { items: TimelineItem[] }) {
  return (
    <section aria-labelledby="about-story">
      <h2
        id="about-story"
        className="mb-7 font-display text-[32px] font-extrabold sm:text-[40px]"
      >
        Our story so far
      </h2>
      {items.length === 0 ? (
        <EmptyState>
          Nothing on the timeline yet. Releases and tour stops appear here once
          they are published.
        </EmptyState>
      ) : (
        <ol className="about-tl">
          {items.map((item, i) => (
            <li key={item.key} className="about-tl-item">
              <time className="about-tl-when" dateTime={item.day}>
                {item.when}
              </time>
              <span className="about-tl-rail" aria-hidden="true">
                <span
                  className="about-tl-dot"
                  style={{ background: DOTS[i % DOTS.length] }}
                />
                <span className="about-tl-line" />
              </span>
              <div className="about-tl-body">
                <h3 className="font-display text-xl leading-snug font-extrabold [overflow-wrap:anywhere]">
                  {item.title}
                </h3>
                {item.detail && (
                  <p className="text-[15px] leading-relaxed text-muted">
                    {item.detail}
                  </p>
                )}
                <div className="about-tl-links">
                  {item.links.map((link) => {
                    const label = (
                      <>
                        {link.label}
                        <span className="sr-only"> for {item.title}</span>
                        {link.external && (
                          <span className="sr-only"> (opens in a new tab)</span>
                        )}
                      </>
                    );
                    return link.external ? (
                      <a
                        key={link.href}
                        href={link.href}
                        className="about-tl-link"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {label}
                      </a>
                    ) : (
                      <Link
                        key={link.href}
                        href={link.href}
                        className="about-tl-link"
                      >
                        {label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
