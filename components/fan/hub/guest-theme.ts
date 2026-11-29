import type { HubTheme } from "@/lib/fan/hub-types";

// A guest's bias and era live in localStorage. Every access is guarded: private mode or blocked storage must not
// break the page (the choice then lasts for this visit only).
const KEY = "illit:fan-theme";
const listeners = new Set<() => void>();

export const readGuestTheme = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export function writeGuestTheme(theme: HubTheme): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(theme));
  } catch {
    // not saved; still applied for this visit through the component's own state
  }
  listeners.forEach((fn) => fn());
}

export function subscribeGuestTheme(cb: () => void): () => void {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
