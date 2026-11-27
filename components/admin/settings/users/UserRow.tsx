"use client";

import { useId, useState } from "react";
import {
  ROLE_LABEL,
  USER_ROLES,
  shortId,
  type AdminUser,
  type UserRole,
} from "@/lib/users/admin-view";

type Props = {
  user: AdminUser;
  /** A request for this user is running: nothing about them can change until it ends. */
  busy: boolean;
  /** The last failure for this user (the database's own message for the last admin), if any. */
  error: string | null;
  onRole: (role: UserRole) => void;
  onBan: (banned: boolean) => void;
};

/** One user: name and short id, a role select, an Active / Banned badge and a Ban / Unban button with a confirm step. */
export function UserRow({ user, busy, error, onRole, onBan }: Props) {
  const uid = useId();
  const [confirming, setConfirming] = useState(false);
  const name = user.displayName?.trim() || "Unnamed";

  return (
    <li className="adm-us-row" aria-busy={busy}>
      <div className="adm-us-main">
        <div className="adm-us-id">
          <span
            className={
              user.displayName?.trim() ? "font-semibold" : "adm-us-unnamed"
            }
          >
            {name}
          </span>
          <span className="adm-m-sub adm-mono" title={user.id}>
            {shortId(user.id)}
          </span>
        </div>

        <div className="adm-us-controls">
          <label className="sr-only" htmlFor={`${uid}-role`}>
            Role for {name}
          </label>
          <select
            id={`${uid}-role`}
            className="adm-input adm-us-role"
            value={user.role}
            disabled={busy}
            onChange={(e) => onRole(e.target.value as UserRole)}
          >
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>

          <span
            className={`adm-badge ${user.isBanned ? "adm-badge-bad" : "adm-badge-ok"}`}
          >
            {user.isBanned ? "Banned" : "Active"}
          </span>

          {!confirming && (
            <button
              type="button"
              className={`adm-btn adm-s-edit${user.isBanned ? "" : " adm-btn-danger"}`}
              disabled={busy}
              aria-label={`${user.isBanned ? "Unban" : "Ban"} ${name}`}
              onClick={() => setConfirming(true)}
            >
              {user.isBanned ? "Unban" : "Ban"}
            </button>
          )}
        </div>
      </div>

      {confirming && (
        <div
          className="adm-us-confirm"
          role="group"
          aria-label={`Confirm for ${name}`}
        >
          <span className="text-[13px]">
            {user.isBanned
              ? `Let ${name} use the site again?`
              : `Ban ${name}? They stay signed in but lose all access until unbanned.`}
          </span>
          <span className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`adm-btn${user.isBanned ? " adm-btn-primary" : " adm-btn-danger"}`}
              disabled={busy}
              onClick={() => {
                setConfirming(false);
                onBan(!user.isBanned);
              }}
            >
              {user.isBanned ? "Yes, unban" : "Yes, ban"}
            </button>
            <button
              type="button"
              className="adm-btn"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </button>
          </span>
        </div>
      )}

      {error && (
        <p role="alert" className="adm-m-error adm-us-error">
          {error}
        </p>
      )}
    </li>
  );
}
