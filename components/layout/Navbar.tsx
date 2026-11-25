"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Close, MenuIcon } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";
import type { NavItem } from "@/lib/site";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

/** Sticky top bar. Links collapse into a full-screen sheet below 1200px. */
export function Navbar({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const sheet = useRef<HTMLDialogElement>(null);
  const isCurrent = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 flex h-16 items-center border-b-2 border-line bg-ground">
      <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between gap-3 px-6">
        <Link
          href="/"
          aria-label="ILLIT GLLIT home"
          className="flex min-h-11 items-center gap-2 rounded-xl"
        >
          <Brand />
        </Link>
        <nav
          aria-label="Main"
          className="hidden items-center gap-0.5 min-[1200px]:flex"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="nav-link"
              aria-current={isCurrent(item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex gap-2">
          <ThemeToggle />
          <IconButton
            label="Open menu"
            className="min-[1200px]:hidden"
            onClick={() => sheet.current?.showModal()}
          >
            <MenuIcon />
          </IconButton>
        </div>
      </div>

      <dialog ref={sheet} className="menu-sheet dot-grid" aria-label="Menu">
        <div className="flex h-full flex-col gap-0.5 px-6 pt-4 pb-8">
          <div className="flex justify-end">
            <IconButton
              label="Close menu"
              onClick={() => sheet.current?.close()}
            >
              <Close />
            </IconButton>
          </div>
          <nav aria-label="Menu" className="flex flex-col overflow-y-auto">
            {items.map((item, i) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isCurrent(item.href) ? "page" : undefined}
                className="menu-link py-1.5 font-display text-4xl font-extrabold aria-[current=page]:text-pop-ink"
                style={{ animationDelay: `${i * 40}ms` }}
                onClick={() => sheet.current?.close()}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </dialog>
    </header>
  );
}
