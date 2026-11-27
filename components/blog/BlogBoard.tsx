"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tab, TabGroup } from "@/components/ui/Tab";
import { Star } from "@/components/ui/icons";
import type {
  BlogCalendar,
  BlogCard,
  BlogFetcher,
  BlogPage,
  BlogTagCount,
} from "@/lib/blog/public-types";
import { cleanQuery, popularTags, tagToSearch } from "@/lib/blog/public-view";
import { BLOG_PAGE_SIZE } from "@/lib/blog/types";
import "@/styles/blog-public.css";
import { fetchBlogFromApi } from "./api-client";
import { AiNote } from "./AiNote";
import { BlogSidebar } from "./BlogSidebar";
import { FeaturedPost } from "./FeaturedPost";
import { PostGrid } from "./PostCard";

type View = { tag: string | null; q: string | null };
type Feed = { items: BlogCard[]; next: string | null };
type Phase = "idle" | "loading" | "error";

const SEARCH_DELAY_MS = 350;

/**
 * The whole /blog page body. The first page, the tags, the featured post and the calendar come from the server
 * through props; `fetchPage` loads everything after that (the site uses /api/blog, the dev preview passes a sample
 * loader). The tag filter lives in the URL (`?tag=`); the search text does not.
 *
 * The featured post (the newest) is shown above the grid only while no tag and no search is set, and the grid
 * leaves it out then, so it never appears twice.
 */
