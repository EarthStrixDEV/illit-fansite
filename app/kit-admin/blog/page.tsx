import { notFound } from "next/navigation";
import { AdminShell } from "@/components/admin/AdminShell";
import { BlogAdmin } from "@/components/admin/blog/BlogAdmin";
import {
  draftToMarkdown,
  type AiContext,
  type AiDraft,
} from "@/lib/blog/ai-output";
import { BLOG_TAGS } from "@/lib/blog/types";
import {
  postPhase,
  queueTab,
  type AdminBlogData,
  type AdminPost,
  type QueueItem,
  type ReviewState,
} from "@/lib/blog/admin-view";

export const metadata = {
  title: "Admin blog preview (dev only)",
  robots: { index: false },
};

// Placeholder facts only: nothing here states anything about the group, and nobody is quoted.
const CONTEXT: AiContext = {
  generatedAt: "2026-11-27T02:00:00.000Z",
  items: [
    {
      id: "album:sample-album",
      kind: "album",
      title: "Sample Album",
      facts: [
        "Sample Album was released on 2000-01-01",
        "Sample Album has 4 tracks",
      ],
    },
    {
      id: "event:sample-showcase",
      kind: "event",
      title: "Sample Showcase",
      facts: ["Sample Showcase takes place in Sample City"],
    },
  ],
};

const DRAFTS: Record<string, AiDraft> = {
  listening: {
    title: "Listening guide: Sample Album",
    tag: "song-analysis",
    excerpt: "A placeholder listening guide.",
    paragraphs: [
      {
        text: "Sample Album was released on 2000-01-01 and has 4 tracks.",
        sourceIds: ["album:sample-album"],
      },
      {
        text: "This placeholder sentence cites nothing, so the review flags it as needing a source.",
        sourceIds: [],
      },
      {
        text: "Sample Showcase takes place in Sample City.",
        sourceIds: ["event:sample-showcase"],
      },
    ],
  },
  recap: {
    title: "Era recap: Sample Album",
    tag: "era-recap",
    excerpt: "A placeholder recap.",
    paragraphs: [
      {
        text: "Sample Album has 4 tracks.",
        sourceIds: ["album:sample-album"],
      },
      {
        text: "Sample Showcase takes place in Sample City.",
        sourceIds: ["event:sample-showcase"],
      },
    ],
  },
  unknownSource: {
    title: "Fun: Sample Showcase",
    tag: "fun",
    excerpt: "A placeholder post.",
    paragraphs: [
      {
        text: "Sample Showcase takes place in Sample City.",
        sourceIds: ["event:not-in-the-context"],
      },
    ],
  },
  scheduled: {
    title: "Trivia: Sample Album",
    tag: "trivia",
    excerpt: "A placeholder post.",
    paragraphs: [
      {
        text: "Sample Album was released on 2000-01-01.",
        sourceIds: ["album:sample-album"],
      },
    ],
  },
  published: {
    title: "Song analysis: Sample Album",
    tag: "song-analysis",
    excerpt: "A placeholder post.",
    paragraphs: [
      {
        text: "Sample Album has 4 tracks.",
        sourceIds: ["album:sample-album"],
      },
    ],
  },
  rejected: {
    title: "Rejected sample draft",
    tag: "fun",
    excerpt: "A placeholder post.",
    paragraphs: [{ text: "A rejected placeholder paragraph.", sourceIds: [] }],
  },
};

const id = (n: number) => `70000000-0000-4000-8000-00000000000${n}`;

type Spec = {
  n: number;
  key: keyof typeof DRAFTS;
  state: ReviewState;
  status: AdminPost["status"];
  publishedAt: string | null;
  runDate: string;
  /** Text a person added after the AI wrote the body. */
  extra?: string;
};

