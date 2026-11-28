import { PostGrid } from "@/components/blog/PostCard";
import type { BlogCard } from "@/lib/blog/public-types";
import { SectionHeader } from "./SectionHeader";

/** The newest published posts. Only posts written by the AI carry the AI badge (PostCard decides from `isAi`). */
export function FanNotes({ posts }: { posts: BlogCard[] }) {
  return (
    <section aria-labelledby="home-notes-heading">
      <SectionHeader
        id="home-notes-heading"
        title="Fresh fan notes"
        href="/blog"
        linkLabel="All posts"
      />
      <PostGrid posts={posts} />
    </section>
  );
}
