"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Markdown } from "@/components/ui/Markdown";
import {
  citedSources,
  defaultPublishAt,
  fromLocalInput,
  paragraphStatus,
  queueTab,
  QUEUE_BADGE,
  QUEUE_TABS,
  reviewBody,
  type QueueItem,
  type QueueTab,
  type RunRow,
} from "@/lib/blog/admin-view";
import { BLOG_TAGS } from "@/lib/blog/types";
import { formatKstAndBangkok } from "@/lib/time";
import { approveJob, moveJobToDrafts, rejectJob, removeParagraph } from "./api";
import { RunLog } from "./RunLog";

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

const tagName = (slug: string) =>
  BLOG_TAGS.find((t) => t.slug === slug)?.name ?? slug;

type Busy = "approve" | "reject" | "draft" | `remove-${number}` | null;

/** The tab an item is in right now (an approved post moves from Scheduled to Published when its time passes). */
const tabOf = (i: QueueItem): QueueTab =>
  queueTab(i.state, i.post.status, i.post.publishedAt);

function whenLabel(i: QueueItem, tab: QueueTab): string {
  if (tab === "draft") return `AI draft · ${i.runDate}`;
  if (tab === "rejected") return `Rejected · ${i.runDate}`;
  const at = i.post.publishedAt
    ? formatKstAndBangkok(i.post.publishedAt).label
    : i.runDate;
  return `${tab === "scheduled" ? "Goes live" : "Published"} · ${at}`;
}

