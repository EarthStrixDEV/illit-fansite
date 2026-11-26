import Link from "next/link";
import { EmptyState } from "@/components/ui/EmptyState";
import type { MemberPost } from "@/lib/members/public-types";
import { formatDate } from "@/lib/members/public-view";

/** Published blog posts that are about this member, newest first. */
export function RelatedPosts({
  posts,
  name,
}: {
  posts: MemberPost[];
  name: string;
}) {
  return (
    <section aria-labelledby="posts-heading" className="flex flex-col gap-5">
      <h2
        id="posts-heading"
        className="font-display text-[40px] leading-tight font-extrabold"
      >
        From the blog
      </h2>
      {posts.length === 0 ? (
        <EmptyState>No blog posts about {name} yet.</EmptyState>
      ) : (
        <ul className="m-0 grid list-none gap-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))]">
          {posts.map((post) => (
            <li key={post.slug}>
              <Link
                href={`/blog/${post.slug}`}
                className="sticker-card flex h-full flex-col gap-2 p-6 motion-safe:transition-transform motion-safe:duration-250 motion-safe:ease-(--spring) motion-safe:hover:-translate-y-1"
              >
                <span className="text-xs font-bold tracking-[0.08em] text-pop-ink uppercase">
                  {formatDate(post.publishedAt)}
                  {post.readMinutes ? ` · ${post.readMinutes} min read` : ""}
                </span>
                <span className="font-display text-xl leading-snug font-extrabold">
                  {post.title}
                </span>
                {post.excerpt && (
                  <span className="text-sm leading-relaxed text-muted">
                    {post.excerpt}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
