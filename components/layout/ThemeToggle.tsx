"use client";

import { useSyncExternalStore } from "react";
import { Moon } from "@/components/ui/icons";
import { IconButton } from "@/components/ui/IconButton";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

/** The theme itself is applied before paint by THEME_SCRIPT in the root layout. This only flips it. */
export function ThemeToggle() {
  const dark = useSyncExternalStore(
    subscribe,
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );

  function toggle() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }

  return (
    <IconButton label="Dark mode" aria-pressed={dark} onClick={toggle}>
      <Moon />
    </IconButton>
  );
}
