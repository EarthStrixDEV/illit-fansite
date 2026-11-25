"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_NAV, findNavItem } from "./nav";

/** Sidebar links. Settings is admin-only, so editors never see it. */
export function AdminNav({ isAdmin }: { isAdmin: boolean }) {
  const current = findNavItem(usePathname());

  return (
    <nav className="adm-nav" aria-label="Admin sections">
      {ADMIN_NAV.filter((item) => isAdmin || !item.adminOnly).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="adm-nav-link"
          aria-current={item === current ? "page" : undefined}
        >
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
            <path d={item.icon} />
          </svg>
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
