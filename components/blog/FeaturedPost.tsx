import Link from "next/link";
import { blogGradient, metaLine } from "@/lib/blog/public-view";
import type { BlogCard } from "@/lib/blog/public-types";
import "@/styles/blog-public.css";
import { AiBadge } from "./AiBadge";
import { CoverImage } from "./CoverImage";
import { TagChip } from "./TagChip";

/** The big card above the grid: the newest post. `label` is "Today's post" or "Latest post". */
export function FeaturedPost({
  post,
  label,
}: {
  post: BlogCard;
  label: string;
}) {
  const tag = post.tags[0];
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="blog-card blog-card-feature sticker-card"
    >
      <span
        className="relative block min-h-[300px] flex-[1_1_420px]"
        style={{ background: blogGradient(post.slug) }}
      >
        {post.cover && (
          <CoverImage
            key={post.cover.url}
            src={post.cover.url}
            alt={post.cover.alt}
            sizes="(min-width: 1200px) 600px, 100vw"
            priority
          />
        )}
        <span className="chip absolute top-4 left-4 -rotate-3 bg-butter">
          {label}
        </span>
        {post.isAi && <AiBadge className="absolute top-4 right-4" />}
      </span>
      <span className="flex flex-[1_1_380px] flex-col justify-center gap-3.5 p-8 max-sm:p-5">
        {tag && (
          <TagChip slug={tag.slug} name={tag.name} className="self-start" />
        )}
        <h2 className="m-0 font-display text-[34px] leading-[1.12] font-extrabold max-sm:text-[26px]">
          {post.title}
        </h2>
        {post.excerpt && (
          <span className="text-base leading-[1.7] text-muted">
            {post.excerpt}
          </span>
        )}
        <span className="text-[13px] text-muted">
          {metaLine(post.publishedAt, post.readMinutes)}
          {post.isAi ? " · written by AI, fan content" : ""}
        </span>
      </span>
    </Link>
  );
}
