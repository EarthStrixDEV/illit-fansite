"use client";

import { useId, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import type {
  AdminBlogData,
  AdminPost,
  QueueItem,
} from "@/lib/blog/admin-view";
import { queueTab } from "@/lib/blog/admin-view";
import { fetchPosts } from "./api";
import { PostsPanel } from "./PostsPanel";
import { QueuePanel } from "./QueuePanel";

type Tab = "posts" | "queue";

/** The /admin/blog screen: Posts (write and schedule) and AI Queue (review the AI's daily drafts). */
export function BlogAdmin({ initial }: { initial: AdminBlogData }) {
  const uid = useId();
  const [posts, setPosts] = useState<AdminPost[]>(initial.posts);
  const [queue, setQueue] = useState<QueueItem[]>(initial.queue);
  // Open on the queue when a draft is waiting for review, otherwise on the posts.
  const [tab, setTab] = useState<Tab>(() =>
    initial.queue.some(
      (i) => queueTab(i.state, i.post.status, i.post.publishedAt) === "draft",
    )
      ? "queue"
      : "posts",
  );
  const [runs, setRuns] = useState(initial.runs);

  const needsReview = queue.filter(
    (i) => queueTab(i.state, i.post.status, i.post.publishedAt) === "draft",
  ).length;

  /** The server's copy of an item replaces the one in the list, and the run log shows the job's new state. */
  function replaceItem(item: QueueItem) {
    setQueue((list) => list.map((i) => (i.jobId === item.jobId ? item : i)));
    setRuns((list) =>
      list.map((r) => (r.id === item.jobId ? { ...r, state: item.state } : r)),
    );
  }

  /** An approve, reject or removal changed a post: reload the Posts tab's list (a failure leaves it as it was). */
  async function reloadPosts() {
    try {
      setPosts((await fetchPosts()).items);
    } catch {
      /* the next page load shows the current list */
    }
  }

  return (
    <>
      <PageHeader
        title="Blog"
        description="Write posts, and review the drafts the AI writes each day. Nothing goes live until a person checks every fact."
      />

      <div
        role="tablist"
        aria-label="Blog"
        className="adm-seg-wrap adm-bl-tabs"
      >
        <button
          type="button"
          role="tab"
          id={`${uid}-tab-posts`}
          className="adm-seg"
          aria-selected={tab === "posts"}
          aria-controls={`${uid}-posts`}
          onClick={() => setTab("posts")}
        >
          Posts
        </button>
        <button
          type="button"
          role="tab"
          id={`${uid}-tab-queue`}
          className="adm-seg"
          aria-selected={tab === "queue"}
          aria-controls={`${uid}-queue`}
          onClick={() => setTab("queue")}
        >
          AI Queue{needsReview > 0 ? ` · ${needsReview}` : ""}
        </button>
      </div>

      {/* Both stay mounted, so an unsaved post is still there when you come back from the queue. */}
      <div
        id={`${uid}-queue`}
        role="tabpanel"
        aria-labelledby={`${uid}-tab-queue`}
        hidden={tab !== "queue"}
        className="adm-bl-panel"
      >
        <QueuePanel
          items={queue}
          onItemChange={replaceItem}
          runs={runs}
          onReviewed={reloadPosts}
        />
      </div>
      <div
        id={`${uid}-posts`}
        role="tabpanel"
        aria-labelledby={`${uid}-tab-posts`}
        hidden={tab !== "posts"}
        className="adm-bl-panel"
      >
        <PostsPanel
          posts={posts}
          onPostsChange={setPosts}
          tags={initial.tags}
          members={initial.members}
          onOpenQueue={() => setTab("queue")}
        />
      </div>
    </>
  );
}