/** The AI Queue tab: the list of AI drafts, the preview with flagged claims marked, and the review panel. */
export function QueuePanel({
  items,
  onItemChange,
  runs,
  onReviewed,
}: {
  items: QueueItem[];
  /** The server's copy of an item after an action replaces the one in the list. */
  onItemChange: (item: QueueItem) => void;
  runs: RunRow[];
  /** A post changed under the queue, so the Posts tab should reload. */
  onReviewed: () => void;
}) {
  const uid = useId();
  const [tab, setTab] = useState<QueueTab>("draft");
  const [selId, setSelId] = useState<string | null>(null);
  // The default time (the next 09:00 in Bangkok) depends on the clock, so it is read once when the panel mounts.
  const [publishAt, setPublishAt] = useState(() => defaultPublishAt());
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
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

  const inTab = items.filter((i) => tabOf(i) === tab);
  const sel = inTab.find((i) => i.jobId === selId) ?? inTab[0] ?? null;
  const review = sel
    ? reviewBody({
        bodyMd: sel.post.bodyMd,
        draft: sel.draft,
        context: sel.context,
        source: sel.post.source,
        cover: sel.post.coverUrl ? { license: sel.post.coverLicense } : null,
      })
    : null;
  const selTab = sel ? tabOf(sel) : null;
  const badge = QUEUE_BADGE[selTab ?? "draft"];
  const confirmFlagged = sel !== null && confirmed === sel.jobId;
  const publishIso = fromLocalInput(publishAt);
  const timeError = publishAt !== "" && publishIso === null;
  const open = review ? review.flagged : 0;
  const approveBlocked =
    busy !== null || timeError || (open > 0 && !confirmFlagged);

  async function run(
    kind: Exclude<Busy, null>,
    job: () => Promise<{ item: QueueItem }>,
    done: (item: QueueItem) => string,
  ) {
    setBusy(kind);
    setError(null);
    try {
      const { item } = await job();
      onItemChange(item);
      setSelId(null);
      setConfirmed(null);
      onReviewed();
      flash(done(item));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const approve = () =>
    sel &&
    run(
      "approve",
      () => approveJob(sel.jobId, publishIso, confirmFlagged),
      (item) =>
        item.tab === "scheduled" && item.post.publishedAt
          ? `Approved · goes live ${formatKstAndBangkok(item.post.publishedAt).label}`
          : "Approved · published",
    );

  async function remove(index: number, text: string) {
    if (!sel) return;
    setBusy(`remove-${index}`);
    setError(null);
    try {
      const { item } = await removeParagraph(sel.jobId, { index, text });
      onItemChange(item);
      onReviewed();
      flash("Paragraph removed from the draft");
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="adm-bl-queue">
        {/* LIST */}
        <section className="adm-card adm-bl-qlist" aria-label="AI drafts">
          <div className="p-2.5">
            <div role="tablist" aria-label="Status" className="adm-seg-wrap">
              {QUEUE_TABS.map((t) => (
                <button
                  key={t.tab}
                  type="button"
                  role="tab"
                  id={`${uid}-tab-${t.tab}`}
                  className="adm-seg"
                  aria-selected={tab === t.tab}
                  aria-controls={`${uid}-list`}
                  onClick={() => {
                    setTab(t.tab);
                    setSelId(null);
                    setError(null);
                  }}
                >
                  {t.label} {items.filter((i) => tabOf(i) === t.tab).length}
                </button>
              ))}
            </div>
          </div>
          <div
            id={`${uid}-list`}
            role="tabpanel"
            aria-labelledby={`${uid}-tab-${tab}`}
          >
            {inTab.length === 0 ? (
              <p className="adm-hint p-6 text-center">Nothing here yet.</p>
            ) : (
              inTab.map((i) => (
                <button
                  key={i.jobId}
                  type="button"
                  className="adm-bl-item"
                  aria-current={sel?.jobId === i.jobId ? "true" : undefined}
                  onClick={() => {
                    setSelId(i.jobId);
                    setError(null);
                  }}
                >
                  <span className="adm-bl-item-title">{i.post.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="adm-badge adm-badge-neutral">
                      {tagName(i.draft.tag)}
                    </span>
                    <span
                      className={`adm-badge adm-badge-${QUEUE_BADGE[tabOf(i)].tone}`}
                    >
                      {QUEUE_BADGE[tabOf(i)].label}
                    </span>
                  </span>
                  <span className="adm-hint">{whenLabel(i, tabOf(i))}</span>
                </button>
              ))
            )}
          </div>
        </section>

        {/* PREVIEW */}
        <section className="adm-card adm-bl-qpreview" aria-label="Preview">
          {sel && review ? (
            <>
              <div
                className="adm-bl-cover"
                data-empty={sel.post.coverUrl ? undefined : "true"}
              >
                {sel.post.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- already served from the Blob CDN
                  <img src={sel.post.coverUrl} alt="" />
                )}
                <span className="adm-badge adm-bl-cover-ai">
                  Written by AI · fan content, not official
                </span>
                {!sel.post.coverUrl && (
                  <span className="adm-badge adm-bl-cover-note">
                    No cover image
                  </span>
                )}
              </div>
              <article className="adm-bl-article">
                <span className="adm-badge adm-badge-neutral self-start">
                  {tagName(sel.draft.tag)}
                </span>
                <h2>{sel.post.title}</h2>
                {review.paragraphs.map((p) => (
                  <div
                    key={p.index}
                    className={
                      p.check && p.check.issues.length > 0
                        ? "adm-bl-para adm-bl-flag"
                        : "adm-bl-para"
                    }
                  >
                    <Markdown>{p.text}</Markdown>
                  </div>
                ))}
                <p className="adm-hint">
                  Sources:{" "}
                  {citedSources(review, sel.context).join(", ") || "none cited"}
                </p>
              </article>
            </>
          ) : (
            <p className="adm-hint p-6 text-center">
              Select a draft to preview it.
            </p>
          )}
        </section>

        {/* REVIEW */}
        <section
          className="adm-card adm-bl-review"
          aria-labelledby={`${uid}-rv`}
        >
          <div className="adm-row">
            <h2 id={`${uid}-rv`} className="text-base font-semibold">
              Review
            </h2>
            <span
              className={`adm-badge adm-badge-${sel ? badge.tone : "neutral"}`}
            >
              {sel ? badge.label : "—"}
            </span>
          </div>

          {sel && review && (
            <>
              <div className="flex flex-col gap-1">
                <span className="adm-bl-h">Guardrails</span>
                {review.checks.map((c) => (
                  <div key={c.label} className="adm-bl-check">
                    <span
                      className={`adm-badge adm-badge-${c.tone} adm-bl-mark`}
                      aria-hidden="true"
                    >
                      {c.mark}
                    </span>
                    <span>
                      <span className="sr-only">
                        {c.tone === "ok"
                          ? "Passed: "
                          : c.tone === "warn"
                            ? "Needs attention: "
                            : "Note: "}
                      </span>
                      {c.label}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2">
                <span className="adm-bl-h">Fact check</span>
                {review.paragraphs.map((p) => {
                  const status = paragraphStatus(p);
                  const canFix =
                    sel.state === "drafted" &&
                    (p.check?.issues.length ?? 0) > 0;
                  return (
                    <div key={p.index} className="adm-bl-claim">
                      <span className="adm-bl-claim-text">{p.text}</span>
                      <span className="adm-row">
                        <span
                          className={`adm-badge adm-badge-${status.tone} adm-bl-wrap`}
                        >
                          {status.label}
                        </span>
                        <span className="adm-mono adm-bl-src">
                          {p.check
                            ? p.check.sourceIds.join(", ") || "no source"
                            : "no source check"}
                        </span>
                      </span>
                      {canFix && (
                        <button
                          type="button"
                          className="adm-btn adm-bl-small"
                          disabled={busy !== null}
                          aria-busy={busy === `remove-${p.index}`}
                          onClick={() => remove(p.index, p.text)}
                        >
                          {busy === `remove-${p.index}`
                            ? "Removing…"
                            : "Remove this paragraph"}
                        </button>
                      )}
                    </div>
                  );
                })}
                {review.paragraphs.length === 0 && (
                  <p className="adm-hint">The post body is empty.</p>
                )}
                {review.edited > 0 && (
                  <p className="adm-hint">
                    {review.edited}{" "}
                    {review.edited === 1 ? "paragraph was" : "paragraphs were"}{" "}
                    edited by a human and {review.edited === 1 ? "has" : "have"}{" "}
                    no source check.
                  </p>
                )}
              </div>

              {sel.state === "drafted" ? (
                <>
                  <label className="adm-field">
                    <span className="adm-label">Publish at (Bangkok time)</span>
                    <input
                      className="adm-input"
                      type="datetime-local"
                      value={publishAt}
                      onChange={(e) => setPublishAt(e.target.value)}
                      aria-invalid={timeError}
                    />
                    <span className="adm-hint">
                      {timeError
                        ? "Enter a real date and time."
                        : publishIso
                          ? `${formatKstAndBangkok(publishIso).label}. A future time keeps the post hidden until then.`
                          : "Blank: publish as soon as you approve."}
                    </span>
                  </label>

                  {open > 0 && (
                    <div className="adm-bl-warn" role="alert">
                      <span>
                        Fix or remove flagged claims before approving. {open}{" "}
                        {open === 1 ? "paragraph" : "paragraphs"} still{" "}
                        {open === 1 ? "has" : "have"} an open check.
                      </span>
                      <label className="adm-check">
                        <input
                          type="checkbox"
                          checked={confirmFlagged}
                          onChange={(e) =>
                            setConfirmed(e.target.checked ? sel.jobId : null)
                          }
                        />
                        I checked these claims myself. Approve anyway.
                      </label>
                    </div>
                  )}

                  <button
                    type="button"
                    className="adm-btn adm-btn-primary"
                    onClick={approve}
                    disabled={approveBlocked}
                    aria-busy={busy === "approve"}
                  >
                    {busy === "approve" ? "Approving…" : "Approve & schedule"}
                  </button>
                  <button
                    type="button"
                    className="adm-btn adm-btn-danger"
                    disabled={busy !== null}
                    aria-busy={busy === "reject"}
                    onClick={() =>
                      run(
                        "reject",
                        () => rejectJob(sel.jobId),
                        () => "Draft rejected",
                      )
                    }
                  >
                    {busy === "reject" ? "Rejecting…" : "Reject"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="adm-btn"
                  disabled={busy !== null}
                  aria-busy={busy === "draft"}
                  onClick={() =>
                    run(
                      "draft",
                      () => moveJobToDrafts(sel.jobId),
                      () => "Moved back to drafts",
                    )
                  }
                >
                  {busy === "draft" ? "Moving…" : "Move back to drafts"}
                </button>
              )}

              <div
                role="alert"
                className="adm-hint"
                style={{ color: "var(--bad)" }}
              >
                {error}
              </div>
            </>
          )}
        </section>
      </div>

      <RunLog runs={runs} />

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </>
  );
}
