import type { Metadata } from "next";
import { BlogAdmin } from "@/components/admin/blog/BlogAdmin";
import { requireRole } from "@/lib/auth";
import { withUser } from "@/lib/db/client";
import {
  listMemberOptions,
  listPosts,
  listQueue,
  listRuns,
  listTags,
} from "@/lib/blog/admin-queries";

export const metadata: Metadata = { title: "Blog · Admin" };

export default async function AdminBlogPage() {
  const user = await requireRole("editor");
  const data = await withUser(user.id, async (db) => ({
    posts: await listPosts(db),
    tags: await listTags(db),
    members: await listMemberOptions(db),
    queue: await listQueue(db),
    runs: await listRuns(db),
  }));
  return <BlogAdmin initial={data} />;
}
