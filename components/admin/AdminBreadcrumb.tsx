"use client";

import { usePathname } from "next/navigation";
import { findNavItem } from "./nav";

/** "Admin / ILLIT / <section>", the section taken from the current path. */
export function AdminBreadcrumb() {
  const label = findNavItem(usePathname())?.label ?? "Admin";

  return (
    <nav className="adm-crumbs" aria-label="Breadcrumb">
      Admin <span aria-hidden="true">/</span> ILLIT{" "}
      <span aria-hidden="true">/</span> <span aria-current="page">{label}</span>
    </nav>
  );
}
