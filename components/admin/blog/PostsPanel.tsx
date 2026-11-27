"use client";

import { useEffect, useRef, useState } from "react";
import {
  PHASE_BADGE,
  type AdminMemberOption,
  type AdminPost,
  type AdminTag,
  type PostPhase,
} from "@/lib/blog/admin-view";
import { formatKstAndBangkok } from "@/lib/time";
import { createPost, savePost } from "./api";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type PostDraft,
} from "./draft";
import { PostEditor } from "./PostEditor";

/** What the editor is showing: nothing, a new post, or a saved one. */
type Target = null | "new" | string;
type Filter = "all" | PostPhase;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "archived", label: "Archived" },
];

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** Newest first, like the server's list. */
const sortKey = (p: AdminPost) => p.publishedAt ?? p.updatedAt;
const byNewest = (a: AdminPost, b: AdminPost) =>
  sortKey(b).localeCompare(sortKey(a)) || b.id.localeCompare(a.id);

function when(post: AdminPost): string {
  if (post.phase === "scheduled" && post.publishedAt)
    return `Goes live ${formatKstAndBangkok(post.publishedAt).label}`;
  if (post.phase === "published" && post.publishedAt)
    return `Published ${formatKstAndBangkok(post.publishedAt).label}`;
  return `Edited ${formatKstAndBangkok(post.updatedAt).label}`;
}

/** The Posts tab: list on the left, editor on the right. */
export function PostsPanel({
  posts,
  onPostsChange,
  tags,
  members,
  onOpenQueue,
}: {
  posts: AdminPost[];
  onPostsChange: (next: AdminPost[]) => void;
  tags: AdminTag[];
  members: AdminMemberOption[];
  onOpenQueue: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<PostDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<PostDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  const saved =
    target && target !== "new"
      ? (posts.find((p) => p.id === target) ?? null)
      : null;
  const dirty = target !== null && isDirty(draft, baseline);
  const { missing, errors } = validate(draft);

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: PostDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setError(null);
  }

  /** Open a post, start a new one, or close the editor. */
  function open(next: Target) {
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    const post = posts.find((p) => p.id === next);
    show(post ? next : null, post ? toDraft(post) : emptyDraft());
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  async function save() {
    if (missing.length > 0 || errors.any) return;
    setBusy(true);
    setError(null);
    try {
      const body = toBody(draft, saved);
      const result =
        saved === null
          ? await createPost(body)
          : await savePost(saved.id, body);
      onPostsChange(
        (posts.some((p) => p.id === result.id)
          ? posts.map((p) => (p.id === result.id ? result : p))
          : [result, ...posts]
        ).sort(byNewest),
      );
      show(result.id, toDraft(result));
      flash(`${result.title} ${saved === null ? "added" : "saved"}.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const visible =
    filter === "all" ? posts : posts.filter((p) => p.phase === filter);
  const tagName = (slug: string) =>
    tags.find((t) => t.slug === slug)?.name ?? slug;
  const pendingName =
    pending === "new"
      ? "a new post"
      : (posts.find((p) => p.id === pending)?.title ?? "another post");

  return (
    <>
      <div className="adm-bl-bar">
        <div
          role="group"
          aria-label="Status"
          className="adm-seg-wrap adm-bl-filter"
        >
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className="adm-seg"
              aria-pressed={filter === f.value}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="adm-btn adm-btn-primary"
          onClick={() => request("new")}
        >
          New post
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          className="adm-card adm-bl-list"
          aria-label="Posts"
          style={{ flex: "1 1 300px", maxWidth: 400, minWidth: 0 }}
        >
          {visible.length === 0 ? (
            <p className="p-7 text-center text-[var(--muted)]">
              {posts.length === 0
                ? "No posts yet. Write one, or review the AI’s daily draft."
                : "No posts with that status."}
            </p>
          ) : (
            visible.map((p) => (
              <button
                key={p.id}
                type="button"
                className="adm-bl-item"
                aria-current={target === p.id ? "true" : undefined}
                onClick={() => request(p.id)}
              >
                <span className="adm-bl-item-title">{p.title}</span>
                <span className="flex flex-wrap items-center gap-2">
                  <span
                    className={`adm-badge adm-badge-${PHASE_BADGE[p.phase].tone}`}
                  >
                    {PHASE_BADGE[p.phase].label}
                  </span>
                  {p.source === "ai" && (
                    <span className="adm-badge adm-badge-neutral">AI</span>
                  )}
                  {p.tags.map((t) => (
                    <span key={t} className="adm-badge adm-badge-neutral">
                      {tagName(t)}
                    </span>
                  ))}
                </span>
                <span className="adm-hint">{when(p)}</span>
              </button>
            ))
          )}
        </section>

        <div style={{ flex: "999 1 480px", minWidth: 0 }}>
          {target === null ? (
            <section className="adm-card p-7 text-center text-[var(--muted)]">
              Select a post to edit, or write a new one.
            </section>
          ) : (
            <PostEditor
              key={target}
              saved={saved}
              draft={draft}
              onChange={setDraft}
              tags={tags}
              members={members}
              missing={missing}
              errors={errors}
              dirty={dirty}
              busy={busy}
              error={error}
              banner={
                pending !== undefined && (
                  <div className="adm-m-banner" role="alert">
                    <span>
                      You have unsaved changes. Discard them and open{" "}
                      {pendingName}?
                    </span>
                    <span className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => open(pending)}
                      >
                        Discard and open
                      </button>
                      <button
                        type="button"
                        className="adm-btn"
                        onClick={() => setPending(undefined)}
                      >
                        Keep editing
                      </button>
                    </span>
                  </div>
                )
              }
              onSave={save}
              onClose={() => request(null)}
              onOpenQueue={onOpenQueue}
            />
          )}
        </div>
      </div>

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </>
  );
}