const SPECS: Spec[] = [
  {
    n: 1,
    key: "listening",
    state: "drafted",
    status: "draft",
    publishedAt: null,
    runDate: "2026-11-27",
  },
  {
    n: 2,
    key: "recap",
    state: "drafted",
    status: "draft",
    publishedAt: null,
    runDate: "2026-11-26",
    extra: "A paragraph a person added while editing.",
  },
  {
    n: 3,
    key: "unknownSource",
    state: "drafted",
    status: "draft",
    publishedAt: null,
    runDate: "2026-11-25",
  },
  {
    n: 4,
    key: "scheduled",
    state: "approved",
    status: "published",
    publishedAt: "2030-01-01T02:00:00.000Z",
    runDate: "2026-11-24",
  },
  {
    n: 5,
    key: "published",
    state: "approved",
    status: "published",
    publishedAt: "2026-11-20T02:00:00.000Z",
    runDate: "2026-11-20",
  },
  {
    n: 6,
    key: "rejected",
    state: "rejected",
    status: "draft",
    publishedAt: null,
    runDate: "2026-11-19",
  },
];

const aiPost = (s: Spec): AdminPost => {
  const draft = DRAFTS[s.key];
  const bodyMd = [draftToMarkdown(draft), s.extra].filter(Boolean).join("\n\n");
  return {
    id: id(s.n),
    slug: `sample-ai-${s.n}`,
    title: draft.title,
    excerpt: draft.excerpt,
    bodyMd,
    coverId: null,
    coverUrl: null,
    coverLicense: null,
    memberId: null,
    tags: [draft.tag],
    source: "ai",
    status: s.status,
    publishedAt: s.publishedAt,
    readMinutes: 1,
    phase: postPhase(s.status, s.publishedAt),
    updatedAt: `${s.runDate}T02:00:00.000Z`,
  };
};

const humanPost = (
  n: number,
  over: Partial<AdminPost> & Pick<AdminPost, "title" | "slug" | "bodyMd">,
): AdminPost => {
  const status = over.status ?? "draft";
  const publishedAt = over.publishedAt ?? null;
  return {
    id: id(n),
    excerpt: null,
    coverId: null,
    coverUrl: null,
    coverLicense: null,
    memberId: null,
    tags: [],
    source: "human",
    status,
    publishedAt,
    readMinutes: 1,
    phase: postPhase(status, publishedAt),
    updatedAt: "2026-11-18T02:00:00.000Z",
    ...over,
  };
};

const aiPosts = SPECS.map(aiPost);

const POSTS: AdminPost[] = [
  ...aiPosts,
  humanPost(7, {
    title: "Sample human post (draft)",
    slug: "sample-human-draft",
    bodyMd:
      "## A heading\n\nA **placeholder** body written by a person, with a [link](https://example.com).",
    tags: ["trivia"],
  }),
  humanPost(8, {
    title: "Sample human post (published)",
    slug: "sample-human-published",
    bodyMd: "A placeholder body.",
    status: "published",
    publishedAt: "2026-11-10T02:00:00.000Z",
  }),
];

const QUEUE: QueueItem[] = SPECS.map((s, i) => {
  const post = aiPosts[i];
  return {
    jobId: id(s.n + 10),
    runDate: s.runDate,
    topic: "Sample topic",
    model: "sample-model",
    state: s.state,
    tab: queueTab(s.state, s.status, s.publishedAt),
    post: {
      id: post.id,
      slug: post.slug,
      title: post.title,
      bodyMd: post.bodyMd,
      source: "ai",
      status: post.status,
      publishedAt: post.publishedAt,
      coverUrl: null,
      coverLicense: null,
    },
    draft: DRAFTS[s.key],
    context: CONTEXT,
  };
});

const DATA: AdminBlogData = {
  posts: POSTS,
  tags: BLOG_TAGS.map((t) => ({ slug: t.slug, name: t.name })),
  members: [
    { id: id(21), name: "Sample Member 1" },
    { id: id(22), name: "Sample Member 2" },
  ],
  queue: QUEUE,
  runs: [
    ...QUEUE.map((q) => ({
      id: q.jobId,
      runDate: q.runDate,
      state: q.state,
      model: q.model,
      topic: q.topic,
      error: null,
    })),
    {
      id: id(31),
      runDate: "2026-11-18",
      state: "failed",
      model: "sample-model",
      topic: null,
      error: "The model returned no paragraphs (sample error).",
    },
  ],
};

/** Dev-only preview of the Blog screen with sample data and a fake user. 404 in production. Saving fails (no database). */
export default function KitAdminBlogPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <AdminShell
      user={{ name: "Sample Admin", email: "admin@example.com", role: "admin" }}
    >
      <BlogAdmin initial={DATA} />
    </AdminShell>
  );
}
