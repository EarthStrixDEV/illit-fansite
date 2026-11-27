"use client";

import { BlogBoard } from "@/components/blog/BlogBoard";
import type {
  BlogCalendar,
  BlogCard,
  BlogPage,
  BlogTagCount,
} from "@/lib/blog/public-types";
import { samplePage } from "./sample-data";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The real board with a sample loader in place of /api/blog. It answers after a short pause, like a network call
 * would. With `fail` every load after the first page fails, to show the retry state.
 */
export function PreviewBoard({
  initial,
  tags,
  featured,
  featuredLabel,
  calendar,
  today,
  initialTag,
  fail,
}: {
  initial: BlogPage;
  tags: BlogTagCount[];
  featured: BlogCard | null;
  featuredLabel: string;
  calendar: BlogCalendar;
  today: string;
  initialTag: string | null;
  fail: boolean;
}) {
  return (
    <BlogBoard
      initial={initial}
      tags={tags}
      featured={featured}
      featuredLabel={featuredLabel}
      calendar={calendar}
      today={today}
      initialTag={initialTag}
      fetchPage={async (query) => {
        await wait(250);
        if (fail) throw new Error("Sample failure");
        return samplePage(query);
      }}
    />
  );
}
