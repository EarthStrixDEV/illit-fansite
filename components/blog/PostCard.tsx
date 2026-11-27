import Link from "next/link";
import { blogGradient, metaLine } from "@/lib/blog/public-view";
import type { BlogCard } from "@/lib/blog/public-types";
import "@/styles/blog-public.css";
import { AiBadge } from "./AiBadge";
import { CoverImage } from "./CoverImage";
import { TagChip } from "./TagChip";

/** One post in the grid: cover (or a gradient), tags, title, excerpt, date and reading time. */
export function PostCard({ post }: { post: BlogCard }) {
  return (
    <Link href={`/blog/${post.slug}`} className="blog-card sticker-card h-full">
      <span
        className="relative block aspect-video"
        style={{ background: blogGradient(post.slug) }}
      >
        {post.cover && (
          <CoverImage
            key={post.cover.url}
            src={post.cover.url}
            alt={post.cover.alt}
            sizes="(min-width: 1180px) 300px, (min-width: 640px) 45vw, 100vw"
          />
        )}
        {post.isAi && <AiBadge className="absolute top-2.5 right-2.5" />}
      </span>
      <span className="flex flex-1 flex-col gap-2 px-[18px] pt-4 pb-[18px]">
        {post.tags.length > 0 && (
          <span className="flex flex-wrap gap-1.5">
            {post.tags.slice(0, 2).map((tag) => (
              <TagChip key={tag.slug} slug={tag.slug} name={tag.name} />
            ))}
          </span>
        )}
        <h3 className="m-0 line-clamp-2 font-display text-[19px] leading-[1.2] font-extrabold">
          {post.title}
        </h3>
        {post.excerpt && (
          <span className="line-clamp-3 text-sm leading-relaxed text-muted">
            {post.excerpt}
          </span>
        )}
        <span className="mt-auto pt-1 text-xs text-muted">
          {metaLine(post.publishedAt, post.readMinutes)}
        </span>
      </span>
    </Link>
  );
}

/** The grid of cards. A list, so a screen reader announces how many posts there are. */
export function PostGrid({ posts }: { posts: BlogCard[] }) {
  return (
    <ul className="blog-grid m-0 list-none p-0">
      {posts.map((post) => (
        <li key={post.slug}>
          <PostCard post={post} />
        </li>
      ))}
    </ul>
  );
}
