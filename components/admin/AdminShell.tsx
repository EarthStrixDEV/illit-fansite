import Link from "next/link";
import type { ReactNode } from "react";
import { AdminBreadcrumb } from "./AdminBreadcrumb";
import { AdminSignOut } from "./AdminSignOut";
import { AdminNav } from "./AdminNav";
import { AdminThemeToggle } from "./AdminThemeToggle";
import { adminFontVars } from "./fonts";

export type AdminShellUser = {
  name: string | null;
  email: string | null;
  role: "admin" | "editor";
};

function displayName(user: AdminShellUser): string {
  return user.name?.trim() || user.email?.trim() || "unknown user";
}

/** Up to two letters: first letters of the first two words, or the first two letters of one word. */
function initials(label: string): string {
  const words = label.split(/[\s@._-]+/).filter(Boolean);
  const letters =
    words.length > 1
      ? words[0][0] + words[1][0]
      : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** Sidebar, topbar and content frame shared by every admin screen. Presentational: the caller checks the role. */
export function AdminShell({
  user,
  children,
}: {
  user: AdminShellUser;
  children: ReactNode;
}) {
  const name = displayName(user);

  return (
    <div className={`admin ${adminFontVars}`}>
      <aside className="adm-side" aria-label="Admin">
        <div className="adm-brand">
          <span className="adm-brand-mark" aria-hidden="true">
            FH
          </span>
          <span className="adm-brand-text">
            <strong>Fan Hub</strong>
            <span>Admin · CMS</span>
          </span>
        </div>
        <div className="adm-site-pill">ILLIT site</div>
        <AdminNav isAdmin={user.role === "admin"} />
        <div className="adm-side-foot">
          <Link href="/" className="adm-nav-link">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
            View live site
          </Link>
          <AdminSignOut />
        </div>
      </aside>
      <div className="adm-body">
        <header className="adm-top">
          <AdminBreadcrumb />
          <AdminThemeToggle />
          <span
            className="adm-avatar"
            role="img"
            aria-label={`Signed in as ${name}`}
          >
            {initials(name)}
          </span>
        </header>
        <main className="adm-main">{children}</main>
      </div>
    </div>
  );
}
