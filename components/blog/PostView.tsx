import Link from "next/link";
import { Markdown } from "@/components/ui/Markdown";
import { Star } from "@/components/ui/icons";
import type { BlogNeighbour, BlogPost } from "@/lib/blog/public-types";
import { blogGradient, metaLine, postDate } from "@/lib/blog/public-view";
import { extractHeadings } from "@/lib/markdown";
import "@/styles/blog-public.css";
import { AiBadge } from "./AiBadge";
import { AiNote } from "./AiNote";
import { CoverImage } from "./CoverImage";
import { PostGrid } from "./PostCard";
import { PostToc } from "./PostToc";
import { TagChip } from "./TagChip";

function Neighbour({
  post,
  dir,
}: {
  post: BlogNeighbour;
  dir: "prev" | "next";
}) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      rel={dir}
      className={`sticker-card flex min-h-11 flex-1 basis-[280px] flex-col gap-1 p-5 ${dir === "next" ? "text-right max-sm:text-left" : ""}`}
    >
      <span className="text-xs font-bold tracking-[0.08em] text-pop-ink uppercase">
        {dir === "prev" ? "← Previous post" : "Next post →"}
      </span>
      <span className="font-display text-lg leading-snug font-extrabold">
        {post.title}
      </span>
      <span className="text-xs text-muted">{postDate(post.publishedAt)}</span>
    </Link>
  );
}

/**
 * The /blog/[slug] page body: cover hero, tags, AI label, a 720px reading column (line-height 1.8) next to a sticky
 * table of contents, the member link, previous/next and related posts. The body goes through `Markdown`, which gives
 * headings the ids `extractHeadings` lists, so the contents links land on the right heading.
 */
export function PostView({ post }: { post: BlogPost }) {
  const headings = extractHeadings(post.bodyMd);
  const toc = headings.length >= 2;
  const { cover } = post;
  return (
    <article>
      <header className="dot-grid">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-5 px-4 pt-7 pb-10 sm:px-6">
          <nav aria-label="Breadcrumb">
            <ol className="m-0 flex list-none flex-wrap items-center gap-x-2 p-0 text-sm">
              <li>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center text-muted hover:text-ink"
                >
                  Home
                </Link>
              </li>
              <li aria-hidden="true" className="text-muted">
                /
              </li>
              <li>
                <Link
                  href="/blog"
                  className="inline-flex min-h-11 items-center text-muted hover:text-ink"
                >
                  Blog
                </Link>
              </li>
            </ol>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            {post.isAi && <AiBadge />}
            {post.tags.map((tag) => (
              <Link
                key={tag.slug}
                href={`/blog?tag=${encodeURIComponent(tag.slug)}`}
                className="rounded-full"
              >
                <TagChip slug={tag.slug} name={tag.name} />
              </Link>
            ))}
          </div>

          <h1 className="font-display text-[clamp(34px,5.5vw,60px)] leading-[1.05] font-black tracking-[-0.02em] [text-wrap:balance]">
            {post.title}
          </h1>
          <p className="text-sm text-muted">
            <time dateTime={post.publishedAt}>
              {metaLine(post.publishedAt, post.readMinutes)}
            </time>
          </p>

          {post.isAi && <AiNote inline />}

          <figure className="m-0 mt-2 flex flex-col gap-2">
            <div
              className="relative aspect-[16/9] overflow-hidden rounded-[28px] border-8 border-white shadow-[8px_8px_0_var(--pop)] max-sm:aspect-[4/3] max-sm:border-4"
              style={{ background: blogGradient(post.slug) }}
            >
              {cover ? (
                <CoverImage
                  key={cover.url}
                  src={cover.url}
                  alt={cover.alt}
                  sizes="(min-width: 1040px) 1040px, 100vw"
                  priority
                />
              ) : (
                <Star
                  size={120}
                  fill="#FFFFFF"
                  className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-60"
                />
              )}
            </div>
            {cover && (
              <figcaption className="text-xs text-muted">
                Cover: {cover.credit}
                {cover.sourceUrl && (
                  <>
                    {" · "}
                    <a
                      href={cover.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2"
                    >
                      Source
                    </a>
                  </>
                )}
              </figcaption>
            )}
          </figure>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1040px] flex-col gap-12 px-4 py-10 sm:px-6">
        <div className="flex items-start justify-center gap-12">
          <div className="blog-article flex flex-col gap-6">
            {toc && (
              <details className="blog-toc-inline sticker-card px-5 py-3">
                <summary className="min-h-11 cursor-pointer py-2.5 font-display font-extrabold">
                  On this page
                </summary>
                <PostToc headings={headings} />
              </details>
            )}
            <Markdown>{post.bodyMd}</Markdown>
            {post.member && (
              <p className="text-sm text-muted">
                About{" "}
                <Link
                  href={`/members/${post.member.slug}`}
                  className="font-bold text-pop-ink underline underline-offset-3"
                >
                  {post.member.stageName}
                </Link>
              </p>
            )}
          </div>
          {toc && (
            <aside className="blog-toc-side self-stretch">
              <div className="blog-toc-wide">
                <p className="m-0 mb-2 text-xs font-bold tracking-[0.1em] text-muted uppercase">
                  On this page
                </p>
                <PostToc headings={headings} />
              </div>
            </aside>
          )}
        </div>

        {(post.prev || post.next) && (
          <nav aria-label="More posts" className="flex flex-wrap gap-4">
            {post.prev && <Neighbour post={post.prev} dir="prev" />}
            {post.next && <Neighbour post={post.next} dir="next" />}
          </nav>
        )}

        {post.related.length > 0 && (
          <section
            aria-labelledby="related-heading"
            className="flex flex-col gap-5"
          >
            <h2
              id="related-heading"
              className="font-display text-[32px] leading-tight font-extrabold"
            >
              Keep reading
            </h2>
            <PostGrid posts={post.related} />
          </section>
        )}
      </div>
    </article>
  );
}
