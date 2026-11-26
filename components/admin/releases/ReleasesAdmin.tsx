"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import {
  summaryOf,
  type AdminAlbum,
  type AdminAlbumSummary,
} from "@/lib/music/admin-view";
import {
  albumGroup,
  ALBUM_GROUP_LABEL,
  type AlbumGroup,
} from "@/lib/music/types";
import {
  createRelease,
  deleteRelease,
  fetchMembers,
  fetchRelease,
  updateRelease,
} from "./api";
import {
  emptyDraft,
  isDirty,
  toBody,
  toDraft,
  validate,
  type ReleaseDraft,
} from "./draft";
import { ReleaseEditor } from "./ReleaseEditor";
import { ReleaseTable } from "./ReleaseTable";
import type { MemberOption } from "./TrackList";

/** What the editor is showing: nothing, a new release, or a saved one. */
type Target = null | "new" | string;
type Filter = "all" | AlbumGroup;

const FILTERS: Filter[] = ["all", "album", "single", "other"];

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** The /admin/releases screen: list on the left, editor on the right. The server sends the list; a release's tracks load when it is opened. */
export function ReleasesAdmin({ initial }: { initial: AdminAlbumSummary[] }) {
  const [items, setItems] = useState<AdminAlbumSummary[]>(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [target, setTarget] = useState<Target>(null);
  const [draft, setDraft] = useState<ReleaseDraft>(emptyDraft);
  const [baseline, setBaseline] = useState<ReleaseDraft>(emptyDraft);
  const [pending, setPending] = useState<Target | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [focusTick, setFocusTick] = useState(0);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [members, setMembers] = useState<MemberOption[] | null>(null);
  const [membersError, setMembersError] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  /** Only the latest open() may fill the editor; an older, slower answer is dropped. */
  const openSeq = useRef(0);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  const loadMembers = useCallback(() => {
    fetchMembers()
      .then((r) => {
        setMembersError(null);
        setMembers(
          r.items
            .filter((m) => m.status !== "archived")
            .map((m) => ({
              id: m.id,
              stageName: m.stageName,
              colorHex: m.colorHex,
            })),
        );
      })
      .catch((e) => setMembersError(messageOf(e)));
  }, []);
  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const saved =
    target && target !== "new"
      ? (items.find((r) => r.id === target) ?? null)
      : null;
  const ready = target !== null && !loading && !loadError;
  const dirty = ready && isDirty(draft, baseline);
  const errors = validate(draft);

  // A reload or a closed tab would lose the draft.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function show(next: Target, d: ReleaseDraft) {
    setTarget(next);
    setDraft(d);
    setBaseline(d);
    setPending(undefined);
    setShowErrors(false);
    setError(null);
    setLoading(false);
    setLoadError(null);
  }

  /** Open a release (loads its tracks), start a new one, or close the editor. */
  function open(next: Target) {
    const seq = (openSeq.current += 1);
    if (next === null || next === "new") {
      show(next, emptyDraft());
      return;
    }
    show(next, emptyDraft());
    setLoading(true);
    fetchRelease(next)
      .then((album) => {
        if (seq !== openSeq.current) return;
        show(next, toDraft(album));
      })
      .catch((e) => {
        if (seq !== openSeq.current) return;
        setLoading(false);
        setLoadError(messageOf(e));
      });
  }

  /** Ask before leaving a draft with changes. */
  function request(next: Target) {
    if (next === target) return;
    if (dirty) setPending(next);
    else open(next);
  }

  /** The server's copy of a release becomes the list row and the editor's saved state. */
  function applySaved(album: AdminAlbum) {
    openSeq.current += 1;
    setItems((list) =>
      list.some((r) => r.id === album.id)
        ? list.map((r) => (r.id === album.id ? summaryOf(album) : r))
        : [summaryOf(album), ...list],
    );
    show(album.id, toDraft(album));
  }

  async function save() {
    const found = validate(draft);
    if (found.any) {
      setShowErrors(true);
      setFocusTick((n) => n + 1);
      setError(null);
      return;
    }
    setBusy("save");
    setError(null);
    try {
      const body = toBody(draft);
      const result =
        saved === null
          ? await createRelease(body)
          : await updateRelease(saved.id, body);
      applySaved(result);
      flash(`${result.title} ${saved === null ? "added" : "saved"}.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!saved) return;
    setBusy("delete");
    setError(null);
    try {
      await deleteRelease(saved.id);
      setItems((list) => list.filter((r) => r.id !== saved.id));
      open(null);
      flash(`${saved.title} deleted.`);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(null);
    }
  }

  const visible =
    filter === "all"
      ? items
      : items.filter((r) => albumGroup(r.albumType) === filter);
  const pendingName =
    pending === "new"
      ? "a new release"
      : (items.find((r) => r.id === pending)?.title ?? "another release");

  return (
    <>
      <PageHeader
        title="Releases"
        description="Albums, singles and their tracklists. Track durations stay empty until checked against an official source."
        actions={
          <button
            type="button"
            className="adm-btn adm-btn-primary"
            onClick={() => request("new")}
          >
            Add release
          </button>
        }
      />

      <div role="group" aria-label="Type" className="adm-seg-wrap adm-r-filter">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className="adm-seg"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {ALBUM_GROUP_LABEL[f]}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section
          className="adm-card"
          aria-label="Release list"
          style={{ flex: "999 1 520px", minWidth: 0 }}
        >
          {visible.length === 0 ? (
            <p className="p-7 text-center text-[var(--muted)]">
              {items.length === 0
                ? "No releases yet. Add the first one."
                : "No releases of this type."}
            </p>
          ) : (
            <ReleaseTable
              items={visible}
              selectedId={target && target !== "new" ? target : null}
              onSelect={(id) => request(id)}
            />
          )}
        </section>

        <div style={{ flex: "1 1 400px", minWidth: 0 }}>
          {target === null ? (
            <section className="adm-card p-7 text-center text-[var(--muted)]">
              Select a release to edit, or add a new one.
            </section>
          ) : loading ? (
            <section
              className="adm-card p-7 text-center text-[var(--muted)]"
              role="status"
            >
              Loading the release…
            </section>
          ) : loadError ? (
            <section className="adm-card adm-m-editor" role="alert">
              <p style={{ color: "var(--bad)" }}>{loadError}</p>
              <span>
                <button
                  type="button"
                  className="adm-btn"
                  onClick={() => open(target)}
                >
                  Try again
                </button>
              </span>
            </section>
          ) : (
            <ReleaseEditor
              key={target}
              saved={saved}
              draft={draft}
              onChange={setDraft}
              errors={errors}
              showErrors={showErrors}
              dirty={dirty}
              busy={busy}
              error={error}
              focusTick={focusTick}
              members={members}
              membersError={membersError}
              onRetryMembers={loadMembers}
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
              onDiscard={() => {
                setDraft(baseline);
                setShowErrors(false);
                setError(null);
              }}
              onDelete={remove}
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
