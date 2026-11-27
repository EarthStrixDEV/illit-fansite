import Link from "next/link";
import type {
  BlogCalendar,
  BlogCard,
  BlogTagCount,
} from "@/lib/blog/public-types";
import { calendarCells, monthLabel, postDate } from "@/lib/blog/public-view";
import { tagColor } from "@/lib/blog/types";
import "@/styles/blog-public.css";

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/** The month calendar (days with a post link to it), the popular tags, and today's post. */
export function BlogSidebar({
  calendar,
  today,
  popular,
  activeTag,
  featured,
  featuredLabel,
  onTag,
}: {
  calendar: BlogCalendar;
  /** `YYYY-MM-DD`, the day the server rendered the page on. */
  today: string;
  popular: BlogTagCount[];
  activeTag: string | null;
  featured: BlogCard | null;
  featuredLabel: string;
  onTag: (slug: string | null) => void;
}) {
  const cells = calendarCells(calendar, today);
  const label = monthLabel(calendar.month);
  return (
    <aside aria-label="Blog sidebar" className="blog-side gap-[22px]">
      {cells.length > 0 && (
        <section
          aria-label={`Posts in ${label}`}
          className="sticker-card flex flex-col gap-2.5 p-[18px]"
        >
          <h2 className="m-0 font-display text-lg font-extrabold">{label}</h2>
          <div
            aria-hidden="true"
            className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-muted"
          >
            {WEEKDAYS.map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((cell, i) =>
              cell.day === null ? (
                <span key={i} aria-hidden="true" />
              ) : cell.post ? (
                <Link
                  key={i}
                  href={`/blog/${cell.post.slug}`}
                  className="blog-cal-day"
                  data-post="true"
                  data-today={cell.today}
                  aria-label={`${cell.day} ${label}: ${cell.post.title}`}
                >
                  {cell.day}
                </Link>
              ) : (
                <span
                  key={i}
                  className="blog-cal-day"
                  data-today={cell.today}
                  aria-label={
                    cell.today ? `${cell.day} ${label}, today` : undefined
                  }
                >
                  {cell.day}
                </span>
              ),
            )}
          </div>
          <span className="text-xs text-muted">Pink days have a post.</span>
        </section>
      )}

      {popular.length > 0 && (
        <section
          aria-label="Popular tags"
          className="sticker-card flex flex-col gap-3 p-[18px]"
        >
          <h2 className="m-0 font-display text-lg font-extrabold">
            Popular tags
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {popular.map((tag) => (
              <button
                key={tag.slug}
                type="button"
                aria-pressed={activeTag === tag.slug}
                onClick={() => onTag(activeTag === tag.slug ? null : tag.slug)}
                className="chip h-8 cursor-pointer border-2 border-transparent aria-pressed:border-[#1e1b3a]"
                style={{ background: tagColor(tag.slug) }}
              >
                {tag.name} · {tag.count}
              </button>
            ))}
          </div>
        </section>
      )}

      {featured && (
        <section
          aria-label={featuredLabel}
          className="flex flex-col gap-2 rounded-[22px] bg-butter p-[18px] text-[#1e1b3a] shadow-[5px_5px_0_#1e1b3a]"
        >
          <h2 className="m-0 text-xs font-bold tracking-[0.1em] uppercase">
            {featuredLabel}
          </h2>
          <span className="font-display text-lg leading-[1.2] font-extrabold">
            {featured.title}
          </span>
          <span className="text-xs">{postDate(featured.publishedAt)}</span>
          <Link
            href={`/blog/${featured.slug}`}
            className="inline-flex min-h-11 items-center text-sm font-bold text-[#1e1b3a] underline underline-offset-4"
          >
            Read now →
          </Link>
        </section>
      )}
    </aside>
  );
}