export function BlogBoard({
  initial,
  tags,
  featured,
  featuredLabel,
  calendar,
  today,
  initialTag,
  fetchPage = fetchBlogFromApi,
}: {
  initial: BlogPage;
  tags: BlogTagCount[];
  featured: BlogCard | null;
  /** "Today's post" when it was published today, else "Latest post". */
  featuredLabel: string;
  calendar: BlogCalendar;
  /** `YYYY-MM-DD` the page was rendered on. */
  today: string;
  initialTag: string | null;
  fetchPage?: BlogFetcher;
}) {
  const [view, setView] = useState<View>({ tag: initialTag, q: null });
  const [draft, setDraft] = useState("");
  const [feed, setFeed] = useState<Feed>({
    items: initial.items,
    next: initial.nextCursor,
  });
  const [phase, setPhase] = useState<Phase>("idle");
  // Bumps when the filters change, so a late answer for the old filters is dropped and never mixed in.
  const run = useRef(0);
  const inflight = useRef<number | null>(null);

  // Shown only while nothing narrows the list; the grid then leaves it out (see `excludeFor`).
  const topPost = !view.tag && !view.q ? featured : null;
  const excludeFor = useCallback(
    (v: View) => (featured && !v.tag && !v.q ? featured.slug : null),
    [featured],
  );

  /** Loads the page after `cursor` (null: the first) for the filters of `v` and appends it to the feed. */
  const loadPage = useCallback(
    async (v: View, cursor: string | null) => {
      const mine = run.current;
      if (inflight.current === mine) return;
      inflight.current = mine;
      setPhase("loading");
      try {
        const page = await fetchPage({
          tag: v.tag,
          q: v.q,
          exclude: excludeFor(v),
          cursor,
          limit: BLOG_PAGE_SIZE,
        });
        if (mine !== run.current) return;
        setFeed((f) => ({
          items: [...f.items, ...page.items],
          next: page.nextCursor,
        }));
        setPhase("idle");
      } catch {
        if (mine === run.current) setPhase("error");
      } finally {
        if (inflight.current === mine) inflight.current = null;
      }
    },
    [fetchPage, excludeFor],
  );

  const changeView = useCallback(
    (next: View) => {
      run.current += 1;
      setView(next);
      setFeed({ items: [], next: null });
      const url = new URL(window.location.href);
      url.search = tagToSearch(next.tag);
      window.history.replaceState(window.history.state, "", url);
      void loadPage(next, null);
    },
    [loadPage],
  );

  // Search as you type, after a short pause. Enter searches at once (see `submitSearch`).
  const commitQuery = useCallback(
    (text: string) => {
      const q = cleanQuery(text);
      if (q !== view.q) changeView({ tag: view.tag, q });
    },
    [view, changeView],
  );
  useEffect(() => {
    const id = setTimeout(() => commitQuery(draft), SEARCH_DELAY_MS);
    return () => clearTimeout(id);
  }, [draft, commitQuery]);

  const pickTag = (tag: string | null) => {
    if (tag !== view.tag) changeView({ tag, q: view.q });
  };

  const loading = phase === "loading";
  const filtered = view.tag !== null || view.q !== null;
  const nothingAtAll =
    tags.length === 0 &&
    featured === null &&
    feed.items.length === 0 &&
    !filtered &&
    !loading;
  const noMatches =
    !nothingAtAll &&
    feed.items.length === 0 &&
    !loading &&
    (filtered || topPost === null);
  const activeTag = tags.find((t) => t.slug === view.tag);
  const count = feed.items.length + (topPost ? 1 : 0);
  const status = loading
    ? "Loading posts…"
    : `${count} ${count === 1 ? "post" : "posts"}${activeTag ? ` tagged ${activeTag.name}` : ""}${view.q ? ` matching “${view.q}”` : ""}`;

  return (
    <>
      <section className="dot-grid relative overflow-hidden px-4 pt-14 pb-7 sm:px-6">
        <Star
          size={90}
          fill="#8BE8D4"
          className="absolute top-6 right-[7%] max-sm:hidden motion-safe:animate-[spin_14s_linear_infinite]"
        />
        <div className="relative mx-auto flex max-w-[1200px] flex-col gap-3.5">
          <h1 className="font-display text-[clamp(48px,7vw,88px)] leading-[0.95] font-black tracking-[-0.03em]">
            AI daily{" "}
            <span className="inline-block -rotate-2 rounded-2xl bg-pop px-3.5 text-[#1e1b3a]">
              blog
            </span>
          </h1>
          <p className="text-[17px] text-muted">
            One fan note a day: recaps, trivia and listening guides.
          </p>
          <div className="mt-2 max-w-fit">
            <AiNote>
              <strong>Posts with the AI badge are written by AI</strong> · fan
              content, not official. Verified facts only; members are never
              quoted.
            </AiNote>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 pt-6 pb-20 sm:px-6">
        {nothingAtAll ? (
          <EmptyState>No posts yet. Check back soon.</EmptyState>
        ) : (
          <>
            {topPost && <FeaturedPost post={topPost} label={featuredLabel} />}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <TabGroup label="Filter by tag">
                <Tab selected={view.tag === null} onClick={() => pickTag(null)}>
                  All
                </Tab>
                {tags.map((tag) => (
                  <Tab
                    key={tag.slug}
                    selected={view.tag === tag.slug}
                    onClick={() => pickTag(tag.slug)}
                  >
                    {tag.name}
                  </Tab>
                ))}
              </TabGroup>
              <form
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitQuery(draft);
                }}
                className="flex min-w-[260px] items-center gap-2.5 rounded-full border-2 border-line bg-surface px-4 focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-blue-ink max-sm:w-full"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="flex-none text-muted"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="M20 20l-3.5-3.5" />
                </svg>
                <label className="w-full">
                  <span className="sr-only">Search posts</span>
                  <input
                    type="search"
                    placeholder="Search posts"
                    value={draft}
                    maxLength={80}
                    onChange={(e) => setDraft(e.target.value)}
                    className="min-h-[42px] w-full bg-transparent text-[15px] font-medium text-ink outline-none placeholder:text-muted focus-visible:outline-none"
                  />
                </label>
              </form>
            </div>

            <p role="status" className="sr-only">
              {status}
            </p>

            <div className="flex items-start gap-8">
              <div className="flex min-w-0 flex-1 flex-col gap-6">
                {feed.items.length > 0 && <PostGrid posts={feed.items} />}

                {feed.items.length === 0 && loading && (
                  <div aria-hidden="true" className="blog-grid">
                    {[0, 1, 2].map((i) => (
                      <Skeleton key={i} className="h-[300px] rounded-[22px]" />
                    ))}
                  </div>
                )}

                {noMatches && phase !== "error" && (
                  <EmptyState
                    action={
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setDraft("");
                          changeView({ tag: null, q: null });
                        }}
                      >
                        Show everything
                      </Button>
                    }
                  >
                    No posts match. Try another tag or word.
                  </EmptyState>
                )}

                {phase === "error" && (
                  <div
                    role="alert"
                    className="flex flex-col items-center gap-3 text-center text-sm"
                  >
                    <p>
                      Couldn’t load posts. Check your connection and try again.
                    </p>
                    <Button
                      variant="secondary"
                      onClick={() => void loadPage(view, feed.next)}
                    >
                      Try again
                    </Button>
                  </div>
                )}

                {feed.next !== null && phase === "idle" && (
                  <Button
                    variant="secondary"
                    className="self-center"
                    onClick={() => void loadPage(view, feed.next)}
                  >
                    Load more
                  </Button>
                )}
                {loading && feed.items.length > 0 && (
                  <p className="text-center text-sm text-muted">
                    Loading more posts…
                  </p>
                )}
              </div>

              <BlogSidebar
                calendar={calendar}
                today={today}
                popular={popularTags(tags)}
                activeTag={view.tag}
                featured={featured}
                featuredLabel={featuredLabel}
                onTag={pickTag}
              />
            </div>
          </>
        )}
      </div>
    </>
  );
}
