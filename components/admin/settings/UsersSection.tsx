"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  ROLE_LABEL,
  type AdminUser,
  type AdminUserList,
  type UserRole,
} from "@/lib/users/admin-view";
import { SectionFrame } from "./SectionFrame";
import { changeBanned, changeRole, fetchUsers } from "./users/api";
import { UserRow } from "./users/UserRow";

const SEARCH_DELAY_MS = 300;

const messageOf = (e: unknown) =>
  e instanceof Error ? e.message : "Something went wrong";

/** The Users & roles section of Settings: search, change a role, ban or unban. Loads and saves through /api/admin/users. */
export function UsersSection() {
  const searchId = useId();
  const [q, setQ] = useState("");
  const [list, setList] = useState<AdminUserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [errors, setErrors] = useState<Record<string, string>>({});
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

  // Load on mount and whenever the search settles. A newer search cancels the one still running, so a slow
  // answer can never replace a newer list.
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        setLoading(true);
        setLoadError(null);
        try {
          setList(await fetchUsers(q.trim(), controller.signal));
        } catch (e) {
          if (controller.signal.aborted) return;
          setLoadError(messageOf(e));
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      },
      reloadKey > 0 || q === "" ? 0 : SEARCH_DELAY_MS,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, reloadKey]);

  /** Runs one change for one user. Ignored while that user already has a request running. */
  async function run(
    user: AdminUser,
    change: () => Promise<AdminUser>,
    done: (updated: AdminUser) => string,
  ) {
    if (busy.has(user.id)) return;
    setBusy((s) => new Set(s).add(user.id));
    setErrors((m) => {
      const next = { ...m };
      delete next[user.id];
      return next;
    });
    try {
      const updated = await change();
      setList(
        (l) =>
          l && {
            ...l,
            items: l.items.map((u) => (u.id === updated.id ? updated : u)),
          },
      );
      flash(done(updated));
    } catch (e) {
      setErrors((m) => ({ ...m, [user.id]: messageOf(e) }));
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(user.id);
        return next;
      });
    }
  }

  const nameOf = (u: AdminUser) => u.displayName?.trim() || "Unnamed";
  const items = list?.items ?? [];
  const searching = q.trim() !== "";

  return (
    <SectionFrame
      id="users"
      title="Users & roles"
      description="Admins can do everything. Editors edit content and pages. Fans can sign in but have no admin access. People join as fans the first time they sign in; promote them here."
    >
      <div className="adm-field">
        <label className="adm-label" htmlFor={searchId}>
          Search users
        </label>
        <input
          id={searchId}
          type="search"
          className="adm-input"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or id"
          maxLength={100}
          autoComplete="off"
          aria-describedby={`${searchId}-hint`}
        />
        <span id={`${searchId}-hint`} className="adm-hint">
          Finds part of a display name or id. Newest users come first.
        </span>
      </div>

      {loadError ? (
        <div className="adm-pg-empty" role="alert">
          <span className="adm-m-error">{loadError}</span>
          <button
            type="button"
            className="adm-btn"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Try again
          </button>
        </div>
      ) : list === null ? (
        <p className="adm-hint" role="status">
          Loading users…
        </p>
      ) : items.length === 0 ? (
        <p className="adm-pg-empty" role="status">
          {searching ? `No users match “${q.trim()}”.` : "No users yet."}
        </p>
      ) : (
        <>
          <p className="adm-hint" role="status" aria-live="polite">
            {list.truncated
              ? `Showing the first ${list.limit} users. Search to find others.`
              : `${items.length} ${items.length === 1 ? "user" : "users"}${searching ? " found" : ""}.`}
            {loading ? " Updating…" : ""}
          </p>
          <ul className="adm-us-list" aria-label="Users">
            {items.map((u) => (
              <UserRow
                key={u.id}
                user={u}
                busy={busy.has(u.id)}
                error={errors[u.id] ?? null}
                onRole={(role: UserRole) =>
                  run(
                    u,
                    () => changeRole(u.id, role),
                    (x) => `${nameOf(x)} is now ${ROLE_LABEL[x.role]}.`,
                  )
                }
                onBan={(banned) =>
                  run(
                    u,
                    () => changeBanned(u.id, banned),
                    (x) =>
                      `${nameOf(x)} ${x.isBanned ? "banned" : "unbanned"}.`,
                  )
                }
              />
            ))}
          </ul>
        </>
      )}

      <div role="status" aria-live="polite">
        {notice && <div className="adm-toast">{notice}</div>}
      </div>
    </SectionFrame>
  );
}
